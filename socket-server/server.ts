import { Server, Socket } from "socket.io";
import express from "express";
import { createServer } from "node:http";
import { BattleLogEntry, Character, GameState, PlayerType, SelectedMove } from "./src/types";
import {
  processTurn,
  replaceFainted,
  replacementSlots,
  validReplacements,
  triggerBattleStartSwitchIns,
} from "./src/battleEngine/engine";

import { battleNote, eventDuration, type BattleNote } from "./src/battleEngine/playback";

interface Player {
  id: string;
  name: string;
  player: PlayerType;
}

interface Room {
  players: Player[];
  roomPlayers: PlayerType[];
  teams: { player: PlayerType; characters: Character[] }[];
  state: GameState;
  history?: BattleNote[];
  playback?: {
    before: GameState;
    log: BattleLogEntry[];
    startsAt: number;
    endsAt: number;
  };
  replacements: Partial<Record<PlayerType, string[]>>;
  pendingMoves: Partial<Record<PlayerType, SelectedMove[]>>;
}

// In-memory storage for rooms
const rooms: Record<string, Room> = {};

const app = express();
app.get("/health", (_req, res) => {
  res.status(200).json({ ok: true, rooms: Object.keys(rooms).length });
});

const allowedOrigins = process.env.CLIENT_ORIGIN
  ? process.env.CLIENT_ORIGIN.split(",").map((o) => o.trim())
  : ["http://localhost:3000"];

const server = createServer(app);
const recoveryWindow = 120_000;
const io = new Server(server, {
  connectionStateRecovery: { maxDisconnectionDuration: recoveryWindow },
  cors: {
    origin: allowedOrigins,
    methods: ["GET", "POST"],
  },
});

const pendingReleases = new Map<string, NodeJS.Timeout>();

io.on("connection", (socket: Socket) => {
  clearTimeout(pendingReleases.get(socket.id));
  pendingReleases.delete(socket.id);
  console.log("A user connected:", socket.id);

  socket.on("createRoom", ({ roomId, playerName }: { roomId: string; playerName: string }) => {
    if (rooms[roomId]) {
      socket.emit("error", "Room already exists");
      return;
    }

    rooms[roomId] = {
      players: [],
      roomPlayers: ["Player 2", "Player 1"],
      teams: [],
      replacements: {},
      pendingMoves: {},
      state: {
        player1Deck: [],
        player2Deck: [],
        faintedPlayer1: {},
        faintedPlayer2: {},
        activePlayer1Count: 4,
        activePlayer2Count: 4,
        turn: "Player 1",
        selectedMoves: [],
        glowingCards: { moveMaker: null, targets: [] },
        round: 1,
        phase: "SELECTING",
        winner: null,
        teamsLoaded: false,
        processingMoves: false,
        log: [],
      },
    };

    if (rooms[roomId].roomPlayers.length > 0) {
      const assignedPlayer: PlayerType = rooms[roomId].roomPlayers.pop() as PlayerType;
      rooms[roomId].players.push({ id: socket.id, name: playerName, player: assignedPlayer });
      socket.join(roomId);
      socket.emit("roomCreated", { roomId, player: assignedPlayer });
      console.log(`Room ${roomId} created by ${playerName}`);
    }
  });

  socket.on("joinRoom", ({ roomId, playerName }: { roomId: string; playerName: string }) => {
    const room = rooms[roomId];
    if (!room) {
      socket.emit("error", "Room does not exist");
      return;
    }

    if (room.roomPlayers.length > 0) {
      const assignedPlayer: PlayerType = room.roomPlayers.pop() as PlayerType;
      room.players.push({ id: socket.id, name: playerName, player: assignedPlayer });
      socket.join(roomId);
    } else {
      socket.emit("error", "Room is full");
      return;
    }
    io.to(roomId).emit("playerJoined", { players: room.players });
    console.log(`${playerName} joined ${roomId}`);
  });

  socket.on("getTeams", (roomId: string) => {
    const room = rooms[roomId];
    if (room?.players.some(p => p.id === socket.id)) socket.emit("teamSelected", room.teams);
  });

  socket.on("teamSelected", ({ characters, roomId }: { characters: Character[]; roomId: string }) => {
    const room = rooms[roomId];
    const role = room?.players.find(p => p.id === socket.id)?.player;
    if (!role || room.state.teamsLoaded || characters?.length !== 4) return;
    room.teams = [...room.teams.filter(t => t.player !== role), { player: role, characters }];
    io.to(roomId).emit("teamSelected", room.teams);
  });

  socket.on("goToPreparation", (roomId: string) => {
    io.to(roomId).emit("goToPreparation", roomId);
  });

  socket.on("goToBattle", (roomId) => {
    const room = rooms[roomId];
    if (room?.teams.length !== 2 || room.players.find(p => p.id === socket.id)?.player !== "Player 1") return;
    io.to(roomId).emit("goToBattle", room.teams);
  });

  socket.on("getPlayerData", (roomId) => {
    if (!rooms[roomId]) return;
    io.to(roomId).emit("getPlayerData", rooms[roomId].players);
  });

  socket.on("gameNotification", ({ roomId, type, message, originId, ...meta }) => {
    socket.to(roomId).emit("gameNotification", { type, message, originId, ...meta });
  });

  function sendState(roomId: string, room: Room, broadcast = false) {
    const now = Date.now();
    const active = room.playback && room.playback.endsAt > now ? room.playback : undefined;
    const packet = {
      roomId,
      state: room.state,
      playback: active,
      // Active events enter the visible journal only as their frames play.
      history: active ? room.history?.slice(0, -active.log.length) : room.history,
      confirmed: {
        "Player 1": !!room.pendingMoves["Player 1"] || !!room.replacements["Player 1"],
        "Player 2": !!room.pendingMoves["Player 2"] || !!room.replacements["Player 2"],
      },
      serverTime: now,
    };
    if (broadcast) io.to(roomId).emit("battleState", packet);
    else socket.emit("battleState", packet);
  }

  function publish(roomId: string, room: Room, before: GameState, result: ReturnType<typeof processTurn>) {
    const startsAt = Date.now() + 300;
    const log = result.log.map(event => ({ ...event, delay: eventDuration(event) }));
    const endsAt = startsAt + log.reduce((ms, event) => ms + event.delay, 0);
    (room.history ??= []).push(...log.map(event => battleNote(event, before.round)));
    room.playback = log.length ? { before, log, startsAt, endsAt } : undefined;
    room.state = { ...result.newState, log: [] };
    sendState(roomId, room, true);
  }

  socket.on("getBattleState", (roomId: string, clock?: (time: number) => void) => {
    const room = rooms[roomId];
    if (!room?.players.some(p => p.id === socket.id)) {
      socket.emit("battleUnavailable", roomId);
      return;
    }
    if (typeof clock === "function") clock(Date.now());
    if (room.state.teamsLoaded) sendState(roomId, room);
  });

  socket.on("battleStart", ({ roomId, snapshot }: { roomId: string; snapshot: GameState }) => {
    const room = rooms[roomId];
    if (!room || room.players.find(p => p.id === socket.id)?.player !== "Player 1") return;
    if (room.state.teamsLoaded) return;
    if (!snapshot?.player1Deck?.length || !snapshot.player2Deck?.length) return;
    const before = { ...room.state, player1Deck: snapshot.player1Deck, player2Deck: snapshot.player2Deck, teamsLoaded: true };
    publish(roomId, room, before, triggerBattleStartSwitchIns(before));
  });

  socket.on("replaceFainted", ({ roomId, round, ids }: {
    roomId: string; round: number; ids: string[];
  }) => {
    const room = rooms[roomId];
    const role = room?.players.find(p => p.id === socket.id)?.player;
    if (!role) return;
    const state = room.state;
    const deck = role === "Player 1" ? state.player1Deck : state.player2Deck;
    if (state.phase !== "REPLACING" || round !== state.round ||
        (room.playback?.endsAt ?? 0) > Date.now() || room.replacements[role] ||
        !replacementSlots(deck).length || !validReplacements(deck, ids)) {
      sendState(roomId, room);
      return;
    }
    room.replacements[role] = ids;
    const first = room.replacements["Player 1"] ?? [];
    const second = room.replacements["Player 2"] ?? [];
    if (!validReplacements(state.player1Deck, first) || !validReplacements(state.player2Deck, second)) {
      sendState(roomId, room);
      return;
    }
    const result = replaceFainted(state, first, second);
    room.replacements = {};
    publish(roomId, room, state, result);
  });

  socket.on("playerConfirmMoves", ({ roomId, round, moves }: {
    roomId: string; round: number; moves: SelectedMove[];
  }) => {
    const room = rooms[roomId];
    const role = room?.players.find(p => p.id === socket.id)?.player;
    if (!room || !role) return;
    if (!room.state.teamsLoaded || room.state.phase !== "SELECTING" ||
        round !== room.state.round || (room.playback?.endsAt ?? 0) > Date.now() ||
        room.pendingMoves[role] || !Array.isArray(moves)) {
      sendState(roomId, room);
      return;
    }

    const active = (role === "Player 1" ? room.state.player1Deck : room.state.player2Deck).slice(0, 2);
    if (new Set(moves.map(move => move.deckid)).size !== moves.length ||
        moves.some(move => move.player !== role || !active.some(card => card.deckid === move.deckid && card.currentStats.hp > 0))) {
      sendState(roomId, room);
      return;
    }
    room.pendingMoves[role] = moves;
    const first = room.pendingMoves["Player 1"];
    const second = room.pendingMoves["Player 2"];
    if (!first || !second) return;

    const before = room.state;
    const result = processTurn(before, [...first, ...second]);
    room.pendingMoves = {};
    publish(roomId, room, before, result);
  });

  socket.on("disconnect", (reason) => {
    const release = () => {
      pendingReleases.delete(socket.id);
      if (io.sockets.sockets.has(socket.id)) return;
      console.log("User disconnected:", socket.id);
      for (const [roomId, room] of Object.entries(rooms)) {
        if (!room.players.some(p => p.id === socket.id)) continue;
        room.players = room.players.filter((p) => p.id !== socket.id);
        io.to(roomId).emit("playerLeft", { players: room.players });

        if (room.players.length === 0) {
          delete rooms[roomId];
          console.log(`Room ${roomId} deleted`);
        }
      }
    };
    if (reason === "client namespace disconnect") release();
    else pendingReleases.set(socket.id, setTimeout(release, recoveryWindow).unref());
  });
});

const PORT = Number(process.env.PORT || 3001);
server.listen(PORT, () => {
  const address = server.address();
  if (address && typeof address === "object") console.log(`Socket.IO server running on port ${address.port}`);
});

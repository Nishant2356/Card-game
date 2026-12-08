import { Server, Socket } from "socket.io";
import express from "express";
import { createServer } from "node:http";
import { GameState, PlayerType, SelectedMove } from "../../types";
import {
  ensureBattleCard,
  processTurn,
  triggerBattleStartSwitchIns,
  triggerSwitchInForCard,
} from "../../../lib/battleEngine/engine";

interface Player {
  id: string;
  name: string;
  player: PlayerType;
}

interface Room {
  players: Player[];
  roomPlayers: PlayerType[];
  state: GameState;
  initialSwitchInDone?: boolean;
  pendingMoves: Partial<Record<PlayerType, SelectedMove[]>>;
}

// In-memory storage for rooms
const rooms: Record<string, Room> = {};

const app = express();
const server = createServer(app);
const io = new Server(server, {
  cors: {
    origin: "http://localhost:3000", // Next.js frontend URL
    methods: ["GET", "POST"],
  },
});

io.on("connection", (socket: Socket) => {
  console.log("A user connected:", socket.id);

  // Player creates a room
  socket.on("createRoom", ({ roomId, playerName }: { roomId: string; playerName: string }) => {
    if (rooms[roomId]) {
      socket.emit("error", "Room already exists");
      return;
    }

    rooms[roomId] = {
      players: [],
      roomPlayers: ["Player 2", "Player 1"],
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
    } else {
      console.log("can only join two players");
    }
  });

  // Player joins a room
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
      console.log("can only join two players");
    }

    socket.join(roomId);

    io.to(roomId).emit("playerJoined", {
      players: room.players,
    });

    console.log(`${playerName} joined ${roomId}`);
  });

  // When a player selects a team
  socket.on("teamSelected", ({ teams, roomId }) => {
    console.log("Team selected for room:", roomId, teams);
    io.to(roomId).emit("teamSelected", teams);
  });

  // Trigger character selection navigation (from waiting room)
  socket.on("goToPreparation", (roomId: string) => {
    io.to(roomId).emit("goToPreparation", roomId);
  });

  // Trigger battle prep navigation
  socket.on("goToBattle", (roomId) => {
    io.to(roomId).emit("goToBattle", roomId);
  });

  socket.on("getPlayerData", (roomId) => {
    if (!rooms[roomId]) return;
    io.to(roomId).emit("getPlayerData", rooms[roomId].players);
  });

  socket.on("gameNotification", ({ roomId, type, message, originId, ...meta }) => {
    socket.to(roomId).emit("gameNotification", { type, message, originId, ...meta });
  });

  // Legacy/initial state sync (team initialization — preserves server-authoritative slotDurationEffects)
  socket.on("syncGameState", ({ roomId, gameState }: { roomId: string; gameState: GameState }) => {
    if (rooms[roomId]) {
      const prevSlotEffects = rooms[roomId].state.slotDurationEffects;
      rooms[roomId].state = {
        ...gameState,
        slotDurationEffects: prevSlotEffects ?? gameState.slotDurationEffects ?? {},
      };
    }
    socket.to(roomId).emit("updateGameState", gameState);
  });

  // Trigger ON_SWITCH_IN abilities once when battle starts
  socket.on("battleStart", ({ roomId, snapshot }: { roomId: string; snapshot?: GameState }) => {
    const room = rooms[roomId];
    if (!room || room.initialSwitchInDone) return;

    const baseState =
      room.state.player1Deck.length > 0 && room.state.player2Deck.length > 0
        ? room.state
        : snapshot;
    if (!baseState || baseState.player1Deck.length === 0 || baseState.player2Deck.length === 0) {
      return;
    }

    room.initialSwitchInDone = true;
    const { newState, log } = triggerBattleStartSwitchIns(baseState);
    room.state = newState;

    if (log.length > 0) {
      io.to(roomId).emit("turnResult", { newState, log });
    }
  });

  // ── AUTHORITATIVE TURN EXECUTION (Step 8) ─────────────────────────────────
  socket.on(
    "submitTurn",
    ({
      roomId,
      selectedMoves,
      snapshot,
    }: {
      roomId: string;
      selectedMoves: SelectedMove[];
      snapshot?: GameState;
    }) => {
      const room = rooms[roomId];
      if (!room) return;

      // Use server state, or bootstrap from client snapshot if decks haven't synced yet
      const baseState =
        room.state.player1Deck.length > 0 && room.state.player2Deck.length > 0
          ? room.state
          : (snapshot ?? room.state);

      const { newState, log } = processTurn(baseState, selectedMoves);
      room.state = newState;

      // Broadcast authoritative result + battle log to BOTH players
      io.to(roomId).emit("turnResult", { newState, log });
    }
  );

  // ── SIMULTANEOUS TURN CONFIRMATION ──────────────────────────────────────
  socket.on(
    "playerConfirmMoves",
    ({
      roomId,
      player,
      moves,
      snapshot,
    }: {
      roomId: string;
      player: PlayerType;
      moves: SelectedMove[];
      snapshot?: GameState;
    }) => {
      const room = rooms[roomId];
      if (!room) return;

      if (
        snapshot &&
        (room.state.player1Deck.length === 0 || room.state.player2Deck.length === 0)
      ) {
        room.state = snapshot;
      }

      room.pendingMoves[player] = moves;

      const p1Ready = room.pendingMoves["Player 1"] !== undefined;
      const p2Ready = room.pendingMoves["Player 2"] !== undefined;

      io.to(roomId).emit("playerConfirmedStatus", {
        "Player 1": p1Ready,
        "Player 2": p2Ready,
      });

      if (p1Ready && p2Ready) {
        const combinedMoves = [
          ...(room.pendingMoves["Player 1"] ?? []),
          ...(room.pendingMoves["Player 2"] ?? []),
        ];
        room.pendingMoves = {};

        io.to(roomId).emit("playerConfirmedStatus", {
          "Player 1": false,
          "Player 2": false,
        });

        const { newState, log } = processTurn(room.state, combinedMoves);
        room.state = newState;
        io.to(roomId).emit("turnResult", { newState, log });
      }
    }
  );

  // ── AUTHORITATIVE CARD SWAP + ON_SWITCH_IN ABILITIES ─────────────────────
  socket.on(
    "swapCard",
    ({
      roomId,
      player,
      activeIndex,
      benchIndex,
    }: {
      roomId: string;
      player: PlayerType;
      activeIndex: number;
      benchIndex: number;
    }) => {
      const room = rooms[roomId];
      if (!room) return;

      const p1Deck = room.state.player1Deck.map(ensureBattleCard);
      const p2Deck = room.state.player2Deck.map(ensureBattleCard);
      const targetDeck = player === "Player 1" ? p1Deck : p2Deck;

      const active = targetDeck.slice(0, 2);
      const benched = targetDeck.slice(2);
      if (benched.length === 0) return;

      const aIdx = Math.max(0, Math.min(activeIndex, active.length - 1));
      const bIdx = Math.max(0, Math.min(benchIndex, benched.length - 1));

      const enteringCard = benched[bIdx];
      const leavingCard = active[aIdx];

      active[aIdx] = enteringCard;
      benched[bIdx] = leavingCard;

      const updatedDeck = [...active, ...benched];
      const nextP1Deck = player === "Player 1" ? updatedDeck : p1Deck;
      const nextP2Deck = player === "Player 2" ? updatedDeck : p2Deck;

      const log = [
        {
          type: "swap" as const,
          message: `${enteringCard.character.name} swapped into battle!`,
          actorDeckid: enteringCard.deckid,
          delay: 700,
        },
        ...triggerSwitchInForCard(enteringCard, nextP1Deck, nextP2Deck),
      ];

      room.state.player1Deck = nextP1Deck as any;
      room.state.player2Deck = nextP2Deck as any;
      room.state.log = log;
      io.to(roomId).emit("turnResult", { newState: room.state, log });
    }
  );

  // Handle disconnect
  socket.on("disconnect", () => {
    console.log("User disconnected:", socket.id);
    for (const [roomId, room] of Object.entries(rooms)) {
      room.players = room.players.filter((p) => p.id !== socket.id);
      io.to(roomId).emit("playerLeft", { players: room.players });

      if (room.players.length === 0) {
        delete rooms[roomId];
        console.log(`Room ${roomId} deleted`);
      }
    }
  });
});

const PORT = 3001;
server.listen(PORT, () => {
  console.log(`Socket.IO server running on port ${PORT}`);
});

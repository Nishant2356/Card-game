
"use client";

import { portrait } from "@/lib/portrait";
import { BattleJournal, LiveNotice, saveBattle } from "@/components/BattleJournal";
import { createBattleAudio } from "@/lib/battleEngine/battleAudio";
import { battleNote, eventDuration, type BattleNote } from "@/socket-server/src/battleEngine/playback";
import { Blizzard } from "@/components/Blizzard";
import { FrozenLotuses } from "@/components/FrozenLotuses";
import { StatFlow, type StatFrame } from "@/components/StatFlow";
import { Sparks } from "@/components/ArenaFrame";
import { DomainField, activeDomain, domainFor } from "@/components/DomainField";
import { Shield, Swords } from "lucide-react";
import { TargetDetails, SelectedMove, Deck, GameState, BattleLogEntry } from "../types";
import { useState, useEffect, useRef } from "react";
import BattleCard from "@/components/BattleCard/page";
import { Move, Character } from "../types";
import DeckModal from "../../components/modals/DeckModal";
import toast, { Toaster } from "react-hot-toast";
import { v4 as uuidv4 } from 'uuid';
import { botActions, botReplacements, switchAction } from "@/lib/battleEngine/bot";
import { playCompass } from "@/lib/battleEngine/compassArt";
import { queueStrike } from "@/lib/battleEngine/shardStrike";
import { usePathname, useRouter } from "next/navigation";
import TargetSelectionModal from "../../components/modals/TargetSelectionModal";
import SwapSelectorModal from "../../components/modals/SwapSelectorModal";
import OpponentCard from "@/components/OpponentCard/page";
import { useSocketContext } from "@/context/SocketContext";

import ReplacementModal from "@/components/modals/ReplacementModal";
import { processTurn, replaceFainted, replacementSlots, targetsFaintedFighter, triggerBattleStartSwitchIns } from "@/lib/battleEngine/engine";

const statusColors = {
  burn: "bg-orange-950 text-orange-200",
  freeze: "bg-cyan-950 text-cyan-100",
  paralysis: "bg-yellow-950 text-yellow-200",
  poison: "bg-purple-950 text-purple-200",
  sleep: "bg-indigo-950 text-indigo-200",
  flinch: "bg-slate-950 text-slate-200",
};

function StatusBadge({ card }: { card: Deck }) {
  if (!card.status || card.currentStats.hp <= 0) return null;
  return (
    <span className={`absolute left-2 z-10 pointer-events-none rounded border px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide shadow-md ${card.substituteHP ? "top-14" : "top-6"} ${statusColors[card.status]}`}>
      {card.status}
    </span>
  );
}

function SubstituteBadge({ card }: { card: Deck }) {
  if (!card.substituteHP || card.currentStats.hp <= 0) return null;
  return (
    <span className="absolute top-6 left-2 z-10 pointer-events-none flex items-center gap-1 rounded-md border border-teal-300 bg-teal-950/95 px-1.5 py-1 text-[10px] font-bold text-teal-100">
      <Shield size={12} /> Substitute · {card.substituteHP} HP
    </span>
  );
}

export default function BattlePage() {
  const [audio] = useState(createBattleAudio);
  const journal = useRef<BattleNote[]>([]);
  const [awaitingFrame, setAwaitingFrame] = useState(false);
  const [notes, setNotes] = useState<BattleNote[]>([]);
  function record(entries: BattleNote[]) {
    journal.current = entries;
    setNotes(entries);
  }
  useEffect(() => () => audio.stop(), [audio]);
  const [statFrame, setStatFrame] = useState<StatFrame | null>(null);
  const statSequence = useRef(0);
  function showStatFlow(entry: BattleLogEntry, elapsed = 0) {
    setStatFrame(entry.stageUpdates?.length ? {
      updates: entry.stageUpdates, elapsed, id: ++statSequence.current,
    } : null);
  }
  const shardCanvas = useRef<HTMLCanvasElement>(null);
  const cancelStrike = useRef<ReturnType<typeof queueStrike>>(undefined);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [isMusicPlaying, setIsMusicPlaying] = useState(true);
  const [domain, setDomain] = useState<ReturnType<typeof activeDomain>>();
  const [lotuses, setLotuses] = useState<NonNullable<GameState["fieldAnimations"]>>([]);
  const hail = useRef<{ target: string; time: number } | null>(null);
  const [field, setField] = useState<GameState["field"]>();
  const [firstDeck, setPlayer1Deck] = useState<Deck[]>([]);
  const [secondDeck, setPlayer2Deck] = useState<Deck[]>([]);
  const [replacing, setReplacing] = useState(false);
  const [deckOpen, setDeckOpen] = useState(false);
  const [teamsLoaded, setTeamsLoaded] = useState(false);
  const [processingMoves, setProcessingMoves] = useState(false);
  const [playerData, setPlayerData] = useState<any>({});

  const router = useRouter();

  const [selectedMoves, setSelectedMoves] = useState<SelectedMove[]>([]);
  const [targetModal, setTargetModal] = useState<{
    type: "single" | "double" | "select";
    deckid: string; // deckid of the move maker
    moveMaker: Character;
    move: Move;
    player: "Player 1" | "Player 2";
  } | null>(null);
  const [tempTargets, setTempTargets] = useState<TargetDetails[]>([]);
  const [glowingCards, setGlowingCards] = useState<{ moveMaker: string | null; targets: string[] }>({ moveMaker: null, targets: [] });
  const [round, setRound] = useState(1);

  // --- New state for swap-selection modal ---
  const [swapSelectorOpen, setSwapSelectorOpen] = useState(false);
  const [pendingSwap, setPendingSwap] = useState<{ benchIndex: number; swapPlayer: string } | null>(null);
  const [selectedActiveIndexForSwap, setSelectedActiveIndexForSwap] = useState<number | null>(null);
  const solo = usePathname().replace(/\/$/, "") === "/solo/battle";
  const { socket, myRoomId: roomId, playerMap } = useSocketContext();
  const myRoomId = solo ? null : roomId;

  const [matchUnavailable, setMatchUnavailable] = useState(false);
  const [hasConfirmedThisRound, setHasConfirmedThisRound] = useState(false);
  const [battleConnected, setBattleConnected] = useState(false);
  const initialDecks = useRef<Pick<GameState, "player1Deck" | "player2Deck"> | null>(null);

  // Helper for unique keys
  const getUniqueKey = (player: string, id: string | number) => `${player}-${id}`;

  useEffect(() => {
    const music = new Audio();
    music.src = "/sounds/background/hermit_battle_theme.mp3";
    music.loop = true;
    music.volume = 0.5;
    const stopRetry = () => {
      window.removeEventListener("click", retry);
      window.removeEventListener("keydown", retry);
    };
    const retry = (event: Event) => {
      if (event.target instanceof Element && event.target.closest('[aria-label="Battle music"]')) return;
      if (music.paused) void music.play().catch(() => {});
    };
    music.onplaying = () => { stopRetry(); setIsMusicPlaying(true); };
    music.onpause = () => setIsMusicPlaying(false);
    audioRef.current = music;
    void music.play().catch(error => {
      if (audioRef.current !== music || !music.paused) return;
      setIsMusicPlaying(false);
      if (error.name === "NotAllowedError") {
        window.addEventListener("click", retry);
        window.addEventListener("keydown", retry);
      }
    });

    return () => {
      stopRetry();
      music.onplaying = null;
      music.onpause = null;
      music.pause();
      audioRef.current = null;
    };
  }, []);
  

  // Close deck modal and open swap selector when pendingSwap is set.
  useEffect(() => {
    if (!pendingSwap) return;

    setDeckOpen(false);

    const t = setTimeout(() => setSwapSelectorOpen(true), 0);
    return () => clearTimeout(t);
  }, [pendingSwap]);

  const toggleMusic = () => {
    const music = audioRef.current;
    if (!music) return;
    if (music.paused) {
      music.play().catch(() => setIsMusicPlaying(false));
    } else {
      music.pause();
    }
  };

  useEffect(() => {
    let cancelled = false;
    const storedTeams = solo ? sessionStorage.getItem("soloTeams") : localStorage.getItem("battleTeams");
    if (!storedTeams) {
      if (solo) router.replace("/solo");
      return;
    }

    const teams = JSON.parse(storedTeams);

    const allCharNames = teams.flatMap((team: any) =>
      team.characters.map((char: any) => char.name)
    );

    if (allCharNames.length === 0) return;

    // First, fetch character details
    fetch(process.env.NEXT_PUBLIC_ANDROID === "1" ? "/fighters.json" : `/api/characterByName?names=${encodeURIComponent(allCharNames.join(","))}`)
      .then((res) => {
        if (!res.ok) throw new Error("Roster unavailable");
        return res.json();
      })
      .then((characterData) => {
        if (cancelled) return;
        const mapDeck = (team: any) =>
          team.characters.map((char: any) => {
            const fullChar = characterData.find((c: any) => c.name === char.name);
            const selectedMoves = char.moves.map((saved: Move) =>
              fullChar?.movePool.find((move: Move) => typeof saved.id === "number" ? move.id === saved.id : move.name === saved.name)
            ).filter(Boolean).slice(0, 4);
            return {
              deckid: uuidv4(),
              player: team.player,
              character: { ...(myRoomId ? portrait(fullChar, "web") : fullChar), selectedMoves },
              maxHP: fullChar?.stats?.hp || 100,
              currentStats: { ...fullChar?.stats }
            };
          });

        const decks = {
          player1Deck: mapDeck(teams.find((t: any) => t.player === "Player 1")),
          player2Deck: mapDeck(teams.find((t: any) => t.player === "Player 2")),
        };
        initialDecks.current = decks;
        if (!myRoomId) {
          const opening = triggerBattleStartSwitchIns({
            ...decks, round: 1, turn: "Player 1", selectedMoves: [], teamsLoaded: true,
            processingMoves: false, glowingCards: { moveMaker: null, targets: [] },
            faintedPlayer1: {}, faintedPlayer2: {},
            activePlayer1Count: decks.player1Deck.length, activePlayer2Count: decks.player2Deck.length,
          });
          setPlayer1Deck(opening.newState.player1Deck);
          setPlayer2Deck(opening.newState.player2Deck);
          playOffline(opening);
        }

        setTeamsLoaded(true);
      }).catch(() => { if (!cancelled) setMatchUnavailable(true); });
    return () => { cancelled = true; };
  }, [myRoomId, solo, router]);


  const localDeck = (deck: Deck[]) => !myRoomId || process.env.NEXT_PUBLIC_ANDROID !== "1" ? deck :
    deck.map(card => ({ ...card, character: portrait(card.character, "local") }));
  const player1Deck = localDeck(firstDeck);
  const player2Deck = localDeck(secondDeck);
  const player1Active = player1Deck.slice(0, 2);
  const player1Benched = player1Deck.slice(2);
  const player2Active = player2Deck.slice(0, 2);
  const player2Benched = player2Deck.slice(2);

  const assignedRole = playerMap[socket?.id ?? ""];
  const [lastRole, setLastRole] = useState<GameState["turn"]>();
  useEffect(() => { if (assignedRole) setLastRole(assignedRole); }, [assignedRole]);
  const mapPlayer = solo ? "Player 1" : assignedRole ?? lastRole;
  const onlineReady = !myRoomId ? teamsLoaded : (!matchUnavailable && battleConnected && teamsLoaded && !!mapPlayer);
  let bottomCards = player1Active;
  let topCards = player2Active;
  let bottomPlayer: "Player 1" | "Player 2" = "Player 1";
  let topPlayer: "Player 1" | "Player 2" = "Player 2"
  if (mapPlayer == "Player 2") {
    let temp = topCards;
    topCards = bottomCards;
    bottomCards = temp
    let temp2 = topPlayer
    topPlayer = bottomPlayer
    bottomPlayer = temp2
  }

  const ownDeck = bottomPlayer === "Player 1" ? player1Deck : player2Deck;
  const needsReserve = replacing && replacementSlots(ownDeck).length > 0;
  const battlefieldCards = [
    ...player1Active.map((c, i) => ({ ...c, player: "Player 1" as const, activeIndex: i })),
    ...player2Active.map((c, i) => ({ ...c, player: "Player 2" as const, activeIndex: i })),
  ];

  const faintedFighters = [
    ...player1Deck.map((card, activeIndex) => ({ ...card, player: "Player 1" as const, activeIndex })),
    ...player2Deck.map((card, activeIndex) => ({ ...card, player: "Player 2" as const, activeIndex })),
  ].filter(card => card.currentStats.hp === 0);

  const handleMoveSelect = async (
    deckid: string,
    player: "Player 1" | "Player 2",
    character: Character,
    hp: number,
    move: Move | null
  ) => {
    if (replacing || !onlineReady || hasConfirmedThisRound || processingMoves) return;
    if (hp <= 0) return;
    // remove any prior selection for this card (by deckid)
    setSelectedMoves((prev) => prev.filter((m) => !(m.player === player && m.deckid === deckid)));

    // If this was a deselect (move === null)
    if (!move) {
      return;
    }

    const moveDetails = character.movePool.find(m => m.id === move.id);
    if (!moveDetails) return;
    setTempTargets([]);
    if (targetsFaintedFighter(moveDetails)) {
      if (!faintedFighters.length) {
        toast("Neither team has a fainted fighter to revive.");
        return;
      }
      setTargetModal({ type: "single", deckid, moveMaker: character, move: moveDetails, player });
      return;
    }


    for (const targetType of (moveDetails.targetTypes ?? [])) {
      if (targetType === "self") {
        const charDeck = player === "Player 1" ? player1Active : player2Active;
        const targetIndex = Math.max(0, charDeck.findIndex((c) => c.deckid === deckid));
        const targets: TargetDetails[] = [{ deckid, character, player, targetIndex }];
        addMove(deckid, player, character, targets, moveDetails);
        return;
      }
      if (targetType === "all") {
        const targets: TargetDetails[] = battlefieldCards
          .filter((c) => c.deckid !== deckid)
          .map((c) => ({
            deckid: c.deckid,
            character: c.character,
            player: c.player,
            targetIndex: (c as any).activeIndex as number
          }));
        addMove(deckid, player, character, targets, moveDetails);
        return;
      }
      if (targetType === "single") {
        setTargetModal({ type: "single", deckid, moveMaker: character, move: moveDetails, player });
        return;
      }
      if (targetType === "double") {
        const livingEnemies = battlefieldCards.filter(c => c.player !== player && c.currentStats.hp > 0);
        setTargetModal({ type: livingEnemies.length === 1 ? "single" : "double", deckid, moveMaker: character, move: moveDetails, player });
        return;
      }
      if (targetType === "select") {
        setTargetModal({ type: "select", deckid, moveMaker: character, move: moveDetails, player });
        return;
      }
    }
  };

  const addMove = (
    deckid: string,
    player: "Player 1" | "Player 2",
    moveMaker: Character,
    targets: TargetDetails[],
    move: Move
  ) => {
    setSelectedMoves((prev) => [...prev, { deckid, player, moveMaker, targets, move }]);
    setTargetModal(null);
    setTempTargets([]);
  };

  const handleTargetConfirm = () => {
    if (!targetModal) return;
    if (targetModal.type === "select") {
      if (tempTargets.length < 1) return;
    } else {
      const required = targetModal.type === "single" ? 1 : 2;
      if (tempTargets.length !== required) return;
    }
    addMove(
      targetModal.deckid,
      targetModal.player,
      targetModal.moveMaker,
      tempTargets,
      targetModal.move
    );
  };

  // toggleTempTarget now captures the activeIndex so we can resolve slot later
  const toggleTempTarget = (card: any) => {
    setTempTargets((prev) => {
      const found = prev.find((t) => t.player === card.player && t.targetIndex === card.activeIndex && t.deckid === card.deckid);
      if (found) {
        return prev.filter((t) => !(t.player === card.player && t.targetIndex === card.activeIndex && t.deckid === card.deckid));
      } else {
        if (targetModal?.type === "single") return [{ deckid: card.deckid, character: card.character, player: card.player, targetIndex: card.activeIndex }];
        if (targetModal?.type === "double" && prev.length < 2) return [...prev, { deckid: card.deckid, character: card.character, player: card.player, targetIndex: card.activeIndex }];
        if (targetModal?.type === "select") return [...prev, { deckid: card.deckid, character: card.character, player: card.player, targetIndex: card.activeIndex }];
        return prev;
      }
    });
  };

  const swapMethod = (benchIndex: number, swapPlayer: string): void => {
    if (mapPlayer !== swapPlayer || processingMoves || hasConfirmedThisRound) return;
    setPendingSwap({ benchIndex, swapPlayer });
    setSelectedActiveIndexForSwap(null);
  };

  const confirmSwap = () => {
    if (!pendingSwap || selectedActiveIndexForSwap === null || pendingSwap.swapPlayer !== mapPlayer || processingMoves || hasConfirmedThisRound) return;

    const { benchIndex, swapPlayer } = pendingSwap;
    const isPlayer1 = swapPlayer.toLowerCase().includes("player 1");

    const targetPlayer: "Player 1" | "Player 2" = isPlayer1 ? "Player 1" : "Player 2";
    const deck = isPlayer1 ? player1Deck : player2Deck;
    const active = deck.slice(0, 2);
    const benched = deck.slice(2);
    if (benched.length === 0) {
      setSwapSelectorOpen(false);
      setPendingSwap(null);
      setSelectedActiveIndexForSwap(null);
      return;
    }
    const bIdx = Math.max(0, Math.min(benchIndex, benched.length - 1));
    const aIdx = Math.max(0, Math.min(selectedActiveIndexForSwap, active.length - 1));
    const leavingCard = active[aIdx];
    const enteringCard = benched[bIdx];

    if ((enteringCard?.currentStats?.hp ?? 0) <= 0) {
      toast.error(`${enteringCard.character.name} has fainted and cannot switch in!`);
      return;
    }

    // Prevent queuing the same benched card for two slots in the same turn
    const alreadyQueued = selectedMoves.some(
      (m) => m.player === targetPlayer && m.actionType === "swap" && m.swapTarget?.benchDeckid === enteringCard.deckid && m.deckid !== leavingCard.deckid
    );
    if (alreadyQueued) {
      toast.error(`${enteringCard.character.name} is already queued to switch in!`);
      return;
    }

    const swapAction = switchAction(deck, aIdx, bIdx);

    setSelectedMoves((prev) => [
      ...prev.filter((m) => !(m.player === targetPlayer && m.deckid === leavingCard.deckid)),
      swapAction,
    ]);
    setSwapSelectorOpen(false);
    setPendingSwap(null);
    setSelectedActiveIndexForSwap(null);
  };

  const cancelSwap = () => {
    setSwapSelectorOpen(false);
    setPendingSwap(null);
    setSelectedActiveIndexForSwap(null);
  };

  const applyFrame = (entry: BattleLogEntry, elapsed = 0) => {
    if (entry.castAnimation === "compass_needle" && entry.actorDeckid && elapsed < eventDuration(entry)) {
      cancelStrike.current?.();
      cancelStrike.current = playCompass(shardCanvas.current, entry.actorDeckid, elapsed);
    }
    const weather = entry.weatherUpdate;
    if (weather !== undefined) {
      setField(prev => ({ lotusUntil: {}, ...prev, weather: weather ?? undefined }));
    }
    if (entry.hailHit) hail.current = { target: entry.hailHit, time: performance.now() - elapsed };
    const scene = entry.fieldAnimation;
    if (scene?.name === "frozen_lotuses" && scene.side) {
      setLotuses(prev => [...prev.filter(item => item.side !== scene.side), scene]);
    }
    if (entry.lotusExpired) {
      setLotuses(prev => prev.filter(item => item.side !== entry.lotusExpired));
    }
    const effect = domainFor(entry.fieldAnimation?.name);
    if (effect) setDomain({ effect, started: performance.now() - elapsed });
    if (entry.deckUpdates) {
      setPlayer1Deck(entry.deckUpdates.player1Deck);
      setPlayer2Deck(entry.deckUpdates.player2Deck);
    }
    const { hpUpdates, substituteUpdate, statusUpdate } = entry;
    if (!hpUpdates?.length && !substituteUpdate && !statusUpdate) return;
    const patchDeck = (deck: Deck[]) =>
      deck.map((card) => {
        const update = hpUpdates?.find((u) => u.deckid === card.deckid);
        const shield = substituteUpdate?.deckid === card.deckid ? substituteUpdate.hp : undefined;
        const status = statusUpdate?.deckid === card.deckid ? statusUpdate.status : card.status;
        if (!update && shield === undefined && status === card.status) return card;
        const hp = update?.currentHP ?? card.currentStats.hp;
        return {
          ...card,
          status,
          substituteHP: hp > 0 ? shield ?? card.substituteHP : 0,
          currentHP: hp,
          currentStats: { ...card.currentStats, hp },
        };
      });
    setPlayer1Deck((prev) => patchDeck(prev));
    setPlayer2Deck((prev) => patchDeck(prev));
  };

  const offlineState = useRef<GameState | null>(null);
  const offlineTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => {
    clearTimeout(offlineTimer.current);
    cancelStrike.current?.();
  }, []);

  const finishOffline = (state: GameState) => {
    setStatFrame(null);
    offlineState.current = state;
    setPlayer1Deck(state.player1Deck);
    setPlayer2Deck(state.player2Deck);
    setRound(state.round);
    setField(state.field);
    setDomain(activeDomain(state.fieldAnimations));
    setLotuses((state.fieldAnimations ?? []).filter(item => item.name === "frozen_lotuses"));
    setReplacing(state.phase === "REPLACING");
    setProcessingMoves(false);
    setGlowingCards({ moveMaker: null, targets: [] });
    if (state.phase === "GAME_OVER") {
      saveBattle(journal.current);
      const result = new URLSearchParams();
      if (solo) result.set("mode", "solo");
      if (state.winner) result.set("winner", state.winner);
      router.replace("/winner-page?" + result.toString());
    }
  };

  const chooseReplacements = (ids: string[]) => {
    if (myRoomId) {
      if (!socket?.connected || !onlineReady || hasConfirmedThisRound) return;
      setHasConfirmedThisRound(true);
      socket.emit("replaceFainted", { roomId: myRoomId, round, ids });
    } else if (offlineState.current) {
      const state = offlineState.current;
      const enemyIds = botReplacements(state.player2Deck);
      playOffline(replaceFainted(state, ids, enemyIds));
    }
  };

  const playOffline = ({ newState, log }: ReturnType<typeof processTurn>) => {
    setDeckOpen(false);
    setProcessingMoves(true);
    let index = 0;
    const eventRound = offlineState.current?.round ?? 1;
    const next = () => {
      const entry = log[index++];
      if (!entry) {
        finishOffline(newState);
        if (newState.phase === "REPLACING" && !replacementSlots(newState.player1Deck).length) {
          chooseReplacements([]);
        }
        return;
      }
      setGlowingCards({ moveMaker: entry.actorDeckid ?? null, targets: entry.targetDeckids ?? [] });
      applyFrame(entry);
      showStatFlow(entry);
      const delay = eventDuration(entry);
      audio.play(entry);
      record([...journal.current, battleNote(entry, eventRound)]);
      cancelStrike.current = queueStrike(shardCanvas.current, log[index], delay) ?? cancelStrike.current;
      offlineTimer.current = setTimeout(next, delay);
    };
    next();
  };

  const handleConfirm = () => {
    if (replacing || processingMoves) return;
    if (myRoomId) {
      if (!onlineReady || !socket?.connected || hasConfirmedThisRound || processingMoves) return;
      setHasConfirmedThisRound(true);
      socket.emit("playerConfirmMoves", {
        roomId: myRoomId,
        moves: selectedMoves,
        round,
      });
    } else {
      if (!offlineState.current) return;
      const actions = solo ? [...selectedMoves, ...botActions(offlineState.current)] : selectedMoves;
      playOffline(processTurn(offlineState.current, actions));
      setSelectedMoves([]);
    }
  };

  useEffect(() => {
    if (!socket || !myRoomId || mapPlayer !== "Player 1" || !teamsLoaded) return;
    const start = () => socket.emit("battleStart", { roomId: myRoomId, snapshot: initialDecks.current });
    if (socket.connected) start();
    socket.on("connect", start);
    return () => { socket.off("connect", start); };
  }, [socket, myRoomId, mapPlayer, teamsLoaded]);

  useEffect(() => {
    if (!socket || !myRoomId || !mapPlayer) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let receivedRound = 0;
    let playingSince: number | undefined;
    let clockOffset: number | undefined;

    const sync = () => {
      const sent = Date.now();
      socket.emit("getPlayerData", myRoomId);
      socket.emit("getBattleState", myRoomId, (serverTime: number) => {
        clockOffset = serverTime - (sent + Date.now()) / 2;
      });
    };
    const unavailable = (id: string) => { if (id === myRoomId) setMatchUnavailable(true); };
    const playerLeft = ({ players }: { players: unknown[] }) => { if (players.length < 2) setMatchUnavailable(true); };
    const disconnected = () => {
      setBattleConnected(false);
    };
    const applyState = (state: GameState) => {
      setPlayer1Deck(state.player1Deck);
      setPlayer2Deck(state.player2Deck);
      setRound(state.round);
      setField(state.field);
      setDomain(activeDomain(state.fieldAnimations));
      setLotuses((state.fieldAnimations ?? []).filter(item => item.name === "frozen_lotuses"));
    };

    let names: Record<string, string> = {};
    const handleGetPlayerData = (data: { player: string; name: string }[]) => {
      names = Object.fromEntries(data.map(p => [p.player, p.name]));
      setPlayerData(names);
      if (data.length < 2) setMatchUnavailable(true);
    };
    
  
    const receive = (packet: {
      roomId: string;
      state: GameState;
      history?: BattleNote[];
      playback?: { before: GameState; startsAt: number; endsAt: number; log: BattleLogEntry[] };
      confirmed: Record<"Player 1" | "Player 2", boolean>;
      serverTime: number;
    }) => {
      if (packet.roomId !== myRoomId || packet.state.round < receivedRound) return;
      const { state, playback } = packet;
      setBattleConnected(true);
      setHasConfirmedThisRound(packet.confirmed[mapPlayer]);
      if (playback && playingSince === playback.startsAt) return;
      clearTimeout(timer);
      cancelStrike.current?.();
      cancelStrike.current = undefined;
      setStatFrame(null);
      if (state.round !== receivedRound) {
        setSelectedMoves([]);
        setTargetModal(null);
        setTempTargets([]);
        setDeckOpen(false);
        setPendingSwap(null);
        setSwapSelectorOpen(false);
      }
      receivedRound = state.round;
      const previous = packet.history ?? [];
      const timeline = playback
        ? previous.concat(playback.log.map(entry => battleNote(entry, playback.before.round)))
        : previous;
      const finish = () => {
        setStatFrame(null);
        record(timeline);
        playingSince = undefined;
        setReplacing(state.phase === "REPLACING");
        applyState(state);
        if (state.phase === "GAME_OVER") {
          saveBattle(timeline);
          const query = state.winner ? "?winner=" + encodeURIComponent(names[state.winner] || state.winner) : "";
          router.push("/winner-page" + query);
        }
        setGlowingCards({ moveMaker: null, targets: [] });
        setProcessingMoves(false);
      };
      const offset = clockOffset ?? packet.serverTime - Date.now();
      const now = () => Date.now() + offset;
      if (!playback || now() >= playback.endsAt) {
        finish();
        return;
      }
      playingSince = playback.startsAt;
      setReplacing(false);
      setDeckOpen(false);
      setProcessingMoves(true);
      record(previous);
      setAwaitingFrame(true);
      applyState(playback.before);
      let index = 0;
      let due = playback.startsAt;
      const tick = () => {
        const time = now();
        if (time >= playback.endsAt) { finish(); return; }
        while (index < playback.log.length && due <= time) {
          const entry = playback.log[index++];
          const elapsed = time - due;
          applyFrame(entry, elapsed);
          due += entry.delay ?? 1100;
          if (due > time) {
            setGlowingCards({ moveMaker: entry.actorDeckid ?? null, targets: entry.targetDeckids ?? [] });
            showStatFlow(entry, elapsed);
            setAwaitingFrame(false);
            audio.play(entry);
            cancelStrike.current = queueStrike(shardCanvas.current, playback.log[index], due - time) ?? cancelStrike.current;
            record(timeline.slice(0, previous.length + index));
          }
        }
        timer = setTimeout(tick, Math.max(0, due - now()));
      };
      tick();
    };

    socket.on("battleUnavailable", unavailable);
    socket.on("playerLeft", playerLeft);
    socket.on("connect", sync);
    socket.on("disconnect", disconnected);
    socket.on("getPlayerData", handleGetPlayerData);
    socket.on("battleState", receive);
    if (socket.connected) sync();
    const visible = () => { if (!document.hidden && socket.connected) sync(); };
    document.addEventListener("visibilitychange", visible);
    return () => {
      clearTimeout(timer);
      cancelStrike.current?.();
      socket.off("battleUnavailable", unavailable);
      socket.off("playerLeft", playerLeft);
      socket.off("connect", sync);
      socket.off("disconnect", disconnected);
      socket.off("getPlayerData", handleGetPlayerData);
      socket.off("battleState", receive);
      document.removeEventListener("visibilitychange", visible);
    };
  }, [socket, myRoomId, mapPlayer, router, audio]);


  return (
    <div className="arena-stage combat">
      <Sparks/>
      <header className="w-full max-w-6xl mx-auto mb-6 flex items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-3">
            <div className="arena-sign" aria-hidden="true"><Swords size={27}/></div>
            <div>
              <h1 className="text-2xl text-white font-extrabold">Battle <em>arena</em></h1>
              <p className="text-sm text-white/70">Select your moves and lock in your turn.</p>
            </div>
          </div>
        </div>

        <div className="battle-controls flex items-center gap-3">
          <div className="px-3 py-2 bg-gradient-to-r from-black/50 to-white/2 rounded-lg border border-white/5">
            <div className="text-sm text-white font-semibold">{processingMoves ? "Resolving" : replacing ? "Replace" : hasConfirmedThisRound ? "Waiting" : "Choose"}</div>
            <div className="text-xs text-white/50">Round {round}</div>
          </div>

          <BattleJournal notes={notes}/>
          <button type="button" className="deck-trigger" aria-label="Open your deck" aria-haspopup="dialog" aria-expanded={deckOpen} disabled={!mapPlayer || replacing || processingMoves} title="Open your deck" onClick={() => setDeckOpen(true)}>
            <svg width="26" height="26" viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" aria-hidden="true">
              <g className="deck-cards" fill="#482522">
                <rect x="5" y="6" width="12" height="16" rx="2" transform="rotate(-18 11 14)"/>
                <rect x="15" y="6" width="12" height="16" rx="2" transform="rotate(18 21 14)"/>
                <rect x="10" y="2" width="12" height="17" rx="2" fill="#b53e30"/>
                <path d="m16 5 2.5 3-2.5 3-2.5-3Z" fill="#fff2dc" stroke="none"/>
              </g>
              <path d="M3 13h8l2.5 3h5l2.5-3h8l-2 15H5Z" fill="#58251f"/>
              <path d="M10 25l3-6h2l-3 6Zm4 0 3-6h2l-3 6Zm4 0 3-6h2l-3 6Z" stroke="none" fill="#ff8761"/>
            </svg>
            <span>Deck</span>
          </button>
          <button
            onClick={toggleMusic}
            aria-label="Battle music" aria-pressed={isMusicPlaying}
            className="flex items-center gap-2 bg-white/5 hover:bg-white/10 px-3 py-2 rounded-lg text-white"
            title="Toggle music"
          >
            <span className="text-lg">{isMusicPlaying ? "🔊" : "🔇"}</span>
            <span className="music-caption text-sm">{isMusicPlaying ? "Music ON" : "Music OFF"}</span>
          </button>
        </div>
      </header>

      {/* Main Arena */}
      {matchUnavailable && <div role="alert" className="text-center p-3">{solo ? "Could not load the solo battle." : "The match connection has ended."} <a className="underline" href="/">Return to arena</a></div>}
      <main className="battle-board mx-auto">
          <div className="arena-panel w-full p-6 rounded-2xl border border-white/5 shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <div className="truncate text-white font-bold text-lg">{playerData?.[bottomPlayer] || "You"} <span className="text-red-300">vs</span> {solo ? "Arena Bot" : playerData?.[topPlayer] || "Opponent"}</div>
              <div className="flex items-center gap-3">
                {field?.weather || field?.lotusUntil[topPlayer] || field?.lotusUntil[bottomPlayer] ? (
                  <div className="text-right text-[10px] font-bold text-cyan-200 leading-tight">
                    {field.weather && <div>Blizzard &middot; {field.weather.owner === bottomPlayer ? "Yours" : "Rival"} &middot; {field.weather.until - round + 1}T</div>}
                    {[topPlayer, bottomPlayer].map(side => field.lotusUntil[side] &&
                      <div key={side}>Lotuses &middot; {side === bottomPlayer ? "Your side" : "Rival side"} &middot; {field.lotusUntil[side]! - round + 1}T</div>)}
                  </div>
                ) : <div className="text-xs text-white/60">Active Fighters</div>}
                <div className="text-sm text-white/80 px-3 py-1 rounded bg-black/30">{battlefieldCards.filter(c => c.currentStats.hp > 0).length}</div>
              </div>
            </div>

            <div className="duel-field" data-domain={domain?.effect} data-weather={field?.weather?.kind}>
              {field?.weather?.kind === "blizzard" && <Blizzard hit={hail} />}
              {domain && <DomainField {...domain} />}
              <div className="battle-formation">
                <canvas ref={shardCanvas} className="battle-shards" aria-hidden="true" />
                {/* Opponent active (Player2) */}
                <div className="battle-rank relative">
                  <FrozenLotuses until={lotuses.find(item => item.side === topPlayer)?.until} position="top" />
                  {topCards.length === 0 ? (
                    <div className="text-white/60">No fighters</div>
                  ) : topCards.map((card, idx) => (
                    <div key={getUniqueKey(topPlayer, card.deckid)} className={`transform transition duration-300 ${glowingCards.moveMaker === card.deckid ? "scale-105" : ""}`}>
                      <div className="battle-slot" data-fighter={card.deckid}
                        data-light={card.character.theme?.primaryColor} data-dark={card.character.theme?.secondaryColor}
                        data-edge={card.character.theme?.borderColor} data-glow={card.character.theme?.glowColor}>
                        {card.crystalClone && card.currentStats.hp > 0 && (
                          <span className="pointer-events-none absolute top-14 right-2 z-10 rounded border border-cyan-200 bg-cyan-950 px-1 text-[10px] font-bold text-cyan-100">CLONE</span>
                        )}
                        <StatFlow frame={statFrame} deckid={card.deckid} />
                        <StatusBadge card={card} />
                        <SubstituteBadge card={card} />
                        <OpponentCard
                          character={card.character}
                          currentHP={card.currentStats.hp}
                          maxHP={card.maxHP}
                          isGlowing={glowingCards.moveMaker === card.deckid}
                          isTargetGlowing={glowingCards.targets.includes(card.deckid)}
                        />
                      </div>
                    </div>
                  ))}
                </div>

                {/* VS emblem */}
                <div className="duel-vs" aria-hidden="true">VS</div>

                {/* bottom active */}
                <div className="battle-rank relative">
                  <FrozenLotuses until={lotuses.find(item => item.side === bottomPlayer)?.until} position="bottom" />
                  {bottomCards.length === 0 ? (
                    <div className="text-white/60">No fighters</div>
                  ) : bottomCards.map((card, idx) => (
                    <div key={getUniqueKey(bottomPlayer, card.deckid)} className={`transform transition duration-300 ${glowingCards.moveMaker === card.deckid ? "scale-105" : ""}`}>
                      <div className="battle-slot" data-fighter={card.deckid}
                        data-light={card.character.theme?.primaryColor} data-dark={card.character.theme?.secondaryColor}
                        data-edge={card.character.theme?.borderColor} data-glow={card.character.theme?.glowColor}>
                        {card.crystalClone && card.currentStats.hp > 0 && (
                          <span className="pointer-events-none absolute top-14 right-2 z-10 rounded border border-cyan-200 bg-cyan-950 px-1 text-[10px] font-bold text-cyan-100">CLONE</span>
                        )}
                        <StatFlow frame={statFrame} deckid={card.deckid} />
                        <StatusBadge card={card} />
                        <SubstituteBadge card={card} />
                        <BattleCard
                          crystalClone={card.crystalClone}
                          substituteHP={card.substituteHP}
                          character={card.copiedAbility ? { ...card.character, abilities: [card.copiedAbility] } : card.character}
                          currentHP={card.currentStats.hp}
                          maxHP={card.maxHP}
                          currentStats={card.currentStats}
                          statStages={(card as any).statStages}
                          moveCooldowns={(card as any).moveCooldowns}
                          lockedMoveIds={card.lockedMoveIds}
                          selectedMoves={card.character.selectedMoves}
                          onMoveSelect={(move) => handleMoveSelect(card.deckid, bottomPlayer, card.character, card.currentStats.hp, move)}
                          selectedMove={selectedMoves.find((m) => m.player === bottomPlayer && m.deckid === card.deckid && m.actionType !== "swap")?.move}
                          pendingSwitch={(() => {
                            const sw = selectedMoves.find((m) => m.player === bottomPlayer && m.deckid === card.deckid && m.actionType === "swap");
                            return sw?.swapTarget ? { benchCharacterName: sw.swapTarget.benchCharacterName } : null;
                          })()}
                          onUndoSwitch={() => setSelectedMoves((prev) => prev.filter((m) => !(m.player === bottomPlayer && m.deckid === card.deckid && m.actionType === "swap")))}
                          disabled={replacing || card.currentStats.hp <= 0 || !onlineReady || hasConfirmedThisRound || processingMoves}
                          isGlowing={glowingCards.moveMaker === card.deckid}
                          isTargetGlowing={glowingCards.targets.includes(card.deckid)}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {processingMoves ? <LiveNotice notes={awaitingFrame ? [] : notes}/> : (
              <div className="mt-5 flex items-center justify-center">
                {replacing ? (
                  <p role="status" className="py-2 text-sm text-white/80">
                    {!onlineReady ? "Waiting for connection…" : needsReserve && !hasConfirmedThisRound ? "Choose a reserve" : "Waiting for opponent to send in a fighter…"}
                  </p>
                ) : hasConfirmedThisRound ? (
                  <div className="px-6 py-2.5 rounded-xl bg-white/5 border border-white/15 text-white/75 text-sm font-medium backdrop-blur-sm">
                    {matchUnavailable ? "Match ended" : battleConnected ? "Waiting for opponent..." : "Reconnecting?"}
                  </div>
                ) : (
                  <button
                    disabled={!onlineReady}
                    onClick={handleConfirm}
                    className="arena-action"
                  >
                    {onlineReady ? "Confirm Moves" : "Connecting to battle?"}
                  </button>
                )}
              </div>
            )}
          </div>
      </main>

      {needsReserve && onlineReady && !processingMoves && !hasConfirmedThisRound && (
        <ReplacementModal deck={ownDeck} onChoose={chooseReplacements} />
      )}

      {mapPlayer && (
        <DeckModal open={deckOpen} onOpenChange={setDeckOpen} swapMethod={swapMethod}
          title={mapPlayer} deck={mapPlayer === "Player 1" ? player1Benched : player2Benched}
          showSwap={onlineReady && !hasConfirmedThisRound && !processingMoves} />
      )}

      <SwapSelectorModal
        swapSelectorOpen={swapSelectorOpen}
        pendingSwap={pendingSwap}
        player1Active={player1Active}
        player2Active={player2Active}
        getUniqueKey={getUniqueKey}
        selectedActiveIndexForSwap={selectedActiveIndexForSwap}
        setSelectedActiveIndexForSwap={setSelectedActiveIndexForSwap}
        confirmSwap={confirmSwap}
        cancelSwap={cancelSwap}
      />

      <TargetSelectionModal
        battlefieldCards={targetModal && targetsFaintedFighter(targetModal.move)
          ? faintedFighters
          : battlefieldCards.filter(card => card.currentStats.hp > 0)}
        targetModal={targetModal}
        setTargetModal={setTargetModal}
        toggleTempTarget={toggleTempTarget}
        tempTargets={tempTargets}
        handleTargetConfirm={handleTargetConfirm}
        getUniqueKey={getUniqueKey}
      />
      <Toaster position="bottom-center" />
    </div>
  );
}

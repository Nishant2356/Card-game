
"use client";

import { Menu, Swords } from "lucide-react";
import { TargetDetails, SelectedMove, StatEffect, Deck, GameState, BattleLogEntry } from "../types";
import { useState, useEffect, useRef } from "react";
import BattleCard from "@/components/BattleCard/page";
import { Move, Character } from "../types";
import DeckModal from "../../components/modals/DeckModal";
import toast, { Toaster } from "react-hot-toast";
import { v4 as uuidv4 } from 'uuid';
import { useRouter } from "next/navigation";
import TargetSelectionModal from "../../components/modals/TargetSelectionModal";
import SwapSelectorModal from "../../components/modals/SwapSelectorModal";
import OpponentCard from "@/components/OpponentCard/page";
import { useSocketContext } from "@/context/SocketContext";

interface PartyMember {
  character: Character;
  player: "Player 1" | "Player 2";
}

export default function BattlePage() {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [isMusicPlaying, setIsMusicPlaying] = useState(false);
  const [player1Deck, setPlayer1Deck] = useState<Deck[]>([]);
  const [player2Deck, setPlayer2Deck] = useState<Deck[]>([]);
  const [deckOpen, setDeckOpen] = useState(false);
  const [faintedPlayer1, setFaintedPlayer1] = useState<{ [key: string]: boolean }>({});
  const [faintedPlayer2, setFaintedPlayer2] = useState<{ [key: string]: boolean }>({});
  const [activePlayer1Count, setActivePlayer1Count] = useState(4);
  const [activePlayer2Count, setActivePlayer2Count] = useState(4);
  const [teamsLoaded, setTeamsLoaded] = useState(false);
  const [processingMoves, setProcessingMoves] = useState(false);
  const [allMoveDetails, setAllMoveDetails] = useState<Move[]>([]);
  const [playerData, setPlayerData] = useState<any>({});

  const router = useRouter();

  const [turn, setTurn] = useState<"Player 1" | "Player 2">("Player 1");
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
  const [statEffects, setStatEffects] = useState<StatEffect[]>([]);

  // --- New state for swap-selection modal ---
  const [swapSelectorOpen, setSwapSelectorOpen] = useState(false);
  const [pendingSwap, setPendingSwap] = useState<{ benchIndex: number; swapPlayer: string } | null>(null);
  const [selectedActiveIndexForSwap, setSelectedActiveIndexForSwap] = useState<number | null>(null);
  const [pendingToastMessage, setPendingToastMessage] = useState<string | null>(null);
  const { socket, myRoomId, playerMap } = useSocketContext();

  const [matchUnavailable, setMatchUnavailable] = useState(false);
  const [hasConfirmedThisRound, setHasConfirmedThisRound] = useState(false);
  const [battleConnected, setBattleConnected] = useState(false);
  const initialDecks = useRef<Pick<GameState, "player1Deck" | "player2Deck"> | null>(null);

  // Helper for unique keys
  const getUniqueKey = (player: string, id: string | number) => `${player}-${id}`;

  useEffect(() => {
    const music = new Audio();
    music.preload = "none";
    music.src = "/sounds/background/background_music.mp3";
    music.loop = true;
    music.volume = 0.5;
    music.onplaying = () => setIsMusicPlaying(true);
    music.onpause = () => setIsMusicPlaying(false);
    audioRef.current = music;

    return () => {
      music.onplaying = null;
      music.onpause = null;
      music.pause();
      audioRef.current = null;
    };
  }, []);
  

  // --- Toast helper that also broadcasts to other client(s) ---
// near your top-level helpers
const showToast = (message: string) => {
  // local only (still useful)
  toast(message, {
    icon: '⚡',
    style: { background: '#111827', color: '#fff' },
  });

  // also notify other clients
  if (socket && myRoomId) {
    socket.emit('gameNotification', {
      roomId: myRoomId,
      type: 'toast',
      message,
      originId: socket.id,
    });
  }
};

useEffect(() => {
  if (!socket) return;

  const handleGameNotification = (payload: { type: string; message?: string; originId?: string; [k:string]: any }) => {
    if (!payload) return;
    // ignore notifications that originated from *this* socket
    if (payload.originId === socket.id) return;

    if (payload.type === 'toast' && payload.message) {
      toast(payload.message, {
        icon: '⚡',
        style: { background: '#111827', color: '#fff' },
      });
    }

    // handle other types in the future (e.g. sound, highlight)
  };

  socket.on('gameNotification', handleGameNotification);
  return () => {
    socket.off('gameNotification', handleGameNotification);
  };
}, [socket]);


  // Close deck modal and open swap selector when pendingSwap is set.
  useEffect(() => {
    if (!pendingSwap) return;

    setDeckOpen(false);

    const t = setTimeout(() => setSwapSelectorOpen(true), 0);
    return () => clearTimeout(t);
  }, [pendingSwap]);

  // Effect to safely show toast messages (prevents toast being called during render)
  useEffect(() => {
    if (!pendingToastMessage) return;
    toast(pendingToastMessage, {
      icon: '⚡',
      style: {
        background: '#111827',
        color: '#fff',
      },
    });
    setPendingToastMessage(null);
  }, [pendingToastMessage]);

  // Handle stat effects at the end of each round (legacy offline fallback only)
  useEffect(() => {
    if (socket && myRoomId) return;
    if (selectedMoves.length > 0 || turn === "Player 2") return;

    const runEffects = async () => {
      const updatedEffects = [...statEffects];
      let updatedPlayer1Deck = [...player1Deck];
      let updatedPlayer2Deck = [...player2Deck];
      let effectsChanged = false;

      for (let i = updatedEffects.length - 1; i >= 0; i--) {
        const effect = updatedEffects[i];

        if (effect.duration > 0) {
          for (const target of effect.targets) {
            const targetDeck =
              target.player === "Player 1" ? updatedPlayer1Deck : updatedPlayer2Deck;
            const targetIndex = targetDeck.findIndex(c => c.deckid === target.deckid);

            if (targetIndex !== -1) {
              for (const statEffect of effect.affectedStats) {
                const currentValue =
                  targetDeck[targetIndex].currentStats[statEffect.stat] || 0;
                targetDeck[targetIndex].currentStats[statEffect.stat] =
                  currentValue + (statEffect.amount ?? (statEffect.stage ?? statEffect.stages ?? 0) * 15);

                // show toast so both sides see stat changes
                showToast(`${targetDeck[targetIndex].character.name} stat is affected by ${statEffect.stat}`);

                // wait 1 second before applying the next stat
                await new Promise(res => setTimeout(res, 1000));
              }
            }
          }
          effectsChanged = true;
        } else {
          updatedEffects.splice(i, 1);
          effectsChanged = true;
        }
        if (updatedEffects[i]) {
          updatedEffects[i] = { ...effect, duration: effect.duration - 1 };
        }
      }

      if (effectsChanged) {
        setPlayer1Deck(updatedPlayer1Deck);
        setPlayer2Deck(updatedPlayer2Deck);
        setStatEffects(updatedEffects);
      }
    };

    runEffects();
  }, [round]);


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
    const storedTeams = localStorage.getItem("battleTeams");
    if (!storedTeams) return;

    const teams = JSON.parse(storedTeams);

    const allCharNames = teams.flatMap((team: any) =>
      team.characters.map((char: any) => char.name)
    );

    if (allCharNames.length === 0) return;

    // First, fetch character details
    fetch(`/api/characterByName?names=${encodeURIComponent(allCharNames.join(","))}`)
      .then((res) => res.json())
      .then((characterData) => {
        if (cancelled) return;
        const mapDeck = (team: any) =>
          team.characters.map((char: any) => {
            const fullChar = characterData.find((c: any) => c.name === char.name);
            return {
              deckid: uuidv4(),
              player: team.player,
              character: { ...fullChar, selectedMoves: char.moves },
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
          setPlayer1Deck(decks.player1Deck);
          setPlayer2Deck(decks.player2Deck);
        }

        // 🔹 Gather all unique move names from BOTH teams
        const allMoveNames = [
          ...new Set(
            teams.flatMap((team: any) =>
              team.characters.flatMap((char: any) => char.moves.map((m: any) => m.name))
            )
          )];

        // 🔹 Fetch move details once
        fetch(`/api/moveByName?names=${encodeURIComponent(allMoveNames.join(","))}`)
          .then((res) => res.json())
          .then((moveData) => {
            if (cancelled) return;
            setAllMoveDetails(moveData);
            setTeamsLoaded(true);
          });
      });
    return () => { cancelled = true; };
  }, [myRoomId]);


  const player1Active = player1Deck.slice(0, 2);
  const player1Benched = player1Deck.slice(2);
  const player2Active = player2Deck.slice(0, 2);
  const player2Benched = player2Deck.slice(2);

  const assignedRole = playerMap[socket?.id ?? ""];
  const [lastRole, setLastRole] = useState<GameState["turn"]>();
  useEffect(() => { if (assignedRole) setLastRole(assignedRole); }, [assignedRole]);
  const mapPlayer = assignedRole ?? lastRole;
  const onlineReady = !myRoomId || (!matchUnavailable && battleConnected && teamsLoaded && !!mapPlayer);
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

  // helper
  const buildFaintMapFromDeck = (deck: Deck[]) => {
    const map: { [key: string]: boolean } = {};
    deck.forEach(c => {
      map[c.deckid] = !!(c.currentStats?.hp <= 0); // true if hp <= 0, else false
    });
    return map;
  };

  const shallowEqual = (a: { [k: string]: any } = {}, b: { [k: string]: any } = {}) => {
    const aKeys = Object.keys(a);
    const bKeys = Object.keys(b);
    if (aKeys.length !== bKeys.length) return false;
    return aKeys.every(k => a[k] === b[k]);
  };

  // init/update when player decks change
  useEffect(() => {
    if (myRoomId || !player1Deck || player1Deck.length === 0) return;
    setFaintedPlayer1(prev => {
      const next = buildFaintMapFromDeck(player1Deck);
      return shallowEqual(prev, next) ? prev : next;
    });
  }, [player1Deck]);

  useEffect(() => {
    if (myRoomId || !player2Deck || player2Deck.length === 0) return;
    setFaintedPlayer2(prev => {
      const next = buildFaintMapFromDeck(player2Deck);
      return shallowEqual(prev, next) ? prev : next;
    });
  }, [player2Deck]);

  useEffect(() => {
    const keys = Object.keys(faintedPlayer1);
    if (keys.length === 0) return;
    let count = 0;
    for (const deckid of keys) {
      if (!Boolean(faintedPlayer1[deckid])) count++;
    }
    setActivePlayer1Count(count);
  }, [faintedPlayer1]);

  useEffect(() => {
    const keys = Object.keys(faintedPlayer2);
    if (keys.length === 0) return;
    let count = 0;
    for (const deckid of keys) {
      if (!Boolean(faintedPlayer2[deckid])) count++;
    }
    setActivePlayer2Count(count);
  }, [faintedPlayer2]);


  // Build battlefieldCards with activeIndex so we can store/resolve slots
  const battlefieldCards = [
    ...player1Active.map((c, i) => ({ ...c, player: "Player 1" as const, activeIndex: i })),
    ...player2Active.map((c, i) => ({ ...c, player: "Player 2" as const, activeIndex: i })),
  ];

  const handleMoveSelect = async (
    deckid: string,
    player: "Player 1" | "Player 2",
    character: Character,
    hp: number,
    move: Move | null
  ) => {
    if (!onlineReady || hasConfirmedThisRound || processingMoves) return;
    if (hp <= 0) return;
    // remove any prior selection for this card (by deckid)
    setSelectedMoves((prev) => prev.filter((m) => !(m.player === player && m.deckid === deckid)));

    // If this was a deselect (move === null)
    if (!move) {
      return;
    }

    const moveDetails = allMoveDetails.find((m) => m.name === move.name);
    if (!moveDetails) return;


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
        setTargetModal({ type: "double", deckid, moveMaker: character, move: moveDetails, player });
        return;
      }
      if (targetType === "select") {
        setTargetModal({ type: "select", deckid, moveMaker: character, move: moveDetails, player });
        return;
      }
    }
  };

  const checkFaint = (target: TargetDetails) => {
    const isPlayer1 = target.player === "Player 1";
    const targetDeck = isPlayer1 ? player1Deck : player2Deck;
    const setFainted = isPlayer1 ? setFaintedPlayer1 : setFaintedPlayer2;
    const setFaintedCount = isPlayer1 ? setActivePlayer1Count : setActivePlayer2Count;

    const targetIndex = targetDeck.findIndex(c => c.deckid === target.deckid);
    if (targetIndex === -1) return; // not found

    const deckid = targetDeck[targetIndex].deckid;
    const hp = targetDeck[targetIndex].currentStats.hp;

    if (hp <= 0) {
      // Update fainted map immutably
      console.log("fainted")
      setFainted(prev => ({
        ...prev,
        [deckid]: true
      }));
      showToast(`${targetDeck[targetIndex].character.name} fainted!`);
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

  const currentPlayerActive = turn === "Player 1" ? player1Active : player2Active;
  const currentPlayerSelections = selectedMoves.filter((m) => m.player === turn);

  const didHit = (accuracy: number) => Math.random() * 100 < accuracy;

  const playMoveSound = (soundPath: string): Promise<void> => {
    return new Promise((resolve) => {
      const audio = new Audio(`/sounds/moves/${soundPath}`);
      audio.onended = () => resolve();
      audio.play().catch(() => resolve());
    });
  };

  const getNextMove = (moves: SelectedMove[], decks: { player1: any[], player2: any[] }) => {
    if (moves.length === 0) return null;

    let fastestMove = moves[0];
    let fastestSpeed = -1;

    for (const move of moves) {
      const deck = move.player === "Player 1" ? decks.player1 : decks.player2;
      const card = deck.find(c => c.deckid === move.deckid);
      const currentSpeed = card?.currentStats?.speed || 0;

      if (currentSpeed > fastestSpeed) {
        fastestSpeed = currentSpeed;
        fastestMove = move;
      }
    }
    return fastestMove;
  };

  const getPartyMember = (
    move: SelectedMove,
    decks: { player1: any[], player2: any[] }
  ): PartyMember | null => {
    try {
      const deck = move.player === "Player 1" ? decks.player1 : decks.player2;

      // choose the other active card by deckid difference
      const partyMember = deck.find(c => c.deckid !== move.deckid);

      if (!partyMember) {
        console.warn("No party member found in deck");
        return null;
      }

      return {
        character: partyMember.character,
        player: move.player
      };
    } catch (error) {
      console.error("Error finding party member:", error);
      return null;
    }
  };

  // Swap method: opens a modal that asks which active card to swap with.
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

    const swapAction: SelectedMove = {
      deckid: leavingCard.deckid,
      player: targetPlayer,
      moveMaker: leavingCard.character,
      targets: [],
      move: {
        id: "swap",
        name: `Switch → ${enteringCard.character.name}`,
        element: "normal",
        category: "STATUS",
        moveType: "special",
        power: 0,
        accuracy: 0,
        priority: 6,
        target: "SELF",
        contact: false,
        effects: [],
        healAmount: 0,
        duration: 0,
        relatedCharacters: [],
        createdAt: "",
        updatedAt: "",
      },
      actionType: "swap",
      swapTarget: {
        activeIndex: aIdx,
        benchIndex: bIdx,
        benchDeckid: enteringCard.deckid,
        benchCharacterName: enteringCard.character.name,
      },
    };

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

  const processDamageMoves = async (damageMove: SelectedMove, updatedPlayer1Deck: Deck[], updatedPlayer2Deck: Deck[]) => {
    const damage = damageMove.move.power || 0;

    for (const target of damageMove.targets) {
      const targetDeck = target.player === "Player 1" ? updatedPlayer1Deck : updatedPlayer2Deck;

      // Prefer resolving by stored slot index (targetIndex = active slot (0..)).
      const activeCount = Math.min(2, targetDeck.length);
      let deckIndex: number = -1;

      if (typeof target.targetIndex === "number" && target.targetIndex >= 0 && target.targetIndex < activeCount) {
        // resolve to whoever currently occupies that active slot
        deckIndex = target.targetIndex;
      } else {
        // fallback: try find by deckid (targeting the card specifically)
        deckIndex = targetDeck.findIndex(c => c.deckid === target.deckid);
      }

      // ultimate fallback: find by character id
      if (deckIndex === -1) {
        deckIndex = targetDeck.findIndex(c => c.character.id === target.character.id);
      }

      if (deckIndex !== -1 && targetDeck[deckIndex]) {
        const currentHP = targetDeck[deckIndex].currentStats.hp;
        const newHP = Math.max(0, currentHP - damage);

        targetDeck[deckIndex] = {
          ...targetDeck[deckIndex],
          currentStats: {
            ...targetDeck[deckIndex].currentStats,
            hp: newHP
          },
        };
      }
    }
  };

  const processSupportMoves = (
    supportMove: SelectedMove,
    affectedStats: { stat: string; stage?: number; stages?: number; amount?: number }[] // Explicit parameter
  ) => {
    if (!affectedStats || !Array.isArray(affectedStats)) return;

    const newEffect: StatEffect = {
      id: uuidv4(),
      moveDetails: supportMove.move,
      affectedStats: affectedStats,
      duration: supportMove.move.duration,
      targets: supportMove.targets
    };

    setStatEffects(prev => [...prev, newEffect]);
  };

  const processHealMoves = (healMove: SelectedMove, updatedPlayer1Deck: Deck[], updatedPlayer2Deck: Deck[]) => {
    const healing = healMove.move.healamount || 0;

    for (const target of healMove.targets) {
      const targetDeck = target.player === "Player 1" ? updatedPlayer1Deck : updatedPlayer2Deck;

      const activeCount = Math.min(2, targetDeck.length);
      let deckIndex: number = -1;
      if (typeof target.targetIndex === "number" && target.targetIndex >= 0 && target.targetIndex < activeCount) {
        deckIndex = target.targetIndex;
      } else {
        deckIndex = targetDeck.findIndex(c => c.deckid === target.deckid);
      }

      if (deckIndex === -1) {
        deckIndex = targetDeck.findIndex(c => c.character.id === target.character.id);
      }

      if (deckIndex !== -1 && targetDeck[deckIndex]) {
        const currentHP = targetDeck[deckIndex].currentStats.hp;
        const maxHP = targetDeck[deckIndex].maxHP || 100;
        const newHP = Math.min(maxHP, currentHP + healing);

        targetDeck[deckIndex] = {
          ...targetDeck[deckIndex],
          currentStats: {
            ...targetDeck[deckIndex].currentStats,
            hp: newHP
          },
        };
      }
    }
  };

  const processTargetMoves = async (targetMove: SelectedMove, updatedPlayer1Deck: Deck[], updatedPlayer2Deck: Deck[]) => {
    const roles = targetMove.move.roles || [];
    for (const role of roles) {
      if (role === "damage") {
        await processDamageMoves(targetMove, updatedPlayer1Deck, updatedPlayer2Deck);
      } else if (role === "support") {
        processSupportMoves(targetMove, targetMove.move.affectedStats || []);
      } else if (role === "selfheal") {
        const newTargetMove = { ...targetMove };
        newTargetMove.targets = [{ deckid: targetMove.deckid, character: targetMove.moveMaker, player: targetMove.player, targetIndex: 0 }];
        processHealMoves(newTargetMove, updatedPlayer1Deck, updatedPlayer2Deck);
      } else if (role === "healpartymember") {
        const currentDecks = {
          player1: updatedPlayer1Deck,
          player2: updatedPlayer2Deck
        };

        const partyMember = getPartyMember(targetMove, currentDecks);

        if (!partyMember) {
          console.warn("No party member found to heal");
          continue;
        }

        const healingMove = {
          ...targetMove,
          targets: [{
            deckid: (currentDecks as any)[partyMember.player === "Player 1" ? "player1" : "player2"].find((c: any) => c.character.id === partyMember.character.id)?.deckid ?? "",
            character: partyMember.character,
            player: partyMember.player,
            targetIndex: 1 // best-effort; party member slot resolution will occur in processHealMoves
          }]
        };

        processHealMoves(healingMove, updatedPlayer1Deck, updatedPlayer2Deck);

        // notify both sides
        showToast(`${targetMove.moveMaker.name} healed ${partyMember.character.name}!`);
      } else if (role === "selfsupport") {
        const selfSupportMove = {
          ...targetMove,
          targets: [{
            deckid: targetMove.deckid,
            character: targetMove.moveMaker,
            player: targetMove.player,
            targetIndex: 0
          }]
        };
        processSupportMoves(selfSupportMove, selfSupportMove.move.affectedStats2 || []);
      } else if (role === "supportpartymember") {
        const currentDecks = {
          player1: player1Active,
          player2: player2Active
        };

        const partyMember = getPartyMember(targetMove, currentDecks);

        if (!partyMember) {
          console.warn("No party member found to heal");
          continue;
        }

        const partySupportMove = {
          ...targetMove,
          targets: [{
            deckid: (partyMember.player === "Player 1" ? player1Active : player2Active).find((c: any) => c.character.id === partyMember.character.id)?.deckid ?? "",
            character: partyMember.character,
            player: partyMember.player,
            targetIndex: 1
          }]
        };

        processSupportMoves(partySupportMove, targetMove.move.affectedStats2 || []);
      }
    }
  };

  const processMoves = async (initialMoves: SelectedMove[]) => {
    setProcessingMoves(true);
    let remainingMoves = [...initialMoves];
    let updatedPlayer1Deck = [...player1Deck];
    let updatedPlayer2Deck = [...player2Deck];

    await new Promise((res) => setTimeout(res, 1000));
    console.log(processingMoves)

    while (remainingMoves.length > 0) {
      const currentDecks = {
        player1: updatedPlayer1Deck,
        player2: updatedPlayer2Deck
      };

      const nextMove = getNextMove(remainingMoves, currentDecks);
      if (!nextMove) break;

      remainingMoves = remainingMoves.filter(m =>
        !(m.player === nextMove.player &&
          m.deckid === nextMove.deckid &&
          m.move.name === nextMove.move.name)
      );

      const { deckid, move, moveMaker, targets, player: moveMakerPlayer } = nextMove;
      // check the authoritative local decks updated in this function
      const makerLocalDeck = moveMakerPlayer === "Player 1" ? updatedPlayer1Deck : updatedPlayer2Deck;
      const makerIndex = makerLocalDeck.findIndex(c => c.deckid === deckid);

      // if not found or HP <= 0, skip this action
      if (makerIndex === -1 || (makerLocalDeck[makerIndex].currentStats?.hp ?? 0) <= 0) {
        continue;
      }

      // Resolve targets by slot (targetIndex). If a different character is now at that slot, they are hit.
      const resolvedTargets: TargetDetails[] = targets.map((target) => {
        const isP1 = target.player === "Player 1";
        const activeArr = isP1 ? updatedPlayer1Deck.slice(0, 2) : updatedPlayer2Deck.slice(0, 2);
        let resolvedSlot = -1;

        if (typeof target.targetIndex === "number" && target.targetIndex >= 0 && target.targetIndex < activeArr.length) {
          resolvedSlot = target.targetIndex;
        } else {
          // fallback: find by deckid in current activeArr
          resolvedSlot = activeArr.findIndex((c) => c.deckid === target.deckid);
        }

        // If resolvedSlot is still -1, fallback to searching whole deck
        if (resolvedSlot === -1) {
          const wholeDeck = isP1 ? updatedPlayer1Deck : updatedPlayer2Deck;
          const idx = wholeDeck.findIndex(c => c.deckid === target.deckid);
          if (idx !== -1) {
            return { deckid: wholeDeck[idx].deckid, character: wholeDeck[idx].character, player: target.player, targetIndex: idx };
          } else {
            // ultimate fallback: keep original target but keep deckid (processDamageMoves will try by deckid)
            return { ...target };
          }
        }

        const wholeDeck = isP1 ? updatedPlayer1Deck : updatedPlayer2Deck;
        const deckIndex = resolvedSlot;
        const resolvedCharacter = wholeDeck[deckIndex]?.character ?? target.character;
        const resolvedDeckid = wholeDeck[deckIndex]?.deckid ?? target.deckid;

        return { deckid: resolvedDeckid, character: resolvedCharacter, player: target.player, targetIndex: deckIndex };
      });

      setGlowingCards({
        moveMaker: nextMove.deckid,
        targets: resolvedTargets.map(t => t.deckid)
      });

      // notify both sides about the move
      showToast(`${moveMaker.name} used ${move.name}`);

      // if (move.moveSound) {
      //   await playMoveSound(move.moveSound);
      // }

      if (!didHit(move.accuracy)) {
        await new Promise((res) => setTimeout(res, 1000));
        setGlowingCards({ moveMaker: null, targets: [] });
        continue;
      }

      // Use resolvedTargets in a clone of nextMove so processing uses the slot-resolved targets
      const moveToProcess: SelectedMove = { ...nextMove, targets: resolvedTargets };

      for (const category of (move.categories ?? [])) {
        if (category === "target") {
          await processTargetMoves(moveToProcess, updatedPlayer1Deck, updatedPlayer2Deck);
          break;
        }
      }

      setPlayer1Deck([...updatedPlayer1Deck]);
      setPlayer2Deck([...updatedPlayer2Deck]);
      await new Promise((res) => setTimeout(res, 0));

      setGlowingCards({ moveMaker: null, targets: [] });
      await new Promise((res) => setTimeout(res, 1000));
    }

    setRound(prev => prev + 1);
    setProcessingMoves(false);
  };

  useEffect(() => {
    if (myRoomId || processingMoves || !teamsLoaded || !player1Deck.length || !player2Deck.length) return;
    if (activePlayer1Count > 0 && activePlayer2Count > 0) return;
    const winner = activePlayer1Count > 0 ? "Player 1" : activePlayer2Count > 0 ? "Player 2" : null;
    router.push(winner ? "/winner-page?winner=" + encodeURIComponent(winner) : "/winner-page");
  }, [myRoomId, processingMoves, teamsLoaded, player1Deck.length, player2Deck.length, activePlayer1Count, activePlayer2Count, router]);

  const handleConfirm = () => {
    if (myRoomId) {
      if (!onlineReady || !socket?.connected || hasConfirmedThisRound || processingMoves) return;
      setHasConfirmedThisRound(true);
      socket.emit("playerConfirmMoves", {
        roomId: myRoomId,
        moves: selectedMoves,
        round,
      });
    } else {
      processMoves(selectedMoves);
      setTurn("Player 1");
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
    let playing = false;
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
      setTurn(state.turn);
    };

    let names: Record<string, string> = {};
    const handleGetPlayerData = (data: { player: string; name: string }[]) => {
      names = Object.fromEntries(data.map(p => [p.player, p.name]));
      setPlayerData(names);
      if (data.length < 2) setMatchUnavailable(true);
    };
    
  
    const playBattleSfx = (entry: BattleLogEntry) => {
      try {
        // Native moveSound disabled for now so GBA battle SFX play cleanly without collision
        if (entry.sound) {
          const sfxAudio = new Audio(`/sounds/battle/${entry.sound}.wav`);
          sfxAudio.volume = 0.75;
          sfxAudio.play().catch(() => {});
        }
      } catch {
        // Ignore audio errors if blocked by browser autoplay policy
      }
    };

    const applyLiveHpUpdates = (hpUpdates?: { deckid: string; currentHP: number }[]) => {
      if (!hpUpdates || hpUpdates.length === 0) return;
      const patchDeck = (deck: Deck[]) =>
        deck.map((card) => {
          const update = hpUpdates.find((u) => u.deckid === card.deckid);
          if (!update) return card;
          return {
            ...card,
            currentHP: update.currentHP,
            currentStats: { ...card.currentStats, hp: update.currentHP },
          };
        });
      setPlayer1Deck((prev) => patchDeck(prev));
      setPlayer2Deck((prev) => patchDeck(prev));
    };

    const receive = (packet: {
      roomId: string;
      state: GameState;
      playback?: { before: GameState; startsAt: number; endsAt: number; log: BattleLogEntry[] };
      confirmed: Record<"Player 1" | "Player 2", boolean>;
      serverTime: number;
    }) => {
      if (packet.roomId !== myRoomId || packet.state.round < receivedRound) return;
      const { state, playback } = packet;
      setBattleConnected(true);
      setHasConfirmedThisRound(packet.confirmed[mapPlayer]);
      if (receivedRound === state.round && playing && playback) return;
      clearTimeout(timer);
      if (state.round !== receivedRound) {
        setSelectedMoves([]);
        setTargetModal(null);
        setPendingSwap(null);
        setSwapSelectorOpen(false);
      }
      receivedRound = state.round;
      const finish = () => {
        playing = false;
        applyState(state);
        if (state.phase === "GAME_OVER") {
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
      playing = true;
      setProcessingMoves(true);
      applyState(playback.before);
      let index = 0;
      let due = playback.startsAt;
      const tick = () => {
        const time = now();
        if (time >= playback.endsAt) { finish(); return; }
        while (index < playback.log.length && due <= time) {
          const entry = playback.log[index++];
          due += entry.delay ?? 1100;
          if (entry.deckUpdates) {
            setPlayer1Deck(entry.deckUpdates.player1Deck);
            setPlayer2Deck(entry.deckUpdates.player2Deck);
          }
          applyLiveHpUpdates(entry.hpUpdates);
          if (due > time) {
            setGlowingCards({ moveMaker: entry.actorDeckid ?? null, targets: entry.targetDeckids ?? [] });
            playBattleSfx(entry);
            toast(entry.message, { id: "battle-event", duration: due - time, style: { background: "#111827", color: "#fff" } });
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
      toast.dismiss("battle-event");
      socket.off("battleUnavailable", unavailable);
      socket.off("playerLeft", playerLeft);
      socket.off("connect", sync);
      socket.off("disconnect", disconnected);
      socket.off("getPlayerData", handleGetPlayerData);
      socket.off("battleState", receive);
      document.removeEventListener("visibilitychange", visible);
    };
  }, [socket, myRoomId, mapPlayer, router]);


  return (
    <div className="arena-stage combat">
      <header className="w-full max-w-6xl mx-auto mb-6 flex items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-3">
            <div className="arena-sign" aria-hidden="true"><Swords size={27}/></div>
            <div>
              <h1 className="text-2xl text-white font-extrabold">Battle arena</h1>
              <p className="text-sm text-white/70">Select your moves and lock in your turn.</p>
            </div>
          </div>
        </div>

        <div className="battle-controls flex items-center gap-3">
          <div className="px-3 py-2 bg-gradient-to-r from-black/50 to-white/2 rounded-lg border border-white/5">
            <div className="text-sm text-white font-semibold">{processingMoves ? "Resolving..." : "Simultaneous"}</div>
            <div className="text-xs text-white/50">Round {round}</div>
          </div>

          <button type="button" className="deck-trigger" aria-label="Open your deck" aria-haspopup="dialog" aria-expanded={deckOpen} disabled={!mapPlayer} onClick={() => setDeckOpen(true)}><Menu size={19}/><span>Deck</span></button>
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
      {matchUnavailable && <div role="alert" className="text-center p-3">The match connection has ended. <a className="underline" href="/">Return to arena</a></div>}
      <main className="battle-board mx-auto">
          <div className="arena-panel w-full p-6 rounded-2xl border border-white/5 shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <div className="truncate text-white font-bold text-lg">{playerData?.[bottomPlayer] || "You"} <span className="text-red-300">vs</span> {playerData?.[topPlayer] || "Opponent"}</div>
              <div className="flex items-center gap-3">
                <div className="text-xs text-white/60">Active Fighters</div>
                <div className="text-sm text-white/80 px-3 py-1 rounded bg-black/30">{player1Active.length + player2Active.length}</div>
              </div>
            </div>

            <div className="duel-field">
              <div className="battle-formation">
                {/* Opponent active (Player2) */}
                <div className="battle-rank">
                  {topCards.length === 0 ? (
                    <div className="text-white/60">No fighters</div>
                  ) : topCards.map((card, idx) => (
                    <div key={getUniqueKey(topPlayer, card.deckid)} className={`transform transition duration-300 ${glowingCards.moveMaker === card.deckid ? "scale-105" : ""}`}>
                      <div className="battle-slot">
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
                <div className="battle-rank">
                  {bottomCards.length === 0 ? (
                    <div className="text-white/60">No fighters</div>
                  ) : bottomCards.map((card, idx) => (
                    <div key={getUniqueKey(bottomPlayer, card.deckid)} className={`transform transition duration-300 ${glowingCards.moveMaker === card.deckid ? "scale-105" : ""}`}>
                      <div className="battle-slot">
                        <BattleCard
                          character={card.character}
                          currentHP={card.currentStats.hp}
                          maxHP={card.maxHP}
                          currentStats={card.currentStats}
                          statStages={(card as any).statStages}
                          moveCooldowns={(card as any).moveCooldowns}
                          selectedMoves={card.character.selectedMoves}
                          onMoveSelect={(move) => handleMoveSelect(card.deckid, bottomPlayer, card.character, card.currentStats.hp, move)}
                          selectedMove={selectedMoves.find((m) => m.player === bottomPlayer && m.deckid === card.deckid && m.actionType !== "swap")?.move}
                          pendingSwitch={(() => {
                            const sw = selectedMoves.find((m) => m.player === bottomPlayer && m.deckid === card.deckid && m.actionType === "swap");
                            return sw?.swapTarget ? { benchCharacterName: sw.swapTarget.benchCharacterName } : null;
                          })()}
                          onUndoSwitch={() => setSelectedMoves((prev) => prev.filter((m) => !(m.player === bottomPlayer && m.deckid === card.deckid && m.actionType === "swap")))}
                          disabled={!onlineReady || hasConfirmedThisRound || processingMoves}
                          isGlowing={glowingCards.moveMaker === card.deckid}
                          isTargetGlowing={glowingCards.targets.includes(card.deckid)}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {!processingMoves && (
              <div className="mt-5 flex items-center justify-center">
                {hasConfirmedThisRound ? (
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
        battlefieldCards={battlefieldCards}
        targetModal={targetModal}
        setTargetModal={setTargetModal}
        toggleTempTarget={toggleTempTarget}
        tempTargets={tempTargets}
        handleTargetConfirm={handleTargetConfirm}
        getUniqueKey={getUniqueKey}
      />
      <Toaster position="top-center" />
    </div>
  );
}

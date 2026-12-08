
"use client";
import { TargetDetails, SelectedMove, StatEffect, Deck, GameState, BattleLogEntry } from "../types";
import { useState, useEffect, useRef, useMemo } from "react";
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
  const [player1DeckOpen, setPlayer1DeckOpen] = useState(false);
  const [player2DeckOpen, setPlayer2DeckOpen] = useState(false);
  const [faintedPlayer1, setFaintedPlayer1] = useState<{ [key: string]: boolean }>({});
  const [faintedPlayer2, setFaintedPlayer2] = useState<{ [key: string]: boolean }>({});
  const [activePlayer1Count, setActivePlayer1Count] = useState(4);
  const [activePlayer2Count, setActivePlayer2Count] = useState(4);
  const [teamsLoaded, setTeamsLoaded] = useState(false);
  const [processingMoves, setProcessingMoves] = useState(false);
  const [opponentTeamsLoaded, setOpponentTeamsLoaded] = useState(false);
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

  const [canConfirm, setCanConfirm] = useState(true);
  const [hasConfirmedThisRound, setHasConfirmedThisRound] = useState(false);
  const [confirmedPlayers, setConfirmedPlayers] = useState<{ "Player 1": boolean; "Player 2": boolean }>({ "Player 1": false, "Player 2": false });
  const [slotDurationEffects, setSlotDurationEffects] = useState<Record<string, any[]>>({});

  // Helper for unique keys
  const getUniqueKey = (player: string, id: string | number) => `${player}-${id}`;

  useEffect(() => {
    audioRef.current = new Audio('/sounds/background/background_music.mp3');
    audioRef.current.loop = true;
    audioRef.current.volume = 0.5;

    const tryAutoplay = async () => {
      try {
        await audioRef.current?.play();
        setIsMusicPlaying(true);
      } catch (err) {
        setIsMusicPlaying(false);
      }
    };
    tryAutoplay();
    console.log(myRoomId)

    return () => {
      audioRef.current?.pause();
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

    const isPlayer1 = pendingSwap.swapPlayer.toLowerCase().includes("player 1");
    if (isPlayer1) setPlayer1DeckOpen(false);
    else setPlayer2DeckOpen(false);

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
    if (!audioRef.current) return;

    if (isMusicPlaying) {
      audioRef.current.pause();
    } else {
      audioRef.current.play()
        .then(() => setIsMusicPlaying(true))
        .catch(err => console.error("Error playing music:", err));
    }
    setIsMusicPlaying(!isMusicPlaying);
  };

  useEffect(() => {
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

        setPlayer1Deck(mapDeck(teams.find((t: any) => t.player === "Player 1")));
        setPlayer2Deck(mapDeck(teams.find((t: any) => t.player === "Player 2")));
        setTeamsLoaded(true);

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
            setAllMoveDetails(moveData);
          });
      });
  }, []);


  const player1Active = player1Deck.slice(0, 2);
  const player1Benched = player1Deck.slice(2);
  const player2Active = player2Deck.slice(0, 2);
  const player2Benched = player2Deck.slice(2);

  const mapPlayer = playerMap[socket?.id as string];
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
    if (!player1Deck || player1Deck.length === 0) return;
    setFaintedPlayer1(prev => {
      const next = buildFaintMapFromDeck(player1Deck);
      return shallowEqual(prev, next) ? prev : next;
    });
  }, [player1Deck]);

  useEffect(() => {
    if (!player2Deck || player2Deck.length === 0) return;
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
    if (hasConfirmedThisRound || processingMoves) return;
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
    setPendingSwap({ benchIndex, swapPlayer });
    setSelectedActiveIndexForSwap(null);
  };

  const confirmSwap = () => {
    if (!pendingSwap || selectedActiveIndexForSwap === null) return;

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
    setCanConfirm(turn === mapPlayer);
  }, [turn]);

  useEffect(() => {
    if (!teamsLoaded || !opponentTeamsLoaded || processingMoves) return;
    if (player1Deck.length === 0 || player2Deck.length === 0) return;
    if (Object.keys(faintedPlayer1).length === 0 || Object.keys(faintedPlayer2).length === 0) return;

    if (activePlayer1Count === 0 && activePlayer2Count === 0) { router.push("/winner-page"); }
    else if (activePlayer1Count === 0) { router.push(`/winner-page?winner=${playerData["Player 2"] || "Player 2"}`); }
    else if (activePlayer2Count === 0) { router.push(`/winner-page?winner=${playerData["Player 1"] || "Player 1"}`); }
  }, [activePlayer1Count, activePlayer2Count, teamsLoaded, opponentTeamsLoaded, processingMoves, player1Deck.length, player2Deck.length, faintedPlayer1, faintedPlayer2]);


  const handleConfirm = () => {
    if (socket && myRoomId) {
      if (hasConfirmedThisRound || processingMoves) return;
      setHasConfirmedThisRound(true);
      socket.emit("playerConfirmMoves", {
        roomId: myRoomId,
        player: bottomPlayer,
        moves: selectedMoves,
        snapshot: sharedState,
      });
    } else {
      processMoves(selectedMoves);
      setTurn("Player 1");
      setSelectedMoves([]);
    }
  };

  const sharedState = useMemo(() => ({
    player1Deck,
    player2Deck,
    faintedPlayer1,
    faintedPlayer2,
    activePlayer1Count,
    activePlayer2Count,
    turn,
    round,
    selectedMoves,
    glowingCards,
    teamsLoaded,
    processingMoves,
    slotDurationEffects,
  }), [
    player1Deck, player2Deck, faintedPlayer1, faintedPlayer2,
    activePlayer1Count, activePlayer2Count, turn, round, selectedMoves, glowingCards,
    teamsLoaded, processingMoves, slotDurationEffects
  ]);

  const lastEmittedRef = useRef<string | null>(null);

  useEffect(() => {
    if (!socket || !myRoomId) return;
  
    // IMPORTANT: do not include ephemeral UI-only state (selectedMoves) in the shared payload,
    // or at least filter out local-only parts here.
    const payload = {
      player1Deck,
      player2Deck,
      faintedPlayer1,
      faintedPlayer2,
      activePlayer1Count,
      activePlayer2Count,
      turn,
      round,
      selectedMoves: [],
      glowingCards,
      teamsLoaded,
      processingMoves,
      slotDurationEffects,
    };
  
    const serialized = JSON.stringify(payload);
    if (serialized === lastEmittedRef.current) return; // nothing changed
  
    const timer = setTimeout(() => {
      socket.emit("syncGameState", { roomId: myRoomId, gameState: payload, originId: socket.id });
      lastEmittedRef.current = serialized;
    }, 150); // debounce interval: 100-300ms is typical
  
    return () => clearTimeout(timer);
  }, [
    socket, myRoomId,
    player1Deck, player2Deck, faintedPlayer1, faintedPlayer2,
    activePlayer1Count, activePlayer2Count, turn, round, selectedMoves,
    glowingCards, teamsLoaded, processingMoves
  ]);

  useEffect(() => {
    socket?.emit("getPlayerData", myRoomId);
  }, []);

  const battleStartEmittedRef = useRef(false);
  useEffect(() => {
    if (!socket || !myRoomId || !teamsLoaded || battleStartEmittedRef.current) return;
    if (mapPlayer !== "Player 1") return;
    if (player1Deck.length === 0 || player2Deck.length === 0) return;
    battleStartEmittedRef.current = true;
    socket.emit("battleStart", { roomId: myRoomId, snapshot: sharedState });
  }, [socket, myRoomId, teamsLoaded, mapPlayer, player1Deck.length, player2Deck.length]);
   

  useEffect(() => {
    if (!socket) return;
  
    const handleUpdateGameState = (newState: GameState) => {
      console.log("Received new game state from server:", newState);
      // 👉 here you can setOpponentState(newState) or merge into your state
      setPlayer1Deck(newState.player1Deck)
      setPlayer2Deck(newState.player2Deck)
      setFaintedPlayer1(newState.faintedPlayer1)
      setFaintedPlayer2(newState.faintedPlayer2)
      setActivePlayer1Count(newState.activePlayer1Count)
      setActivePlayer2Count(newState.activePlayer2Count)
      setTurn(newState.turn)
      // selectedMoves stays local per player for simultaneous selection
      setGlowingCards(newState.glowingCards)
      setRound(newState.round)
      setOpponentTeamsLoaded(newState.teamsLoaded)
      setProcessingMoves(newState.processingMoves)
      if (newState.slotDurationEffects) {
        setSlotDurationEffects(newState.slotDurationEffects);
      }
    };

    const handleGetPlayerData = (data: any[]) => {
      const tempPlayerData: any = {};
    
      data.forEach((p) => {
        tempPlayerData[p.player] = p.name;
      });
    
      console.log(tempPlayerData); 
      // 👉 { Player1: "Nishant", Player2: "Ravi" }
    
      setPlayerData(tempPlayerData);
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

    const handleTurnResult = async ({ newState, log }: { newState: GameState; log: BattleLogEntry[] }) => {
      setProcessingMoves(true);
      for (const entry of log || []) {
        setGlowingCards({
          moveMaker: entry.actorDeckid ?? null,
          targets: entry.targetDeckids ?? [],
        });
        playBattleSfx(entry);
        if (entry.deckUpdates) {
          setPlayer1Deck(entry.deckUpdates.player1Deck);
          setPlayer2Deck(entry.deckUpdates.player2Deck);
        }
        applyLiveHpUpdates(entry.hpUpdates);
        toast(entry.message, {
          icon: entry.type === "ability" ? "✨" : entry.type === "faint" ? "💀" : entry.type === "crit" ? "💥" : "⚡",
          style: { background: "#111827", color: "#fff" },
        });
        await new Promise((res) => setTimeout(res, entry.delay ?? 1100));
      }
      setGlowingCards({ moveMaker: null, targets: [] });
      handleUpdateGameState(newState);
      setSelectedMoves([]);
      setHasConfirmedThisRound(false);
      setConfirmedPlayers({ "Player 1": false, "Player 2": false });
      setProcessingMoves(false);
    };

    const handlePlayerConfirmedStatus = (status: { "Player 1": boolean; "Player 2": boolean }) => {
      setConfirmedPlayers(status);
    };

    socket.on("updateGameState", handleUpdateGameState);
    socket.on("getPlayerData", handleGetPlayerData);
    socket.on("turnResult", handleTurnResult);
    socket.on("playerConfirmedStatus", handlePlayerConfirmedStatus);

    return () => {
      socket.off("updateGameState", handleUpdateGameState);
      socket.off("getPlayerData", handleGetPlayerData);
      socket.off("turnResult", handleTurnResult);
      socket.off("playerConfirmedStatus", handlePlayerConfirmedStatus);
    };
  }, [socket]);
  

  // ---------- Presentational helpers (pure, do not change state) ----------
  const getPlayerDisplayName = (role: "Player 1" | "Player 2") =>
    playerData?.[role] || role;

  const renderPlayerPanel = (
    playerLabel: "Player 1" | "Player 2",
    active: Deck[],
    benched: Deck[],
    fullDeck: Deck[],
    isOwner: boolean,
    openDeck: () => void
  ) => {
    const isCurrent = turn === playerLabel;
    const displayName = getPlayerDisplayName(playerLabel);
    const borderColor = isCurrent ? "border-yellow-400" : "border-gray-700";
    return (
      <div className={`flex flex-col items-center w-full max-w-xs`}>
        <div className={`w-full flex items-center justify-between bg-gradient-to-r ${isOwner ? "from-indigo-900 to-indigo-700" : "from-rose-900 to-rose-700"} p-3 rounded-xl shadow-2xl ring-1 ring-black/60 border ${borderColor}`}>
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 rounded-full bg-black/40 ring-1 ring-white/10 flex items-center justify-center shrink-0">
              <span className="text-sm uppercase font-bold text-white/90">{displayName.slice(0, 2)}</span>
            </div>
            <div className="min-w-0">
              <div className="text-white font-bold truncate">{displayName}</div>
              <div className="text-xs text-white/70">{isCurrent ? "Active Turn" : "Waiting"}</div>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {isOwner && (
              <button
                onClick={openDeck}
                className="px-3 py-1 bg-white/10 hover:bg-white/20 text-white rounded-md text-sm flex items-center gap-2"
              >
                <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 7h18M3 12h18M3 17h18" /></svg>
                Deck
              </button>
            )}
          </div>
        </div>

        <div className="mt-3 w-full bg-gradient-to-b from-black/40 to-white/2 p-3 rounded-xl border border-white/5 shadow-inner">
          {/* Remaining team status dots (no spoilers for opponent bench) */}
          <div className="flex items-center justify-between mb-3 px-1">
            <span className="text-xs text-white/60">Team Status</span>
            <div className="flex items-center gap-1.5">
              {fullDeck.map((c) => {
                const alive = (c.currentStats?.hp ?? 0) > 0;
                return (
                  <span
                    key={getUniqueKey(`${playerLabel}-dot`, c.deckid)}
                    title={isOwner ? c.character.name : alive ? "Active/Ready" : "Fainted"}
                    className={`w-3 h-3 rounded-full border ${alive ? "bg-emerald-400 border-emerald-200/40" : "bg-red-500/40 border-red-400/30"}`}
                  />
                );
              })}
            </div>
          </div>

          <div className="flex gap-3 justify-center">
            {active.length === 0 ? (
              <div className="text-white/60">No active characters</div>
            ) : (
              active.map((card: any) => (
                <div key={getUniqueKey(`${playerLabel}-active`, card.deckid)} className="w-36">
                  <div className={`relative rounded-lg overflow-hidden p-1 bg-black/20 border ${glowingCards.moveMaker === card.deckid ? "ring-4 ring-yellow-400/30" : "ring-1 ring-black/50"}`}>
                    <img src={card.character.image} alt={card.character.name} className="w-full h-24 object-cover rounded-md" />
                    <div className="mt-2">
                      <div className="text-xs text-white font-semibold truncate">{card.character.name}</div>
                      <div className="mt-1 flex items-center justify-between">
                        <div className="text-[11px] text-white/70">HP</div>
                        <div className="text-xs text-white font-bold">{Math.max(0, card.currentStats.hp)}</div>
                      </div>
                      <div className="w-full h-1.5 bg-white/10 rounded-full mt-1.5">
                        <div className="h-1.5 rounded-full bg-gradient-to-r from-green-400 to-emerald-500" style={{ width: `${Math.max(0, (card.currentStats.hp / (card.maxHP || 100)) * 100)}%` }} />
                      </div>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>

          {isOwner && benched.length > 0 && (
            <div className="mt-3 pt-2 border-t border-white/5">
              <div className="text-[11px] text-white/50 mb-1.5">Your Bench</div>
              <div className="flex gap-2 overflow-x-auto py-1">
                {benched.map((b: any) => (
                  <div key={getUniqueKey(`${playerLabel}-bench`, b.deckid)} className="w-16 flex-shrink-0 text-center">
                    <img src={b.character.image} alt={b.character.name} className="w-14 h-14 mx-auto rounded-md object-cover border border-white/10" />
                    <div className="text-[11px] text-white/70 mt-1 truncate">{b.character.name}</div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    );
  };
  // ---------- end helpers ----------

  return (
    <div className="min-h-screen w-full p-6 bg-gradient-to-b from-neutral-900 via-slate-900 to-black relative overflow-hidden">
      {/* subtle decorative background shapes */}
      <div className="pointer-events-none absolute inset-0 -z-10">
        <div className="absolute -left-20 -top-20 w-96 h-96 rounded-full bg-gradient-to-tr from-indigo-700/30 to-transparent blur-3xl opacity-60" />
        <div className="absolute -right-20 -bottom-20 w-96 h-96 rounded-full bg-gradient-to-br from-rose-700/25 to-transparent blur-3xl opacity-60" />
      </div>

      {/* Top header */}
      <header className="w-full max-w-6xl mx-auto mb-6 flex items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-3">
            <div className="w-14 h-14 rounded-2xl bg-gradient-to-tr from-yellow-400 to-pink-500 flex items-center justify-center shadow-xl">
              <span className="text-xl font-extrabold">⚔️</span>
            </div>
            <div>
              <h1 className="text-2xl text-white font-extrabold">Anime Clash</h1>
              <p className="text-sm text-white/70">Multiverse Arena — pick your heroes & duel!</p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div className="text-sm text-white/80 mr-2">Turn</div>
          <div className="px-3 py-2 bg-gradient-to-r from-black/50 to-white/2 rounded-lg border border-white/5">
            <div className="text-sm text-white font-semibold">{processingMoves ? "Resolving..." : "Simultaneous"}</div>
            <div className="text-xs text-white/50">Round {round}</div>
          </div>

          <button
            onClick={toggleMusic}
            className="flex items-center gap-2 bg-white/5 hover:bg-white/10 px-3 py-2 rounded-lg text-white"
            title="Toggle music"
          >
            <span className="text-lg">{isMusicPlaying ? "🔊" : "🔇"}</span>
            <span className="text-sm">{isMusicPlaying ? "Music ON" : "Music OFF"}</span>
          </button>
        </div>
      </header>

      {/* Main Arena */}
      <main className="w-full max-w-6xl mx-auto grid grid-cols-12 gap-6">
        {/* Left - Player 2 panel (top-left) */}
        <div className="col-span-3 flex flex-col items-center gap-4">
          {renderPlayerPanel(topPlayer, topCards, [], topPlayer === "Player 1" ? player1Deck : player2Deck, false, () => {})}
        </div>

        {/* Center - Battlefield */}
        <div className="col-span-6 flex flex-col items-center">
          <div className="w-full bg-gradient-to-b from-black/60 to-white/2 p-6 rounded-2xl border border-white/5 shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <div className="text-white font-bold text-lg">Battlefield</div>
              <div className="flex items-center gap-3">
                <div className="text-xs text-white/60">Active Fighters</div>
                <div className="text-sm text-white/80 px-3 py-1 rounded bg-black/30">{player1Active.length + player2Active.length}</div>
              </div>
            </div>

            <div className="w-full bg-[radial-gradient(ellipse_at_center,_var(--tw-gradient-stops))] from-black via-slate-900 to-zinc-900 p-6 rounded-xl border border-white/3 relative overflow-hidden">
              <div className="absolute inset-0 opacity-10 bg-[url('/images/arena-pattern.png')] bg-center bg-cover" />
              <div className="relative z-10 flex flex-col items-center gap-6">
                {/* Opponent active (Player2) */}
                <div className="flex gap-6 justify-center w-full">
                  {topCards.length === 0 ? (
                    <div className="text-white/60">No fighters</div>
                  ) : topCards.map((card, idx) => (
                    <div key={getUniqueKey(topPlayer, card.deckid)} className={`transform transition duration-300 ${glowingCards.moveMaker === card.deckid ? "scale-105" : ""}`}>
                      <div className="w-44">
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
                <div className="text-5xl text-white font-black tracking-tight drop-shadow-lg">VS</div>

                {/* bottom active */}
                <div className="flex gap-6 justify-center w-full">
                  {bottomCards.length === 0 ? (
                    <div className="text-white/60">No fighters</div>
                  ) : bottomCards.map((card, idx) => (
                    <div key={getUniqueKey(bottomPlayer, card.deckid)} className={`transform transition duration-300 ${glowingCards.moveMaker === card.deckid ? "scale-105" : ""}`}>
                      <div className="w-44">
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
                          disabled={hasConfirmedThisRound || processingMoves}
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
                    Waiting for opponent...
                  </div>
                ) : (
                  <button
                    onClick={handleConfirm}
                    className="px-8 py-2.5 rounded-xl bg-gradient-to-r from-indigo-500 via-purple-500 to-indigo-600 text-white font-bold text-sm tracking-wide uppercase shadow-[0_0_20px_rgba(139,92,246,0.5)] hover:scale-105 hover:shadow-[0_0_26px_rgba(139,92,246,0.75)] active:scale-95 transition"
                  >
                    Confirm Moves
                  </button>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Right - Player 1 panel */}
        <div className="col-span-3 flex flex-col items-center gap-4">
          {renderPlayerPanel(bottomPlayer, bottomCards, bottomPlayer === "Player 1" ? player1Benched : player2Benched, bottomPlayer === "Player 1" ? player1Deck : player2Deck, true, () => bottomPlayer === "Player 1" ? setPlayer1DeckOpen(true) : setPlayer2DeckOpen(true))}
        </div>
      </main>

      {/* Deck Modals (unchanged usage) */}
      <DeckModal open={player2DeckOpen && (mapPlayer == "Player 2" ? true : false)} swapMethod={swapMethod} onOpenChange={setPlayer2DeckOpen} title="Player 2" deck={player2Benched} showSwap />
      <DeckModal open={player1DeckOpen && (mapPlayer == "Player 1" ? true : false)} swapMethod={swapMethod} onOpenChange={setPlayer1DeckOpen} title="Player 1" deck={player1Benched} showSwap />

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

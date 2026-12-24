// =============================================================================
// MASTER BATTLE ENGINE — Authoritative Turn Processor
// Mirrors the Pokémon Emerald battle loop (src/battle_main.c):
//   1. Priority + Speed sorting
//   2. Pre-move gate (faint, sleep, freeze, paralysis, flinch)
//   3. Move-prevent / Immunity ability hooks
//   4. Accuracy check
//   5. Damage + Critical hit + Contact abilities + On-damage-taken abilities
//   6. Secondary effect rolls (Serene Grace / Shield Dust)
//   7. Faint check + On-faint abilities (Moxie)
//   8. End-of-turn abilities + Burn/Poison DOT ticks
// =============================================================================

import {
  ActiveDurationEffect,
  BattleField,
  BattleCard,
  BattleLogEntry,
  Deck,
  GameState,
  Move,
  MoveEffect,
  PlayerType,
  SelectedMove,
  StatName,
  TargetDetails,
} from "../types";
import { abilityBattleEffects, applyAbilityResult, hasCardAbility } from "./abilities";
import { applyEntryHazards, tickField } from "./field";
import { strikeFor } from "./strikeAnimations";
import { BLACK_FLASH, TurnEffects, STONE_REPRISAL, actionCost, VOLCANIC_ROCK, SERIOUS_PUNCH, TABLE_FLIP, CONSECUTIVE_PUNCHES, needsNeutralAttack, ARCTIC_EXECUTION, canUseException, damageException, executeException, isException } from "./moveEngine";
export { needsNeutralAttack, cloneActive, targetsFaintedFighter, hpMoveFailure, substituteFailure } from "./moveEngine";
import { matchup } from "./combatTypes";
import { calculateDamage, rollCritical } from "./damage";
import { parseStatusEffects, statusTypes } from "./statusEffects";
import { processSecondaryEffect, processAllSecondaryEffects } from "./secondaryEffects";
import { createDefaultStatStages, hitChance, recalcCurrentStats } from "./statStages";

// ---------------------------------------------------------------------------
// CONVERSION / NORMALIZATION HELPERS
// ---------------------------------------------------------------------------

/**
 * Normalizes a Deck or partial BattleCard into a full BattleCard
 * so legacy client payloads work seamlessly with the new engine.
 */
export function ensureBattleCard(card: Deck | BattleCard): BattleCard {
  const anyCard = card as any;
  const baseStats = anyCard.character?.baseStats ??
    anyCard.character?.stats ?? {
      hp: card.maxHP || 100,
      attack: 50,
      defense: 50,
      speed: 50,
    };

  const currentHP =
    typeof anyCard.currentHP === "number"
      ? anyCard.currentHP
      : (anyCard.currentStats?.hp ?? card.maxHP ?? 100);

  const statStages = { ...createDefaultStatStages(), ...anyCard.statStages };

  const battleCard: BattleCard = {
    deckid: card.deckid,
    copiedAbility: card.copiedAbility,
    crystalClone: currentHP > 0 && !!card.crystalClone,
    gearChangeCount: card.gearChangeCount ?? 0,
    substituteHP: currentHP > 0 ? card.substituteHP ?? 0 : 0,
    player: card.player,
    character: {
      ...card.character,
      baseStats,
      stats: baseStats,
    },
    maxHP: card.maxHP || baseStats.hp || 100,
    currentHP,
    currentStats: {
      ...baseStats,
      ...(anyCard.currentStats ?? {}),
      hp: currentHP,
    },
    statStages,
    status: anyCard.status ?? null,
    activeAbility: anyCard.activeAbility ?? "special",
    flashFireActive: anyCard.flashFireActive ?? false,
    hasFlinched: anyCard.hasFlinched ?? false,
    sleepTurns: anyCard.sleepTurns ?? 0,
    moveCooldowns: anyCard.moveCooldowns ? { ...anyCard.moveCooldowns } : {},
    lockedMoveIds: [...(card.lockedMoveIds ?? [])],
    activeDurationEffects: Array.isArray(anyCard.activeDurationEffects)
      ? anyCard.activeDurationEffects.map((e: any) => ({ ...e }))
      : [],
  };

  battleCard.currentStats = recalcCurrentStats(battleCard);
  return battleCard;
}

/**
 * Extracts structured MoveEffect[] from either the new `move.effects` format
 * or legacy `affectedStats` / `affectedStats2` arrays.
 */
function normalizeMoveEffects(move: Move): MoveEffect[] {
  const normalized: MoveEffect[] = [];

  if (Array.isArray(move.effects) && move.effects.length > 0 && typeof move.effects[0] === "object") {
    normalized.push(...(move.effects as MoveEffect[]));
  }

  const resolveStage = (s: { stage?: number; stages?: number; amount?: number }) => {
    if (typeof s.stage === "number") return s.stage;
    if (typeof s.stages === "number") return s.stages;
    const amt = s.amount ?? 0;
    if (amt > 0) return amt >= 30 ? 2 : 1;
    if (amt < 0) return amt <= -30 ? -2 : -1;
    return 0;
  };

  const roles = Array.isArray(move.roles) ? move.roles : [];

  if (Array.isArray(move.affectedStats) && move.affectedStats.length > 0) {
    const shouldApplySupport = roles.length === 0 || roles.includes("support");
    if (shouldApplySupport) {
      const statChanges = move.affectedStats
        .filter((s) => s.stat !== "hp")
        .map((s) => ({ stat: s.stat as StatName, stages: resolveStage(s) }))
        .filter((s) => s.stages !== 0);
      if (statChanges.length > 0) {
        const isSelfMove =
          move.target === "SELF" ||
          move.targetTypes?.includes("self");
        normalized.push({
          type: "STAT_CHANGE",
          chance: 100,
          target: isSelfMove ? "SELF" : "TARGET",
          statChanges,
        });
      }
    }
  }

  // Mixed support moves reserve affectedStats2 for the partner and selfeffects for the caster.
  const supportsPartner = roles.includes("supportpartymember");
  const supportChanges = (rows: Move["affectedStats2"], target: "SELF" | "PARTY_MEMBER") => {
    if (!Array.isArray(rows)) return;
    const statChanges = rows
      .filter(s => s.stat !== "hp")
      .map(s => ({ stat: s.stat as StatName, stages: resolveStage(s) }))
      .filter(s => s.stages !== 0);
    if (statChanges.length) {
      normalized.push({ type: "STAT_CHANGE", chance: 100, target, statChanges });
    }
  };
  if (supportsPartner) supportChanges(move.affectedStats2, "PARTY_MEMBER");
  if (roles.includes("selfsupport")) {
    const rows = !supportsPartner && move.affectedStats2?.length ? move.affectedStats2 : move.selfeffects;
    supportChanges(rows, "SELF");
  }

  return normalized;
}

// ---------------------------------------------------------------------------
// TURN ORDERING (Priority first, then Speed)
// ---------------------------------------------------------------------------

function sortMovesByPriorityAndSpeed(
  moves: SelectedMove[],
  allCards: BattleCard[]
): SelectedMove[] {
  function priority(action: SelectedMove) {
    if (action.actionType === "swap") return 6;
    const actor = allCards.find(c => c.deckid === action.deckid);
    return actor?.character.movePool?.find(m => m.id === action.move?.id)?.priority ?? action.move?.priority ?? 0;
  }
  const tieBreak = new Map(moves.map(move => [move, Math.random()]));
  return [...moves].sort((a, b) => {
    const prioA = priority(a);
    const prioB = priority(b);
    if (prioB !== prioA) return prioB - prioA;

    const cardA = allCards.find((c) => c.deckid === a.deckid);
    const cardB = allCards.find((c) => c.deckid === b.deckid);
    const speedA = cardA?.currentStats.speed ?? 0;
    const speedB = cardB?.currentStats.speed ?? 0;

    if (speedB !== speedA) return speedB - speedA;
    return tieBreak.get(a)! - tieBreak.get(b)!;
  });
}

// ---------------------------------------------------------------------------
// TARGET SLOT RESOLUTION (2v2 active slot resolution)
// ---------------------------------------------------------------------------

function resolveTargetCard(
  target: TargetDetails,
  p1Deck: BattleCard[],
  p2Deck: BattleCard[]
): BattleCard | null {
  const targetDeck = target.player === "Player 1" ? p1Deck : p2Deck;
  const activeCount = Math.min(2, targetDeck.length);

  // 1. Always resolve strictly by active slot index (0 or 1) so switched-in cards take the hit
  if (
    typeof target.targetIndex === "number" &&
    target.targetIndex >= 0 &&
    target.targetIndex < activeCount
  ) {
    return targetDeck[target.targetIndex] ?? null;
  }

  // 2. Fallback by deckid only if no valid active slot index was provided
  return targetDeck.find((c) => c.deckid === target.deckid) ?? null;
}

// ---------------------------------------------------------------------------
// PRE-MOVE GATE (Cmd_attackcanceler equivalent)
// ---------------------------------------------------------------------------

function checkCanAct(
  attacker: BattleCard,
  log: BattleLogEntry[]
): boolean {
  if (attacker.currentHP <= 0) return false;

  if (attacker.hasFlinched) {
    attacker.hasFlinched = false;
    log.push({
      type: "status",
      message: `${attacker.character.name} flinched and couldn't move!`,
      actorDeckid: attacker.deckid,
    });
    return false;
  }

  if (attacker.status === "sleep") {
    const turnsLeft = attacker.sleepTurns ?? 0;
    if (turnsLeft <= 0) {
      attacker.status = null;
      log.push({
        statusUpdate: { deckid: attacker.deckid, status: null },
        type: "status",
        message: `${attacker.character.name} woke up!`,
        actorDeckid: attacker.deckid,
      });
    } else {
      attacker.sleepTurns = turnsLeft - 1;
      log.push({
        type: "status",
        message: `${attacker.character.name} is fast asleep!`,
        actorDeckid: attacker.deckid,
      });
      return false;
    }
  }

  if (attacker.status === "freeze") {
    if (Math.random() < 0.2) {
      attacker.status = null;
      log.push({
        statusUpdate: { deckid: attacker.deckid, status: null },
        type: "status",
        message: `${attacker.character.name} thawed out!`,
        actorDeckid: attacker.deckid,
      });
    } else {
      log.push({
        type: "status",
        message: `${attacker.character.name} is frozen solid!`,
        actorDeckid: attacker.deckid,
      });
      return false;
    }
  }

  if (attacker.status === "paralysis" && Math.random() < 0.25) {
    log.push({
      type: "status",
      message: `${attacker.character.name} is paralyzed! It can't move!`,
      actorDeckid: attacker.deckid,
    });
    return false;
  }

  return true;
}

// ---------------------------------------------------------------------------
// SWITCH-IN HOOK HELPER
// ---------------------------------------------------------------------------

export function triggerSwitchInForCard(
  enteringCard: BattleCard,
  p1Deck: BattleCard[],
  p2Deck: BattleCard[],
  field: BattleField,
  round: number
): BattleLogEntry[] {
  const allActive = [...p1Deck.slice(0, 2), ...p2Deck.slice(0, 2)];
  const result = abilityBattleEffects({
    hook: "ON_SWITCH_IN", round,
    card: enteringCard,
    allActiveCards: allActive,
  });
  if (result.weather) field.weather = result.weather;
  return applyAbilityResult(result, [...p1Deck, ...p2Deck]);
}

/**
 * Fires ON_SWITCH_IN abilities for all initial active cards at battle start,
 * ordered by Speed descending (matching Pokémon Emerald).
 */
export function triggerBattleStartSwitchIns(
  currentState: GameState
): { newState: GameState; log: BattleLogEntry[] } {
  const p1Deck: BattleCard[] = currentState.player1Deck.map(ensureBattleCard);
  const p2Deck: BattleCard[] = currentState.player2Deck.map(ensureBattleCard);
  for (const card of [...p1Deck, ...p2Deck]) {
    card.lockedMoveIds = [];
    card.gearChangeCount = 0;
    card.substituteHP = 0;
    card.copiedAbility = undefined;
  }
  const allActive = [...p1Deck.slice(0, 2), ...p2Deck.slice(0, 2)].sort(
    (a, b) => (b.currentStats.speed ?? 0) - (a.currentStats.speed ?? 0)
  );

  const log: BattleLogEntry[] = [];
  const field: BattleField = structuredClone(currentState.field ?? { lotusUntil: {} });
  for (const card of allActive) {
    if (card.currentHP <= 0) continue;
    log.push(...triggerSwitchInForCard(card, p1Deck, p2Deck, field, currentState.round));
  }

  const p1Faint = buildFaintMap(p1Deck);
  const p2Faint = buildFaintMap(p2Deck);

  return {
    newState: {
      ...currentState, field,
      player1Deck: p1Deck as unknown as Deck[],
      player2Deck: p2Deck as unknown as Deck[],
      faintedPlayer1: p1Faint.map,
      faintedPlayer2: p2Faint.map,
      activePlayer1Count: p1Faint.activeCount,
      activePlayer2Count: p2Faint.activeCount,
      log,
    },
    log,
  };
}

// ---------------------------------------------------------------------------
// FAINT MAP BUILDER
// ---------------------------------------------------------------------------

function buildFaintMap(deck: BattleCard[]): {
  map: { [deckid: string]: boolean };
  activeCount: number;
} {
  const map: { [deckid: string]: boolean } = {};
  let activeCount = 0;
  for (const card of deck) {
    const fainted = card.currentHP <= 0;
    map[card.deckid] = fainted;
    if (!fainted) activeCount++;
  }
  return { map, activeCount };
}

// ---------------------------------------------------------------------------
// MASTER TURN PROCESSOR
// ---------------------------------------------------------------------------

export function replacementSlots(deck: Deck[]): number[] {
  const available = deck.slice(2).filter(card => card.currentStats.hp > 0).length;
  return deck.slice(0, 2).flatMap((card, slot) => card.currentStats.hp <= 0 ? [slot] : []).slice(0, available);
}

export function validReplacements(deck: Deck[], ids: string[]): boolean {
  return Array.isArray(ids) && ids.length === replacementSlots(deck).length &&
    new Set(ids).size === ids.length &&
    ids.every(id => deck.slice(2).some(card => card.deckid === id && card.currentStats.hp > 0));
}

function battleOutcome(p1Deck: BattleCard[], p2Deck: BattleCard[]) {
  const p1Faint = buildFaintMap(p1Deck);
  const p2Faint = buildFaintMap(p2Deck);

  let winner: PlayerType | null = null;
  let phase: GameState["phase"] = "SELECTING";

  if (p1Faint.activeCount === 0 && p2Faint.activeCount === 0) {
    phase = "GAME_OVER";
  } else if (p1Faint.activeCount === 0) {
    winner = "Player 2";
    phase = "GAME_OVER";
  } else if (p2Faint.activeCount === 0) {
    winner = "Player 1";
    phase = "GAME_OVER";
  }

  if (phase !== "GAME_OVER" && (replacementSlots(p1Deck as unknown as Deck[]).length || replacementSlots(p2Deck as unknown as Deck[]).length)) {
    phase = "REPLACING";
  }

  return {
    faintedPlayer1: p1Faint.map, faintedPlayer2: p2Faint.map,
    activePlayer1Count: p1Faint.activeCount, activePlayer2Count: p2Faint.activeCount,
    phase, winner,
  };
}

// Track transitions so a faint only grants a bonus once, even across several attacks.
function trackAllyFaints(first: BattleCard[], second: BattleCard[], log: BattleLogEntry[]) {
  const fallen = new Set([...first, ...second].filter(c => c.currentHP <= 0));
  return () => {
    for (const team of [first, second]) {
      for (const card of team.slice(0, 2)) {
        if (card.currentHP > 0) {
          fallen.delete(card);
          continue;
        }
        if (fallen.has(card)) continue;
        fallen.add(card);
        const ally = team.slice(0, 2).find(c => c !== card && c.currentHP > 0);
        if (ally) {
          const result = abilityBattleEffects({ hook: "ON_ALLY_FAINT", card: ally, defender: card });
          if (result.triggered) log.push(...applyAbilityResult(result, team));
        }
      }
    }
  };
}

// Fill both sides before firing entry abilities. This step never ticks the turn clock.
export function replaceFainted(state: GameState, first: string[], second: string[]) {
  if (state.phase !== "REPLACING" || !validReplacements(state.player1Deck, first) ||
      !validReplacements(state.player2Deck, second)) {
    throw new Error("Invalid reserve selection");
  }
  const incoming: BattleCard[] = [];
  function fill(deck: Deck[], ids: string[]) {
    const cards = deck.map(ensureBattleCard);
    replacementSlots(deck).forEach((slot, index) => {
      const reserve = cards.findIndex(card => card.deckid === ids[index]);
      cards[slot].copiedAbility = undefined;
      [cards[slot], cards[reserve]] = [cards[reserve], cards[slot]];
      incoming.push(cards[slot]);
    });
    return cards;
  }
  const p1 = fill(state.player1Deck, first);
  const p2 = fill(state.player2Deck, second);
  const log: BattleLogEntry[] = [];
  const player1Deck = p1 as unknown as Deck[];
  const player2Deck = p2 as unknown as Deck[];
  log.push({
    type: "swap",
    message: incoming.map(card => card.character.name).join(" & ") + " entered battle!",
    deckUpdates: structuredClone({ player1Deck, player2Deck }),
    delay: 850,
  });
  incoming.sort((a, b) => b.currentStats.speed - a.currentStats.speed);
  const processFaints = trackAllyFaints(p1, p2, log);
  const field: BattleField = structuredClone(state.field ?? { lotusUntil: {} });
  for (const card of incoming) applyEntryHazards(card, field, log);
  for (const card of incoming) if (card.currentHP > 0) log.push(...triggerSwitchInForCard(card, p1, p2, field, state.round));
  processFaints();
  const newState: GameState = { ...state, field, player1Deck, player2Deck, ...battleOutcome(p1, p2), log };
  return { newState, log };
}

export function processTurn(
  currentState: GameState,
  selectedMoves: SelectedMove[]
): { newState: GameState; log: BattleLogEntry[] } {
  const log: BattleLogEntry[] = [];

  const p1Deck: BattleCard[] = currentState.player1Deck.map(ensureBattleCard);
  const p2Deck: BattleCard[] = currentState.player2Deck.map(ensureBattleCard);
  const allCards = [...p1Deck, ...p2Deck];
  let fieldAnimations = [...(currentState.fieldAnimations ?? [])];
  const field: BattleField = structuredClone(currentState.field ?? { lotusUntil: {} });
  const slotDurationEffects: Record<string, ActiveDurationEffect[]> = {};
  if (currentState.slotDurationEffects) {
    for (const [k, list] of Object.entries(currentState.slotDurationEffects)) {
      slotDurationEffects[k] = list.map((e) => ({ ...e }));
    }
  }

  const processFaints = trackAllyFaints(p1Deck, p2Deck, log);
  const turn = new TurnEffects();
  const switchedOut = new Set<string>();
  function switchFighter(deck: BattleCard[], slot: number, reserve: number, forced = false) {
    const leaving = deck[slot], entering = deck[reserve];
    if (!leaving || !entering || entering.currentHP <= 0 || reserve < 2) return;
    turn.leave(leaving);
    switchedOut.add(leaving.deckid);
    leaving.crystalClone = false;
    leaving.copiedAbility = undefined;
    leaving.substituteHP = 0;
    leaving.statStages = createDefaultStatStages();
    leaving.currentStats = recalcCurrentStats(leaving);
    [deck[slot], deck[reserve]] = [entering, leaving];
    log.push({
      type: "swap", actorDeckid: entering.deckid, delay: 1000,
      message: leaving.character.name + (forced ? " was forced out! In comes " : " switched out for ") + entering.character.name + "!",
      deckUpdates: structuredClone({ player1Deck: p1Deck, player2Deck: p2Deck }) as unknown as BattleLogEntry["deckUpdates"],
    });
    applyEntryHazards(entering, field, log);
    if (entering.currentHP > 0) log.push(...triggerSwitchInForCard(entering, p1Deck, p2Deck, field, currentState.round));
    processFaints();
  }

  const sortedMoves = sortMovesByPriorityAndSpeed(selectedMoves, allCards);
  const usedMovesForCooldown: { card: BattleCard; moveName: string; cooldown: number }[] = [];

  // ── 1. EXECUTE SWAPS (PRIORITY +6) & MOVES IN SPEED ORDER ──────────────
  // Clone repeats are internal actions, never client-supplied selections.
  const queue = sortedMoves.map(selection => ({ selection, repeat: false }));
  while (queue.length) {
    const { selection, repeat } = queue.shift()!;
    if (switchedOut.has(selection.deckid)) continue;
    // Handle queued Pokémon-style switch-out action
    if (selection.actionType === "swap" && selection.swapTarget) {
      const targetDeck = selection.player === "Player 1" ? p1Deck : p2Deck;
      const active = targetDeck.slice(0, 2);
      const benched = targetDeck.slice(2);
      if (benched.length === 0) continue;

      const aIdx = Math.max(0, Math.min(selection.swapTarget.activeIndex, active.length - 1));
      let bIdx = benched.findIndex((c) => c.deckid === selection.swapTarget!.benchDeckid);
      if (bIdx === -1) {
        bIdx = Math.max(0, Math.min(selection.swapTarget.benchIndex, benched.length - 1));
      }

      switchFighter(targetDeck, aIdx, bIdx + 2);
      continue;
    }

    const attacker = allCards.find((c) => c.deckid === selection.deckid);
    if (!attacker || attacker.currentHP <= 0 || (!repeat && !checkCanAct(attacker, log))) {
      continue;
    }

    // Resolve special rules from the saved move even when the action only supplies an ID.
    const saved = attacker.character.movePool?.find(m => m.id === selection.move.id);
    const definition = saved && (!selection.move.name || isException(saved) || saved.animation ||
      saved.statuseffects?.length || saved.id === BLACK_FLASH || saved.id === ARCTIC_EXECUTION || saved.id === TABLE_FLIP ||
      (typeof saved.id === "number" && saved.id >= 43 && saved.id <= VOLCANIC_ROCK) || saved.id === CONSECUTIVE_PUNCHES || saved.id === SERIOUS_PUNCH) ? saved : selection.move;
    const move = saved && definition !== saved ? { ...definition, combatType: saved.combatType } : definition;
    if (attacker.lockedMoveIds?.includes(move.id)) {
      log.push({ type: "miss", actorDeckid: attacker.deckid,
        message: move.name + " has already been used successfully this battle!" });
      continue;
    }
    const remainingCd = attacker.moveCooldowns?.[move.name] ?? 0;
    if (remainingCd > 0) {
      log.push({
        type: "miss",
        message: `${attacker.character.name}'s ${move.name} is on cooldown (${remainingCd} turns left)!`,
        actorDeckid: attacker.deckid,
        sound: "miss",
        delay: 900,
      });
      continue;
    }

    if (needsNeutralAttack(move, attacker.statStages.attack)) {
      log.push({ type: "miss", actorDeckid: attacker.deckid, message: "Serious Punch requires neutral or higher Attack!" });
      continue;
    }
    const exception = isException(move);
    if (exception && !canUseException(attacker, move)) {
      log.push({ type: "miss", message: "This fighter cannot use that move." });
      continue;
    }
    const afterDamage = damageException(move);
    const enemies = attacker.player === "Player 1" ? p2Deck : p1Deck;
    const counter = move.id === STONE_REPRISAL ? turn.reprisal(attacker, enemies) : undefined;
    if (move.id === STONE_REPRISAL && !counter) {
      log.push({ type: "miss", actorDeckid: attacker.deckid, message: "Stone Reprisal failed. No physical attacker to counter this turn!" });
      continue;
    }
    const hpCost = actionCost(move, attacker.maxHP);
    if (hpCost >= attacker.currentHP) {
      log.push({ type: "miss", actorDeckid: attacker.deckid, message: "Not enough HP for Repetitive Action!" });
      continue;
    }
    const isDamaging = !!counter || (move.power > 0 && move.category !== "STATUS");
    if (!repeat && attacker.crystalClone && isDamaging && !exception) {
      attacker.crystalClone = false;
      queue.unshift({ selection, repeat: true });
    }

    const announcement: BattleLogEntry = {
      type: "move",
      message: repeat ? "Crystal Clone repeated " + move.name + "!" : `${attacker.character.name} used ${move.name}!`,
      actorDeckid: attacker.deckid,
      delay: 1100,
    };
    log.push(announcement);
    // Playback starts after resolution, so only successful moves get a clip.
    // A traveling strike belongs to the damage frame, including a hit on a substitute.
    const animation = move.animation?.trim().toLowerCase();
    const strikeAnimation = strikeFor(animation);
    const onConnected = () => {
      if (move.moveSound) announcement.moveSound = move.moveSound;
      const name = move.animation?.trim();
      if (animation === "compass_needle") {
        announcement.castAnimation = animation;
      } else if (name && !strikeAnimation) {
        // Entry hazards start counting after the cast round. The trap owns its expiry.
        if (animation === "frozen_lotuses") {
          const side = attacker.player === "Player 1" ? "Player 2" : "Player 1";
          const until = field.lotusUntil[side];
          if (until) announcement.fieldAnimation = { name: animation, side, until };
        } else {
          const duration = Math.max(1, Math.floor(move.duration || 1));
          announcement.fieldAnimation = { name, until: currentState.round + duration - 1 };
        }
        const scene = announcement.fieldAnimation;
        if (scene) {
          fieldAnimations = fieldAnimations.filter(active => active.name !== scene.name || active.side !== scene.side);
          fieldAnimations.push(scene);
        }
      }
      if (move.cooldown && move.cooldown > 0 && (!repeat || !usedMovesForCooldown.some(u => u.card === attacker && u.moveName === move.name))) {
        usedMovesForCooldown.push({ card: attacker, moveName: move.name, cooldown: move.cooldown });
      }
    };
    if (exception && !afterDamage && !counter) {
      const result = executeException(attacker, { "Player 1": p1Deck, "Player 2": p2Deck }, { ...selection, move }, field, currentState.round, turn);
      log.push(result);
      if (result.type !== "miss") onConnected();
      processFaints();
      continue;
    }
    const statuses = parseStatusEffects(move.statuseffects) ?? [];
    const singleTarget = !!afterDamage || (move.targetTypes?.[0] ?? move.target?.toLowerCase()) === "single";
    const flipCandidates: BattleCard[] = [];
    const aimAt = (c: BattleCard) => ({ deckid: c.deckid, character: c.character, player: c.player, targetIndex: enemies.indexOf(c) });
    let targets = counter ? [aimAt(counter.source)] : move.id === TABLE_FLIP || move.id === VOLCANIC_ROCK
      ? enemies.slice(0, 2).flatMap((c, targetIndex) => c.currentHP > 0
        ? [{ deckid: c.deckid, character: c.character, player: c.player, targetIndex }] : [])
      : singleTarget ? selection.targets.slice(0, 1) : selection.targets;
    if (isDamaging && !counter && targets.length === 1 && (singleTarget || move.targetTypes?.includes("select"))) {
      const aimed = resolveTargetCard(targets[0], p1Deck, p2Deck);
      const guard = enemies.slice(0, 2).find(c => c.currentHP > 0 && turn.guards.has(c));
      if (guard && aimed && aimed.currentHP > 0 && aimed !== guard && aimed.player === guard.player) {
        targets = [aimAt(guard)];
        log.push({ type: "effect", actorDeckid: guard.deckid, targetDeckids: [guard.deckid],
          message: guard.character.name + " intercepted the attack for " + aimed.character.name + "!" });
      }
    }
    announcement.targetDeckids = targets
      .map((t) => resolveTargetCard(t, p1Deck, p2Deck)?.deckid)
      .filter((id): id is string => Boolean(id));

    const moveEffects = normalizeMoveEffects(move);
    const roles = Array.isArray(move.roles) ? move.roles : [];
    const perTargetEffects = moveEffects.filter(
      (e) => e.target === "TARGET" || e.type === "HEAL" || e.type === "RECOIL"
    );
    const perMoveEffects = moveEffects.filter(
      (e) => e.target !== "TARGET" && e.type !== "HEAL" && e.type !== "RECOIL"
    );
    const healAmount = afterDamage ? 0 : move.healAmount ?? move.healamount ?? 0;

    const attackerSideActive = (attacker.player === "Player 1" ? p1Deck : p2Deck).slice(0, 2);
    const partyMember =
      attackerSideActive.find((c) => c.deckid !== attacker.deckid && c.currentHP > 0) ?? null;

    const spread = (move.target === "DOUBLE" || move.targetTypes?.includes("double")) &&
      targets.length === 2 && targets.every(t => t.player !== attacker.player) &&
      enemies.slice(0, 2).filter(c => c.currentHP > 0).length === 2;
    let anyTargetHit = false;

    targetLoop: for (const targetRef of targets) {
      if (attacker.currentHP <= 0) break;
      const defender = resolveTargetCard(targetRef, p1Deck, p2Deck);
      if (!defender || defender.currentHP <= 0) continue;

      // Accuracy check (0 = never misses, like Swift / Aerial Ace)
      const accuracy = move.accuracy ?? 100;
      // Self-targeting moves keep their base chance. Roll separately for each other target.
      const chance = attacker === defender ? accuracy
        : hitChance(accuracy, attacker.statStages.accuracy, defender.statStages.evasiveness);
      if (accuracy > 0 && Math.random() * 100 >= chance) {
        log.push({
          type: "miss",
          message: `${attacker.character.name}'s attack missed ${defender.character.name}!`,
          actorDeckid: attacker.deckid,
          sound: "miss",
          delay: 1000,
        });
        continue;
      }

      // Check move-blocking abilities (Damp, etc.)
      const preventRes = abilityBattleEffects({
        hook: "ON_MOVE_PREVENTED",
        card: defender,
        attacker,
        move,
      });
      if (preventRes.prevented) {
        log.push(...applyAbilityResult(preventRes, allCards));
        continue;
      }

      // Check immunity / absorption abilities (Water Absorb, Flash Fire, Levitate)
      const immunityRes = abilityBattleEffects({
        hook: "IMMUNITY",
        card: defender,
        attacker,
        move,
      });
      if (immunityRes.prevented) {
        log.push(...applyAbilityResult(immunityRes, allCards));
        continue;
      }

      // Apply damage if damaging move
      let damageDealt = 0;
      if (defender !== attacker && defender.substituteHP && !isDamaging) {
        log.push({ type: "miss", sound: "miss", targetDeckids: [defender.deckid],
          message: defender.character.name + "'s substitute blocked " + move.name + "!" });
        continue;
      }

      const hits = move.id === CONSECUTIVE_PUNCHES ? 2 + Math.floor(Math.random() * 4) : 1;
      for (let hit = 0; isDamaging && hit < hits && defender.currentHP > 0 && attacker.currentHP > 0; hit++) {
        const decoy = defender !== attacker ? defender.substituteHP ?? 0 : 0;
        const isCrit = !counter && rollCritical(attacker, move);
        const execution = move.id === ARCTIC_EXECUTION && defender.status === "freeze" && !decoy;
        const power = move.power * (execution ? 2 : 1);
        const strike = { ...move, power: repeat ? Math.max(1, Math.floor(power * 0.4)) : power };
        const effectiveness = counter ? 1 : matchup(move.combatType, defender.character.combatType);
        const feedbackText = effectiveness > 1 ? "Super effective! " : effectiveness < 1 ? "Resisted! " : "";
        const damage = counter?.damage ?? calculateDamage(attacker, defender, strike, isCrit, spread);
        const boosted = field.weather?.caster === attacker.deckid && move.element === "ice";
        damageDealt = Math.min(decoy || defender.currentHP, boosted ? Math.floor(damage * 1.2) : damage);

        if (isCrit) {
          log.push({
            type: "crit",
            message: "A critical hit!",
            targetDeckids: [defender.deckid],
            // The damage frame plays the critical sound in sync with the shard impact.
            delay: 900,
          });
        }
        if (move.contact && hasCardAbility(defender, "limitless")) {
        
          log.push({
            type: "ability",
            message: `${defender.character.name}'s Limitless absorbed 80% of the contact damage!`,
            actorDeckid: defender.deckid,
            sound: "ability",
            delay: 1050,
          });
        }

        if (decoy) {
          anyTargetHit = true;
          defender.substituteHP = decoy - damageDealt;
          log.push({
            type: "effect", actorDeckid: attacker.deckid, targetDeckids: [defender.deckid],
            effectiveness, strikeAnimation, sound: isCrit ? "crit" : "hit", delay: 1200,
            message: feedbackText + defender.character.name + "'s substitute took " + damageDealt + " damage" +
              (defender.substituteHP ? "!" : " and broke!"),
            substituteUpdate: { deckid: defender.deckid, hp: defender.substituteHP },
          });
          afterDamage?.(attacker, damageDealt, log);
          // Even the breaking hit only reaches the decoy. Drain and recoil use actual HP removed.
          const feedback = perTargetEffects.filter(e => e.type === "HEAL" || e.type === "RECOIL");
          log.push(...processAllSecondaryEffects(feedback, attacker, defender, damageDealt, partyMember));
          if (hit + 1 === hits) continue targetLoop;
          continue;
        }
        defender.currentHP -= damageDealt;
        if (move.moveType === "physical") turn.record(defender, attacker, damageDealt);
        if (move.id === TABLE_FLIP && defender.currentHP > 0) flipCandidates.push(defender);
        defender.currentStats.hp = defender.currentHP;
        log.push({
          type: "effect",
          message: feedbackText + `${defender.character.name} took ${damageDealt} damage!`,
          actorDeckid: attacker.deckid,
          targetDeckids: [defender.deckid],
          effectiveness, strikeAnimation, sound: isCrit ? "crit" : "hit",
          ...(execution && damageDealt > 0 && strikeAnimation === "ice_fan" ? { shattersIce: true } : {}),
          hpUpdates: [{ deckid: defender.deckid, currentHP: defender.currentHP }],
          delay: 1200,
        });

        afterDamage?.(attacker, damageDealt, log);
        if (damageDealt > 0 && (execution || (move.element === "fire" && defender.status === "freeze" && defender.currentHP > 0))) {
          defender.status = null;
          log.push({ type: "status", message: defender.character.name + " thawed out!",
            statusUpdate: { deckid: defender.deckid, status: null }, targetDeckids: [defender.deckid] });
        }

        // Contact ability hook (Static, Flame Body, Rough Skin, Poison Point)
        if (move.contact && damageDealt > 0) {
          const contactRes = abilityBattleEffects({
            hook: "ON_CONTACT",
            card: defender,
            attacker,
            move,
          });
          if (contactRes.triggered) {
            log.push(...applyAbilityResult(contactRes, allCards));
            if (attacker.currentHP <= 0) {
              log.push({ type: "faint", targetDeckids: [attacker.deckid], sound: "faint",
                message: attacker.character.name + " fainted!" });
            }
          }
        }

        // On-damage-taken ability hook (Sun Breathing, etc.)
        if (defender.currentHP > 0) {
          const dmgTakenRes = abilityBattleEffects({
            hook: "ON_DAMAGE_TAKEN",
            card: defender,
            attacker,
            move,
          });
          if (dmgTakenRes.triggered) {
            log.push(...applyAbilityResult(dmgTakenRes, allCards));
          }
        }
      }

      // Flat heal moves (only heal target directly if NOT selfheal / healpartymember)
      const isSelfHeal = roles.includes("selfheal");
      const isPartyHeal = roles.includes("healpartymember");
      if (healAmount > 0 && !isSelfHeal && !isPartyHeal && defender.currentHP > 0) {
        const prevHP = defender.currentHP;
        defender.currentHP = Math.min(defender.maxHP, defender.currentHP + healAmount);
        defender.currentStats.hp = defender.currentHP;
        const healed = defender.currentHP - prevHP;
        if (healed > 0) {
          log.push({
            type: "effect",
            message: `${defender.character.name} recovered ${healed} HP!`,
            targetDeckids: [defender.deckid],
            sound: "stat_up",
            hpUpdates: [{ deckid: defender.deckid, currentHP: defender.currentHP }],
            delay: 1100,
          });
        }
      }

      anyTargetHit = true;

      // Each row rolls only after a hit. The first successful major condition owns the slot.
      if (statuses.length && defender.currentHP > 0) {
        const existing = defender.status;
        for (const row of statuses) {
          if (defender.status) break;
          log.push(...processSecondaryEffect(
            { type: statusTypes[row.effectname], target: "TARGET", chance: row.accuracy },
            attacker, defender, damageDealt, partyMember, !isDamaging
          ));
        }
        if (!isDamaging && (existing || !defender.status)) {
          log.push({ type: "status", targetDeckids: [defender.deckid],
            message: existing ? defender.character.name + " already has a status condition!"
              : move.name + " inflicted no status." });
        }
      }

      // Secondary effects targeting this hit target (or drain/recoil)
      if (perTargetEffects.length > 0) {
        const secLogs = processAllSecondaryEffects(
          perTargetEffects,
          attacker,
          defender,
          damageDealt,
          partyMember
        );
        log.push(...secLogs);
      }

      // Per-turn duration effects on FIELD POSITION (role: "durationeffect" + move.durationeffects)
      if (
        roles.includes("durationeffect") &&
        Array.isArray(move.durationeffects) &&
        move.durationeffects.length > 0
      ) {
        const defenderDeck = targetRef.player === "Player 1" ? p1Deck : p2Deck;
        const slotIdx =
          typeof targetRef.targetIndex === "number" && targetRef.targetIndex >= 0 && targetRef.targetIndex < 2
            ? targetRef.targetIndex
            : defenderDeck.findIndex((c) => c.deckid === defender.deckid);

        if (slotIdx >= 0 && slotIdx < 2) {
          const slotKey = `${targetRef.player}-${slotIdx}`;
          const turns = Math.max(1, move.duration ?? 1);
          const existing = slotDurationEffects[slotKey] ?? [];
          let updated = [...existing];

          for (const rule of move.durationeffects) {
            const nextEffect: ActiveDurationEffect = {
              id: `${move.name}_${rule.type}`,
              moveName: move.name,
              type: rule.type,
              amount: Number(rule.amount ?? 0),
              mode: rule.mode ?? "damage",
              turnsRemaining: turns,
            };
            updated = updated.filter((e) => e.id !== nextEffect.id);
            updated.push(nextEffect);
          }
          slotDurationEffects[slotKey] = updated;

          log.push({
            type: "effect",
            message: `${move.name} engulfed ${defender.character.name}'s position for ${turns} turn${turns > 1 ? "s" : ""}!`,
            actorDeckid: attacker.deckid,
            targetDeckids: [defender.deckid],
            sound: "status",
            delay: 1050,
          });
        }
      }

      // Faint check + ON_FAINT ability hook (Moxie)
      if (defender.currentHP <= 0) {
        log.push({
          type: "faint",
          message: `${defender.character.name} fainted!`,
          targetDeckids: [defender.deckid],
          sound: "faint",
          delay: 1300,
        });

        if (attacker.deckid !== defender.deckid && attacker.currentHP > 0) {
          const koRes = abilityBattleEffects({
            hook: "ON_FAINT",
            card: attacker,
            defender,
            move,
          });
          if (koRes.triggered) {
            log.push(...applyAbilityResult(koRes, allCards));
          }
        }
      }
    }

    processFaints();
    if (flipCandidates.length) {
      const reserves = enemies.slice(2).filter(c => c.currentHP > 0);
      if (reserves.length) {
        const out = flipCandidates[Math.floor(Math.random() * flipCandidates.length)];
        const incoming = reserves[Math.floor(Math.random() * reserves.length)];
        switchFighter(enemies, enemies.indexOf(out), enemies.indexOf(incoming), true);
      }
    }
    if (anyTargetHit) onConnected();

    // Per-move SELF / PARTY_MEMBER effects & selfheal / healpartymember (run ONCE per move)
    if (anyTargetHit && attacker.currentHP > 0) {
      if (hpCost) {
        attacker.currentHP -= hpCost;
        attacker.currentStats.hp = attacker.currentHP;
        log.push({ type: "effect", actorDeckid: attacker.deckid, message: attacker.character.name + " sacrificed " + hpCost + " HP!",
          hpUpdates: [{ deckid: attacker.deckid, currentHP: attacker.currentHP }] });
      }
      if (healAmount > 0 && roles.includes("selfheal")) {
        const prevHP = attacker.currentHP;
        attacker.currentHP = Math.min(attacker.maxHP, attacker.currentHP + healAmount);
        attacker.currentStats.hp = attacker.currentHP;
        const healed = attacker.currentHP - prevHP;
        if (healed > 0) {
          log.push({
            type: "effect",
            message: `${attacker.character.name} recovered ${healed} HP!`,
            actorDeckid: attacker.deckid,
            targetDeckids: [attacker.deckid],
            sound: "stat_up",
            hpUpdates: [{ deckid: attacker.deckid, currentHP: attacker.currentHP }],
            delay: 1100,
          });
        }
      }

      if (healAmount > 0 && roles.includes("healpartymember") && partyMember && partyMember.currentHP > 0) {
        const prevHP = partyMember.currentHP;
        partyMember.currentHP = Math.min(partyMember.maxHP, partyMember.currentHP + healAmount);
        partyMember.currentStats.hp = partyMember.currentHP;
        const healed = partyMember.currentHP - prevHP;
        if (healed > 0) {
          log.push({
            type: "effect",
            message: `${partyMember.character.name} recovered ${healed} HP!`,
            actorDeckid: attacker.deckid,
            targetDeckids: [partyMember.deckid],
            sound: "stat_up",
            hpUpdates: [{ deckid: partyMember.deckid, currentHP: partyMember.currentHP }],
            delay: 1100,
          });
        }
      }

      if (perMoveEffects.length > 0) {
        const selfOrAllyLogs = processAllSecondaryEffects(
          perMoveEffects,
          attacker,
          attacker,
          0,
          partyMember
        );
        log.push(...selfOrAllyLogs);
      }
    }
  }

  // ── 2. END-OF-TURN PHASE (Active cards & cooldown ticks) ───────────────
  // Tick down existing move cooldowns on all cards, then apply new cooldowns from this turn
  for (const card of allCards) {
    if (card.moveCooldowns) {
      const nextCd: { [moveName: string]: number } = {};
      for (const [mName, turns] of Object.entries(card.moveCooldowns)) {
        if (turns > 1) nextCd[mName] = turns - 1;
      }
      card.moveCooldowns = nextCd;
    }
  }
  for (const used of usedMovesForCooldown) {
    used.card.moveCooldowns = {
      ...(used.card.moveCooldowns ?? {}),
      [used.moveName]: used.cooldown,
    };
  }

  processFaints();
  const activeCards = [...p1Deck.slice(0, 2), ...p2Deck.slice(0, 2)];

  for (const card of activeCards) {
    processFaints();
    card.hasFlinched = false;
    if (card.currentHP <= 0) continue;

    // Use the round being resolved, before advancing to the next turn.
    const eotRes = abilityBattleEffects({
      hook: "ON_TURN_END",
      round: currentState.round,
      card,
      allActiveCards: activeCards,
    });
    if (eotRes.triggered) {
      log.push(...applyAbilityResult(eotRes, allCards));
    }

    // Status condition DOT (Burn / Poison = 1/8 maxHP per turn)
    if (card.status === "burn" || card.status === "poison") {
      const dot = Math.max(1, Math.floor(card.maxHP / 8));
      card.currentHP = Math.max(0, card.currentHP - dot);
      card.currentStats.hp = card.currentHP;
      log.push({
        type: "status",
        message: `${card.character.name} was hurt by its ${card.status}!`,
        targetDeckids: [card.deckid],
        sound: "status",
        hpUpdates: [{ deckid: card.deckid, currentHP: card.currentHP }],
        delay: 1100,
      });

      if (card.currentHP <= 0) {
        log.push({
          type: "faint",
          message: `${card.character.name} fainted!`,
          targetDeckids: [card.deckid],
          sound: "faint",
          delay: 1300,
        });
      }
    }
  }

  // Tick field-position duration effects (e.g. Blizzard / Malevonent Shrine hpeffect)
  // Whoever currently occupies the active slot takes the effect!
  const slotEntries: { key: string; card: BattleCard | undefined }[] = [
    { key: "Player 1-0", card: p1Deck[0] },
    { key: "Player 1-1", card: p1Deck[1] },
    { key: "Player 2-0", card: p2Deck[0] },
    { key: "Player 2-1", card: p2Deck[1] },
  ];

  for (const { key, card } of slotEntries) {
    const effectsAtSlot = slotDurationEffects[key];
    if (!effectsAtSlot || effectsAtSlot.length === 0) continue;

    const remainingEffects: ActiveDurationEffect[] = [];
    for (const eff of effectsAtSlot) {
      if (card && card.currentHP > 0 && eff.type === "hpeffect") {
        const pct = Math.abs(eff.amount);
        const available = eff.mode === "heal" ? card.maxHP - card.currentHP : card.currentHP;
        const delta = Math.min(available, Math.floor(card.maxHP * pct / 100));

        if (eff.mode === "heal") {
          card.currentHP = Math.min(card.maxHP, card.currentHP + delta);
          card.currentStats.hp = card.currentHP;
          log.push({
            type: "effect",
            message: `${card.character.name} recovered ${delta} HP from ${eff.moveName}!`,
            targetDeckids: [card.deckid],
            sound: "stat_up",
            hpUpdates: [{ deckid: card.deckid, currentHP: card.currentHP }],
            delay: 1100,
          });
        } else {
          card.currentHP = Math.max(0, card.currentHP - delta);
          card.currentStats.hp = card.currentHP;
          log.push({
            type: "effect",
            message: `${card.character.name} took ${delta} damage from ${eff.moveName}!`,
            targetDeckids: [card.deckid],
            sound: "hit",
            hpUpdates: [{ deckid: card.deckid, currentHP: card.currentHP }],
            delay: 1100,
          });

          if (card.currentHP <= 0) {
            log.push({
              type: "faint",
              message: `${card.character.name} fainted!`,
              targetDeckids: [card.deckid],
              sound: "faint",
              delay: 1300,
            });
          }
        }
      }

      const nextTurns = eff.turnsRemaining - 1;
      if (nextTurns > 0) {
        remainingEffects.push({ ...eff, turnsRemaining: nextTurns });
      } else {
        log.push({
          type: "effect",
          message: `${eff.moveName} wore off from that position.`,
          ...(card ? { targetDeckids: [card.deckid] } : {}),
          delay: 800,
        });
      }
    }

    if (remainingEffects.length > 0) {
      slotDurationEffects[key] = remainingEffects;
    } else {
      delete slotDurationEffects[key];
    }
  }

  // ── 3. RECOMPUTE FAINT COUNTS & WINNER ─────────────────────────────────
  tickField(field, currentState.round, activeCards, log);
  processFaints();
  for (const card of allCards) if (card.currentHP <= 0) {
    card.substituteHP = 0;
    card.crystalClone = false;
  }
  const newState: GameState = {
    ...currentState,
    player1Deck: p1Deck as unknown as Deck[],
    player2Deck: p2Deck as unknown as Deck[],
    ...battleOutcome(p1Deck, p2Deck),
    field,
    fieldAnimations: fieldAnimations.filter(active => active.until > currentState.round),
    turn: "Player 1",
    round: currentState.round + 1,
    selectedMoves: [],
    glowingCards: { moveMaker: null, targets: [] },
    processingMoves: false,
    log,
    slotDurationEffects,
  };

  return { newState, log };
}

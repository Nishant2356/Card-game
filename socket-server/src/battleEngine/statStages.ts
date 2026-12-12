// =============================================================================
// STAT STAGES — Pokémon Gen 3 (-6 to +6) Multiplier System
// Mirrors gStatStageRatios in pokeemerald (src/battle_main.c)
// =============================================================================

import { BaseStats, BattleCard, StatName, StatStages } from "../types";

export const MIN_STAGE = -6;
export const MAX_STAGE = 6;

export const BATTLE_LEVEL = 50;

// All fighters use neutral nature, perfect IVs and zero training EVs.
export function battleStats(base: BaseStats): BaseStats {
  const scaled = (value: number) => Math.floor((2 * value + 31) * BATTLE_LEVEL / 100);
  return {
    hp: scaled(base.hp) + BATTLE_LEVEL + 10,
    attack: scaled(base.attack) + 5,
    defense: scaled(base.defense) + 5,
    spAttack: scaled(base.spAttack ?? base.attack) + 5,
    spDefense: scaled(base.spDefense ?? base.defense) + 5,
    speed: scaled(base.speed) + 5,
  };
}

export function createDefaultStatStages(): StatStages {
  return {
    hp: 0,
    spAttack: 0,
    spDefense: 0,
    attack: 0,
    defense: 0,
    speed: 0,
    accuracy: 0,
    evasiveness: 0,
  };
}

export function clampStage(stage: number): number {
  return Math.max(MIN_STAGE, Math.min(MAX_STAGE, Math.trunc(stage)));
}

// Emerald ROM 0x31C0F4, expressed as percentages in order from -6 to +6.
// These ratios differ from the multipliers used for attack, defense and speed.
const HIT_PERCENT = [33, 36, 43, 50, 60, 75, 100, 133, 166, 200, 233, 266, 300];

export function hitChance(baseAccuracy: number, accuracyStage = 0, evasivenessStage = 0): number {
  if (baseAccuracy === 0) return 100; // Always-hit move
  const net = clampStage(accuracyStage - evasivenessStage);
  return Math.min(100, Math.floor(baseAccuracy * HIT_PERCENT[net - MIN_STAGE] / 100));
}

export type StatStageResult = {
  stages: StatStages;
  previousStage: number;
  newStage: number;
  actualChange: number;
  atLimit: "max" | "min" | null;
};

/**
 * Applies a stage delta to a single stat, clamped to [-6, +6].
 * Returns metadata so the engine can emit Pokémon-accurate messages
 * (e.g. "won't go any higher!" when already at +6).
 */
export function applyStatStage(
  currentStages: StatStages,
  stat: StatName | "evasion",
  change: number
): StatStageResult {
  // Legacy move entries may use either spelling. Keep one shared stage.
  if (stat === "evasion") stat = "evasiveness";
  const previousStage = currentStages[stat] ?? 0;

  if (change > 0 && previousStage >= MAX_STAGE) {
    return {
      stages: currentStages,
      previousStage,
      newStage: MAX_STAGE,
      actualChange: 0,
      atLimit: "max",
    };
  }

  if (change < 0 && previousStage <= MIN_STAGE) {
    return {
      stages: currentStages,
      previousStage,
      newStage: MIN_STAGE,
      actualChange: 0,
      atLimit: "min",
    };
  }

  const newStage = clampStage(previousStage + change);
  return {
    stages: { ...currentStages, [stat]: newStage },
    previousStage,
    newStage,
    actualChange: newStage - previousStage,
    atLimit: null,
  };
}

/**
 * Converts a base stat + stage (-6..+6) into the effective battle stat.
 */
export function getStatValue(baseStat: number, stage: number): number {
  const clamped = clampStage(stage);
  const numerator = 2 + Math.max(0, clamped);
  const denominator = 2 + Math.max(0, -clamped);
  return Math.max(1, Math.floor(baseStat * numerator / denominator));
}

/**
 * Recalculates a BattleCard's live `currentStats` from `baseStats` + `statStages`
 * plus primary status modifiers (Paralysis quarters speed).
 */
export function recalcCurrentStats(card: BattleCard): BaseStats {
  const base = card.character.baseStats ?? card.character.stats ?? {
    hp: card.maxHP,
    attack: 50,
    defense: 50,
    speed: 50,
  };

  let speed = getStatValue(base.speed, card.statStages.speed);
  if (card.status === "paralysis") {
    speed = Math.max(1, Math.floor(speed / 4));
  }

  return {
    hp: card.currentHP,
    attack: getStatValue(base.attack, card.statStages.attack),
    defense: getStatValue(base.defense, card.statStages.defense),
    spAttack: getStatValue(base.spAttack ?? base.attack, card.statStages.spAttack ?? 0),
    spDefense: getStatValue(base.spDefense ?? base.defense, card.statStages.spDefense ?? 0),
    speed,
  };
}

// =============================================================================
// STAT STAGES — Pokémon Gen 3 (-6 to +6) Multiplier System
// Mirrors gStatStageRatios in pokeemerald (src/battle_main.c)
// =============================================================================

import { BaseStats, BattleCard, StatName, StatStages } from "../../app/types";

export const MIN_STAGE = -6;
export const MAX_STAGE = 6;

/**
 * Exact Gen 3 Pokémon stat stage ratios:
 * -6 -> 2/8 (0.25x) ... 0 -> 2/2 (1.0x) ... +6 -> 8/2 (4.0x)
 */
const STAGE_MULTIPLIERS: readonly number[] = [
  2 / 8, // -6
  2 / 7, // -5
  2 / 6, // -4
  2 / 5, // -3
  2 / 4, // -2
  2 / 3, // -1
  2 / 2, //  0
  3 / 2, // +1
  4 / 2, // +2
  5 / 2, // +3
  6 / 2, // +4
  7 / 2, // +5
  8 / 2, // +6
];

export function createDefaultStatStages(): StatStages {
  return {
    hp: 0,
    attack: 0,
    defense: 0,
    speed: 0,
  };
}

export function clampStage(stage: number): number {
  return Math.max(MIN_STAGE, Math.min(MAX_STAGE, stage));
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
  stat: StatName,
  change: number
): StatStageResult {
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
  const multiplier = STAGE_MULTIPLIERS[clamped + 6];
  return Math.max(1, Math.floor(baseStat * multiplier));
}

/**
 * Recalculates a BattleCard's live `currentStats` from `baseStats` + `statStages`
 * plus primary status modifiers (Paralysis halves speed).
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
    speed = Math.max(1, Math.floor(speed * 0.5));
  }

  return {
    hp: card.currentHP,
    attack: getStatValue(base.attack, card.statStages.attack),
    defense: getStatValue(base.defense, card.statStages.defense),
    speed,
  };
}

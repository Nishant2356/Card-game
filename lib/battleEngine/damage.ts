// =============================================================================
// DAMAGE FORMULA — Pokémon Gen 3 Inspired Damage Calculation
// Mirrors Cmd_damagecalc + Cmd_critcalc in pokeemerald (src/battle_script_commands.c)
// =============================================================================

import { BattleCard, Move } from "../../app/types";
import { hasCardAbility } from "./abilities";
import { getStatValue } from "./statStages";

export type DamageCalculationResult = {
  damage: number;
  isCritical: boolean;
};

/**
 * Rolls critical hit chance (1/16 base in Gen 3, +20% with Six Eyes).
 */
export function rollCritical(attacker: BattleCard): boolean {
  let critChance = 1 / 16;
  if (hasCardAbility(attacker, "six_eyes")) {
    critChance += 0.2;
  }
  return Math.random() < critChance;
}

/**
 * Calculates damage using attacker's Attack, defender's Defense, move power,
 * critical hit rules (ignores negative attacker stages & positive defender stages),
 * burn penalty on physical moves, Flash Fire boost, and 85–100% random roll.
 */
export function calculateDamage(
  attacker: BattleCard,
  defender: BattleCard,
  move: Move,
  isCritical: boolean
): number {
  if (move.power <= 0 || move.category === "STATUS") {
    return 0;
  }

  const attackerBase = attacker.character.baseStats ?? attacker.character.stats ?? {
    hp: 100,
    attack: 50,
    defense: 50,
    speed: 50,
  };
  const defenderBase = defender.character.baseStats ?? defender.character.stats ?? {
    hp: 100,
    attack: 50,
    defense: 50,
    speed: 50,
  };

  // On a critical hit (Gen 3+): ignore attacker's negative attack stages
  // and defender's positive defense stages.
  const atkStage = isCritical
    ? Math.max(0, attacker.statStages.attack)
    : attacker.statStages.attack;
  const defStage = isCritical
    ? Math.min(0, defender.statStages.defense)
    : defender.statStages.defense;

  let attackStat = getStatValue(attackerBase.attack, atkStage);
  const defenseStat = Math.max(1, getStatValue(defenderBase.defense, defStage));

  // Burn halves physical attack damage (unless Guts-like ability is added later)
  if (move.moveType === "physical" && attacker.status === "burn") {
    attackStat = Math.max(1, Math.floor(attackStat * 0.5));
  }

  // Flash Fire boosts fire moves by 1.5x when active
  let power = move.power;
  if (attacker.flashFireActive && move.element === "fire") {
    power = Math.floor(power * 1.5);
  }

  // Core damage formula scaled for card HP (~80–120 HP)
  let damage = Math.floor(((attackStat / defenseStat) * power) / 5) + 2;

  // Critical hit: 2x in Gen 3
  if (isCritical) {
    damage = Math.floor(damage * 2);
  }

  // Random variance: 85% to 100% (just like Pokémon)
  const variance = (85 + Math.floor(Math.random() * 16)) / 100;
  damage = Math.floor(damage * variance);

  // Limitless (Satoru Gojo): takes 80% less damage from contact moves
  if (move.contact && hasCardAbility(defender, "limitless")) {
    damage = Math.max(1, Math.floor(damage * 0.2));
  }

  return Math.max(1, damage);
}

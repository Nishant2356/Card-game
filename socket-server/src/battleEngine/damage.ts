// =============================================================================
// DAMAGE FORMULA — Pokémon Gen 3 Inspired Damage Calculation
// Mirrors Cmd_damagecalc + Cmd_critcalc in pokeemerald (src/battle_script_commands.c)
// =============================================================================

import { typeMultiplier } from "./combatTypes";
import { BattleCard, Move } from "../types";
import { hasCardAbility } from "./abilities";
import { ARCS_OF_JUSTICE, BLACK_FLASH, SERIOUS_PUNCH } from "./moveEngine";
import { BATTLE_LEVEL, getStatValue } from "./statStages";

export type DamageCalculationResult = {
  damage: number;
  isCritical: boolean;
};

/**
 * Rolls critical hit chance (1/16 base in Gen 3, +20% with Six Eyes).
 */
export function rollCritical(attacker: BattleCard, move?: Move): boolean {
  let critChance = 1 / 16;
  if (hasCardAbility(attacker, "six_eyes")) {
    critChance += 0.2;
  }
  // Apply the relative bonus after the fighter's ability.
  if (move?.id === BLACK_FLASH) critChance *= 1.5;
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
  isCritical: boolean,
  spread = false,
  roll = 85 + Math.floor(Math.random() * 16)
): number {
  if (move.power <= 0 || move.category === "STATUS") return 0;

  const offense = attacker.character.baseStats ?? attacker.character.stats!;
  const defense = defender.character.baseStats ?? defender.character.stats!;
  const special = move.moveType === "special";
  const press = move.id === ARCS_OF_JUSTICE;
  const attackBase = press ? offense.defense : special ? offense.spAttack ?? offense.attack : offense.attack;
  const defenseBase = special ? defense.spDefense ?? defense.defense : defense.defense;
  const attackStage = press ? attacker.statStages.defense : special ? attacker.statStages.spAttack ?? 0 : attacker.statStages.attack;
  const defenseStage = special ? defender.statStages.spDefense ?? 0 : defender.statStages.defense;
  const atk = getStatValue(attackBase, isCritical ? Math.max(0, attackStage) : attackStage);
  const def = getStatValue(defenseBase, (isCritical || move.id === SERIOUS_PUNCH) ? Math.min(0, defenseStage) : defenseStage);

  // Emerald applies burn and spread penalties before the flat bonus and critical.
  const factor = Math.floor(2 * BATTLE_LEVEL / 5) + 2;
  let damage = Math.floor(Math.floor(factor * move.power * atk / def) / 50);
  if (!special && attacker.status === "burn") damage = Math.floor(damage / 2);
  if (spread) damage = Math.floor(damage / 2);
  if (!special) damage = Math.max(1, damage);
  if (attacker.flashFireActive && move.element === "fire") damage = Math.floor(damage * 3 / 2);
  damage = (damage + 2) * (isCritical ? 2 : 1);
  damage = Math.floor(damage * roll / 100);
  if (move.contact && hasCardAbility(defender, "limitless")) damage = Math.floor(damage / 5);
  const multiplier = typeMultiplier(move.combatType, attacker.character.combatType, defender.character.combatType);
  return Math.max(1, Math.floor(damage * multiplier));
}

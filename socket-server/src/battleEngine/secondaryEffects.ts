// =============================================================================
// SECONDARY EFFECTS — Mirrors Cmd_seteffectsecondary in pokeemerald
// Handles probabilistic status conditions, stat stage changes, heal, & recoil.
// =============================================================================

import { BattleCard, BattleLogEntry, MoveEffect, StatusCondition } from "../types";
import { hasCardAbility } from "./abilities";
import { applyStatStage, recalcCurrentStats } from "./statStages";

const STATUS_MAP: Partial<Record<MoveEffect["type"], StatusCondition>> = {
  BURN: "burn",
  PARALYZE: "paralysis",
  POISON: "poison",
  SLEEP: "sleep",
  FREEZE: "freeze",
};

/**
 * Evaluates and applies a single secondary MoveEffect.
 * Respects Shield Dust (blocks secondary effects on target),
 * Serene Grace (doubles trigger chance), and Inner Focus (blocks flinch).
 */
export function processSecondaryEffect(
  effect: MoveEffect,
  attacker: BattleCard,
  target: BattleCard,
  damageDealt: number = 0,
  partyMember?: BattleCard | null,
  primary = false
): BattleLogEntry[] {
  const logs: BattleLogEntry[] = [];
  const recipient =
    effect.target === "SELF"
      ? attacker
      : effect.target === "PARTY_MEMBER"
        ? partyMember
        : target;

  const dependsOnDamage = effect.type === "HEAL" || effect.type === "RECOIL";
  if (dependsOnDamage && (damageDealt <= 0 || attacker.currentHP <= 0)) return logs;
  if (!recipient || (!dependsOnDamage && recipient.currentHP <= 0)) return logs;

  // Shield Dust blocks secondary effects targeting the defender
  if (!primary && effect.target === "TARGET" && hasCardAbility(target, "shield_dust")) {
    return logs;
  }

  let chance = effect.chance;
  if (!primary && hasCardAbility(attacker, "serene_grace")) {
    chance = Math.min(100, chance * 2);
  }

  if (chance <= 0 || Math.random() * 100 >= chance) {
    return logs;
  }

  // Primary status conditions (BURN, PARALYZE, POISON, SLEEP, FREEZE)
  const mappedStatus = STATUS_MAP[effect.type];
  if (mappedStatus) {
    if (recipient.status === null) {
      recipient.status = mappedStatus;
      if (mappedStatus === "sleep") {
        recipient.sleepTurns = 1 + Math.floor(Math.random() * 4); // 1-4 missed actions
      }
      recipient.currentStats = recalcCurrentStats(recipient);
      logs.push({
        type: "status",
        statusUpdate: { deckid: recipient.deckid, status: mappedStatus },
        message: `${recipient.character.name} was afflicted with ${mappedStatus}!`,
        targetDeckids: [recipient.deckid],
        delay: 1100,
        sound: "status",
      });
    }
    return logs;
  }

  switch (effect.type) {
    case "FLINCH": {
      if (hasCardAbility(recipient, "inner_focus")) {
        logs.push({
          type: "ability",
          message: `${recipient.character.name} won't flinch because of Inner Focus!`,
          actorDeckid: recipient.deckid,
        });
      } else {
        recipient.hasFlinched = true;
      }
      break;
    }

    case "STAT_CHANGE": {
      for (const sc of effect.statChanges ?? []) {
        if (sc.stat === "hp") continue;
        const res = applyStatStage(recipient.statStages, sc.stat, sc.stages);
        recipient.statStages = res.stages;
        recipient.currentStats = recalcCurrentStats(recipient);

        const stageUpdates = res.actualChange
          ? [{ deckid: recipient.deckid, stat: sc.stat, delta: res.actualChange }]
          : undefined;

        if (sc.stat === "spAttack" || sc.stat === "spDefense") {
          const label = sc.stat === "spAttack" ? "Special Attack" : "Special Defense";
          const delta = res.actualChange;
          if (!delta && !res.atLimit) continue;
          const change = res.atLimit
            ? `can't go any ${res.atLimit === "max" ? "higher" : "lower"}`
            : delta > 0 ? `rose (+${delta})` : `fell (${delta})`;
          logs.push({
            type: "effect",
            message: `${recipient.character.name}'s ${label} ${change}!`,
            targetDeckids: [recipient.deckid],
            stageUpdates,
            delay: 1600,
            sound: res.atLimit ? undefined : delta > 0 ? "stat_up" : "stat_down",
          });
          continue;
        }

        if (res.atLimit === "max") {
          logs.push({
            type: "effect",
            message: `${recipient.character.name}'s ${sc.stat} won't go any higher!`,
            targetDeckids: [recipient.deckid],
          });
        } else if (res.atLimit === "min") {
          logs.push({
            type: "effect",
            message: `${recipient.character.name}'s ${sc.stat} won't go any lower!`,
            targetDeckids: [recipient.deckid],
          });
        } else {
          const absStages = Math.abs(res.actualChange);
          const magnitude =
            absStages >= 3
              ? sc.stages > 0
                ? "drastically "
                : "severely "
              : absStages === 2
                ? sc.stages > 0
                  ? "sharply "
                  : "harshly "
                : "";
          const direction = sc.stages > 0 ? "rose" : "fell";
          logs.push({
            type: "effect",
            message: `${recipient.character.name}'s ${sc.stat} ${magnitude}${direction}!`,
            targetDeckids: [recipient.deckid],
            stageUpdates,
            delay: 1050,
            sound: sc.stages > 0 ? "stat_up" : "stat_down",
          });
        }
      }
      break;
    }

    case "HEAL": {
      const fraction = effect.healFraction ?? 0.5;
      const heal = Math.min(attacker.maxHP - attacker.currentHP, Math.max(1, Math.floor(damageDealt * fraction)));
      if (heal <= 0) break;
      attacker.currentHP = Math.min(attacker.maxHP, attacker.currentHP + heal);
      attacker.currentStats.hp = attacker.currentHP;
      logs.push({
        type: "effect",
        message: `${attacker.character.name} drained ${heal} HP!`,
        actorDeckid: attacker.deckid,
        delay: 1050,
        sound: "stat_up",
        hpUpdates: [{ deckid: attacker.deckid, currentHP: attacker.currentHP }],
      });
      break;
    }

    case "RECOIL": {
      const fraction = effect.recoilFraction ?? 0.33;
      const recoil = Math.min(attacker.currentHP, Math.max(1, Math.floor(damageDealt * fraction)));
      attacker.currentHP = Math.max(0, attacker.currentHP - recoil);
      attacker.currentStats.hp = attacker.currentHP;
      logs.push({
        type: "effect",
        message: `${attacker.character.name} was damaged by recoil (${recoil} HP)!`,
        actorDeckid: attacker.deckid,
        delay: 1050,
        sound: "hit",
        hpUpdates: [{ deckid: attacker.deckid, currentHP: attacker.currentHP }],
      });
      break;
    }
  }

  return logs;
}

/**
 * Runs all secondary effects on a move in order.
 */
export function processAllSecondaryEffects(
  effects: MoveEffect[],
  attacker: BattleCard,
  target: BattleCard,
  damageDealt: number = 0,
  partyMember?: BattleCard | null
): BattleLogEntry[] {
  const logs: BattleLogEntry[] = [];
  for (const effect of effects) {
    logs.push(...processSecondaryEffect(effect, attacker, target, damageDealt, partyMember));
  }
  return logs;
}

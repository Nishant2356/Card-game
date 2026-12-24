// =============================================================================
// ABILITY BATTLE EFFECTS — Central Event-Hook Dispatcher
// Mirrors AbilityBattleEffects() in pokeemerald (src/battle_util.c).
// Pure functions: no React, no Socket.IO, no polling timers.
// =============================================================================

import {
  AbilityHookType,
  BattleCard,
  BattleField,
  BattleLogEntry,
  Move,
  StatName,
  StatusCondition,
} from "../types";
import { blizzard } from "./field";
import { getAbilityDefinition, resolveAbilityId } from "../constants/abilities";
import { applyStatStage, MAX_STAGE, recalcCurrentStats } from "./statStages";

export type AbilityEffectResult = {
  weather?: BattleField["weather"];
  triggered: boolean;
  prevented: boolean;
  statStageChanges: { frame: number; deckid: string; stat: StatName; stages: number }[];
  hpChanges: { deckid: string; delta: number }[]; // negative = damage, positive = heal
  statusChanges: { deckid: string; status: StatusCondition }[];
  flags: { deckid: string; flashFireActive?: boolean }[];
  logEntries: BattleLogEntry[];
};

function createEmptyResult(): AbilityEffectResult {
  return {
    triggered: false,
    prevented: false,
    statStageChanges: [],
    hpChanges: [],
    statusChanges: [],
    flags: [],
    logEntries: [],
  };
}

/**
 * Returns ALL ability IDs on a BattleCard (supports both array format and legacy object format).
 */
export function getCardAbilityIds(card: BattleCard): string[] {
  if (card.copiedAbility) return [card.copiedAbility.id];
  const abilities: any = card.character.abilities;
  if (!abilities) return [];

  if (Array.isArray(abilities)) {
    return abilities
      .map((a) => resolveAbilityId(a))
      .filter((id): id is string => Boolean(id));
  }

  // Legacy fallback if an object { special, hidden } is ever passed
  return Object.values(abilities)
    .map((a: any) => resolveAbilityId(a))
    .filter((id): id is string => Boolean(id));
}

export function hasCardAbility(card: BattleCard, abilityId: string): boolean {
  return getCardAbilityIds(card).includes(abilityId);
}

export type AbilityHookContext = {
  round?: number;
  hook: AbilityHookType;
  card: BattleCard; // the card whose abilities are being checked
  attacker?: BattleCard;
  defender?: BattleCard;
  move?: Move;
  allActiveCards?: BattleCard[];
};

/**
 * Central dispatcher matching Pokémon Emerald's `AbilityBattleEffects(caseID, ...)`.
 * Evaluates all abilities on the card for the given hook phase.
 */
export function abilityBattleEffects(ctx: AbilityHookContext): AbilityEffectResult {
  const result = createEmptyResult();

  if (ctx.card.currentHP <= 0 && ctx.hook !== "ON_FAINT" && ctx.hook !== "ON_CONTACT") {
    return result;
  }

  const abilityIds = getCardAbilityIds(ctx.card);
  if (abilityIds.length === 0) return result;

  for (const abilityId of abilityIds) {
    if (ctx.card.currentHP <= 0 && ctx.hook === "ON_CONTACT" && abilityId !== "rough_body") continue;
    switch (ctx.hook) {
      case "ON_SWITCH_IN":
        handleOnSwitchIn(ctx.card, abilityId, ctx.allActiveCards ?? [], result, ctx.round ?? 1);
        break;

      case "IMMUNITY":
        if (ctx.move) {
          handleImmunity(ctx.card, abilityId, ctx.move, result);
        }
        break;

      case "ON_MOVE_PREVENTED":
        if (ctx.move) {
          handleMovePrevented(ctx.card, abilityId, ctx.move, result);
        }
        break;

      case "ON_CONTACT":
        if (ctx.attacker && ctx.move?.contact) {
          handleOnContact(ctx.card, ctx.attacker, abilityId, result);
        }
        break;

      case "ON_DAMAGE_TAKEN":
        handleOnDamageTaken(ctx.card, abilityId, result);
        break;

      case "ON_TURN_END":
        handleOnTurnEnd(ctx.card, abilityId, result, ctx.round);
        break;

      case "ON_ALLY_FAINT":
        if (abilityId === "boredom" && ctx.card.statStages.attack < MAX_STAGE) {
          boredomChange(ctx.card, 1, result);
        }
        break;

      case "ON_FAINT":
        handleOnFaint(ctx.card, abilityId, result);
        break;

      case "ON_TURN_START":
        break;
    }
  }

  return result;
}

// ---------------------------------------------------------------------------
// HOOK HANDLERS
// ---------------------------------------------------------------------------

function boredomChange(card: BattleCard, stages: number, result: AbilityEffectResult) {
  if (!stages) return;
  result.triggered = true;
  result.statStageChanges.push({ frame: result.logEntries.length, deckid: card.deckid, stat: "attack", stages });
  result.logEntries.push({
    type: "ability", actorDeckid: card.deckid, sound: stages > 0 ? "stat_up" : "stat_down",
    message: card.character.name + "'s Boredom set Attack to " + (card.statStages.attack + stages) + "!",
  });
}

function handleOnSwitchIn(
  card: BattleCard,
  abilityId: string,
  allActiveCards: BattleCard[],
  result: AbilityEffectResult,
  round: number
) {
  switch (abilityId) {
    case "hailstorm":
      result.triggered = true;
      result.weather = blizzard(card, round);
      result.logEntries.push({
        type: "ability", actorDeckid: card.deckid, weatherUpdate: result.weather,
        message: card.character.name + "'s Hailstorm summoned a Blizzard!",
      });
      break;
    case "boredom":
      boredomChange(card, -3 - card.statStages.attack, result);
      break;
    case "shadow_swap": {
      // Pick the fighter first so a fighter with two abilities doesn't get twice the odds.
      const eligible = allActiveCards
        .filter(other => other.player !== card.player && other.currentHP > 0)
        .map(other => ({ other, ids: getCardAbilityIds(other).filter(id => id !== "shadow_swap") }))
        .filter(({ ids }) => ids.length > 0);
      if (!eligible.length) return;
      const { other, ids } = eligible[Math.floor(Math.random() * eligible.length)];
      const id = ids[Math.floor(Math.random() * ids.length)];
      const source = other.copiedAbility ?? Object.values(other.character.abilities)
        .find(ability => resolveAbilityId(ability) === id);
      const definition = getAbilityDefinition(id);
      card.copiedAbility = {
        id, name: source?.name || definition?.name || id,
        description: source?.description || definition?.description || "",
      };
      result.triggered = true;
      result.logEntries.push({
        type: "ability", actorDeckid: card.deckid, targetDeckids: [other.deckid],
        message: `Shadow Swap! ${card.character.name} copied ${other.character.name}'s ${card.copiedAbility.name}!`,
        delay: 1750,
      });
      handleOnSwitchIn(card, id, allActiveCards, result, round);
      break;
    }
    case "intimidate": {
      const enemies = allActiveCards.filter(
        (c) => c.player !== card.player && c.currentHP > 0
      );
      if (enemies.length === 0) return;

      const frame = result.logEntries.length;
      const affectedTargets: BattleCard[] = [];
      for (const enemy of enemies) {
        if (enemy.substituteHP) continue;
        // Pokémon Emerald: Clear Body, White Smoke, and Hyper Cutter block Intimidate
        if (
          hasCardAbility(enemy, "clear_body") ||
          hasCardAbility(enemy, "white_smoke") ||
          hasCardAbility(enemy, "hyper_cutter")
        ) {
          result.triggered = true;
          result.logEntries.push({
            type: "ability",
            message: `${enemy.character.name}'s ability prevented Intimidate!`,
            actorDeckid: enemy.deckid,
            sound: "ability",
            delay: 1000,
          });
          continue;
        }

        affectedTargets.push(enemy);
        result.statStageChanges.push({
          frame,
          deckid: enemy.deckid,
          stat: "attack",
          stages: -1,
        });
      }

      if (affectedTargets.length > 0) {
        result.triggered = true;
        result.logEntries.splice(frame, 0, {
          type: "ability",
          message: `${card.character.name}'s Intimidate cut opposing Attack!`,
          actorDeckid: card.deckid,
          targetDeckids: affectedTargets.map((e) => e.deckid),
          sound: "stat_down",
          delay: 1150,
        });
      }
      break;
    }
  }
}

function handleImmunity(
  defender: BattleCard,
  abilityId: string,
  move: Move,
  result: AbilityEffectResult
) {
  switch (abilityId) {
    case "water_absorb": {
      if (move.element === "water") {
        const heal = Math.max(1, Math.floor(defender.maxHP / 4));
        result.triggered = true;
        result.prevented = true;
        result.hpChanges.push({ deckid: defender.deckid, delta: heal });
        result.logEntries.push({
          type: "ability",
          message: `${defender.character.name}'s Water Absorb restored HP!`,
          actorDeckid: defender.deckid,
        });
      }
      break;
    }

    case "volt_absorb": {
      if (move.element === "lightning") {
        const heal = Math.max(1, Math.floor(defender.maxHP / 4));
        result.triggered = true;
        result.prevented = true;
        result.hpChanges.push({ deckid: defender.deckid, delta: heal });
        result.logEntries.push({
          type: "ability",
          message: `${defender.character.name}'s Volt Absorb restored HP!`,
          actorDeckid: defender.deckid,
        });
      }
      break;
    }

    case "flash_fire": {
      if (move.element === "fire") {
        result.triggered = true;
        result.prevented = true;
        result.flags.push({ deckid: defender.deckid, flashFireActive: true });
        result.logEntries.push({
          type: "ability",
          message: `${defender.character.name}'s Flash Fire powered up its Fire moves!`,
          actorDeckid: defender.deckid,
        });
      }
      break;
    }

    case "levitate": {
      if (move.element === "physical_force") {
        result.triggered = true;
        result.prevented = true;
        result.logEntries.push({
          type: "ability",
          message: `${defender.character.name} avoided the attack with Levitate!`,
          actorDeckid: defender.deckid,
        });
      }
      break;
    }
  }
}

function handleMovePrevented(
  defender: BattleCard,
  abilityId: string,
  move: Move,
  result: AbilityEffectResult
) {
  switch (abilityId) {
    case "damp": {
      if (move.name.toLowerCase().includes("explosion")) {
        result.triggered = true;
        result.prevented = true;
        result.logEntries.push({
          type: "ability",
          message: `${defender.character.name}'s Damp prevented ${move.name}!`,
          actorDeckid: defender.deckid,
        });
      }
      break;
    }
  }
}

function handleOnContact(
  defender: BattleCard,
  attacker: BattleCard,
  abilityId: string,
  result: AbilityEffectResult
) {
  if (attacker.currentHP <= 0) return;

  switch (abilityId) {
    case "static": {
      if (attacker.status === null && Math.random() < 0.3) {
        result.triggered = true;
        result.statusChanges.push({ deckid: attacker.deckid, status: "paralysis" });
        result.logEntries.push({
          type: "ability",
          message: `${attacker.character.name} was paralyzed by ${defender.character.name}'s Static!`,
          actorDeckid: defender.deckid,
          targetDeckids: [attacker.deckid],
        });
      }
      break;
    }

    case "flame_body": {
      if (attacker.status === null && Math.random() < 0.3) {
        result.triggered = true;
        result.statusChanges.push({ deckid: attacker.deckid, status: "burn" });
        result.logEntries.push({
          type: "ability",
          message: `${attacker.character.name} was burned by ${defender.character.name}'s Flame Body!`,
          actorDeckid: defender.deckid,
          targetDeckids: [attacker.deckid],
        });
      }
      break;
    }

    case "poison_point": {
      if (attacker.status === null && Math.random() < 0.3) {
        result.triggered = true;
        result.statusChanges.push({ deckid: attacker.deckid, status: "poison" });
        result.logEntries.push({
          type: "ability",
          message: `${attacker.character.name} was poisoned by ${defender.character.name}'s Poison Point!`,
          actorDeckid: defender.deckid,
          targetDeckids: [attacker.deckid],
        });
      }
      break;
    }

    case "rough_body":
    case "rough_skin": {
      const body = abilityId === "rough_body";
      const recoil = Math.max(1, Math.floor(attacker.maxHP / (body ? 8 : 16)));
      result.triggered = true;
      result.hpChanges.push({ deckid: attacker.deckid, delta: -recoil });
      result.logEntries.push({
        type: "ability",
        message: `${attacker.character.name} was hurt by ${defender.character.name}'s ${body ? "Rough Body" : "Rough Skin"}!`,
        actorDeckid: defender.deckid,
        targetDeckids: [attacker.deckid],
      });
      break;
    }
  }
}

function handleOnDamageTaken(
  defender: BattleCard,
  abilityId: string,
  result: AbilityEffectResult
) {
  switch (abilityId) {
    case "sun_breathing": {
      if (defender.currentHP > 0 && defender.currentHP <= defender.maxHP * 0.5) {
        result.triggered = true;
        result.statStageChanges.push({
          frame: result.logEntries.length,
          deckid: defender.deckid,
          stat: "attack",
          stages: 1,
        });
        result.logEntries.push({
          type: "ability",
          message: `${defender.character.name}'s Sun Breathing boosted its Attack!`,
          actorDeckid: defender.deckid,
        });
      }
      break;
    }
  }
}

const gearStats = [
  ["attack", "Attack"], ["defense", "Defense"],
  ["spAttack", "Special Attack"], ["spDefense", "Special Defense"],
  ["speed", "Speed"], ["accuracy", "Accuracy"], ["evasiveness", "Evasion"],
] as const;

function handleOnTurnEnd(
  card: BattleCard,
  abilityId: string,
  result: AbilityEffectResult,
  round?: number
) {
  switch (abilityId) {
    case "boredom":
      if (card.statStages.attack < 2) boredomChange(card, 1, result);
      break;
    case "gear_change": {
      const count = card.gearChangeCount ?? 0;
      if (!round || round % 3 !== 0 || count >= 5) break;
      const eligible = gearStats.filter(([stat]) => card.statStages[stat] < MAX_STAGE);
      if (!eligible.length) break;
      const [stat, label] = eligible[Math.floor(Math.random() * eligible.length)];
      card.gearChangeCount = count + 1;
      result.triggered = true;
      result.statStageChanges.push({ frame: result.logEntries.length, deckid: card.deckid, stat, stages: 1 });
      result.logEntries.push({
        type: "ability", actorDeckid: card.deckid, sound: "stat_up", delay: 1600,
        message: `${card.character.name}'s Gear Change raised ${label} by 1 stage! (${count + 1}/5)`,
      });
      break;
    }
    case "chakra_restore": {
      if (!round || round % 5 !== 0) break;
      const stats = ["attack", "defense", "spAttack", "spDefense", "speed", "accuracy"] as const;
      const changed = stats.filter(stat => card.statStages[stat]);
      if (!changed.length) break;
      for (const stat of changed) {
        result.statStageChanges.push({ frame: result.logEntries.length, deckid: card.deckid, stat, stages: -card.statStages[stat] });
      }
      result.triggered = true;
      result.logEntries.push({
        type: "ability",
        actorDeckid: card.deckid,
        message: `${card.character.name}'s Chakra Restore reset stat changes except evasion!`,
        delay: 1600,
      });
      break;
    }
    case "speed_boost": {
      result.triggered = true;
      result.statStageChanges.push({ frame: result.logEntries.length, deckid: card.deckid, stat: "speed", stages: 1 });
      result.logEntries.push({
        type: "ability",
        message: `${card.character.name}'s Speed Boost raised its Speed!`,
        actorDeckid: card.deckid,
      });
      break;
    }

    case "ackerman_instincts": {
      result.triggered = true;
      result.statStageChanges.push({ frame: result.logEntries.length, deckid: card.deckid, stat: "attack", stages: 1 });
      result.logEntries.push({
        type: "ability",
        message: `${card.character.name}'s Ackerman Instincts raised its Attack!`,
        actorDeckid: card.deckid,
      });
      break;
    }

    case "shed_skin": {
      if (card.status !== null && Math.random() < 0.33) {
        result.triggered = true;
        result.statusChanges.push({ deckid: card.deckid, status: null });
        result.logEntries.push({
          type: "ability",
          message: `${card.character.name} shed its skin and cured its status!`,
          actorDeckid: card.deckid,
        });
      }
      break;
    }

    case "rain_dish": {
      if (card.currentHP < card.maxHP) {
        const heal = Math.max(1, Math.floor(card.maxHP / 16));
        result.triggered = true;
        result.hpChanges.push({ deckid: card.deckid, delta: heal });
        result.logEntries.push({
          type: "ability",
          message: `${card.character.name} restored HP with Rain Dish!`,
          actorDeckid: card.deckid,
        });
      }
      break;
    }

    case "regeneration": {
      if (card.currentHP < card.maxHP) {
        const heal = Math.min(card.maxHP - card.currentHP, Math.max(1, Math.floor(card.maxHP / 20)));
        result.triggered = true;
        result.hpChanges.push({ deckid: card.deckid, delta: heal });
        result.logEntries.push({
          type: "ability",
          message: `${card.character.name}'s Regeneration restored ${heal} HP!`,
          actorDeckid: card.deckid,
        });
      }
      break;
    }
  }
}

function handleOnFaint(
  attacker: BattleCard,
  abilityId: string,
  result: AbilityEffectResult
) {
  switch (abilityId) {
    case "moxie": {
      if (attacker.currentHP > 0) {
        result.triggered = true;
        result.statStageChanges.push({
          frame: result.logEntries.length,
          deckid: attacker.deckid,
          stat: "attack",
          stages: 1,
        });
        result.logEntries.push({
          type: "ability",
          message: `${attacker.character.name}'s Moxie raised its Attack!`,
          actorDeckid: attacker.deckid,
        });
      }
      break;
    }
  }
}

/**
 * Applies an AbilityEffectResult to the active decks in place and returns log entries.
 */
export function applyAbilityResult(
  result: AbilityEffectResult,
  allDecks: BattleCard[]
): BattleLogEntry[] {
  const hpUpdates: { deckid: string; currentHP: number }[] = [];

  for (const hpChange of result.hpChanges) {
    const card = allDecks.find((c) => c.deckid === hpChange.deckid);
    if (!card) continue;
    card.currentHP = Math.max(0, Math.min(card.maxHP, card.currentHP + hpChange.delta));
    card.currentStats.hp = card.currentHP;
    hpUpdates.push({ deckid: card.deckid, currentHP: card.currentHP });
  }

  const logs: BattleLogEntry[] = result.logEntries.map((entry, idx) => ({
    ...entry,
    delay: entry.delay ?? 1150,
    sound: entry.sound ?? "ability",
    ...(idx === 0 && hpUpdates.length > 0 ? { hpUpdates } : {}),
  }));

  for (const sc of result.statStageChanges) {
    const card = allDecks.find((c) => c.deckid === sc.deckid);
    if (!card) continue;
    const stageRes = applyStatStage(card.statStages, sc.stat, sc.stages);
    card.statStages = stageRes.stages;
    card.currentStats = recalcCurrentStats(card);
    if (stageRes.actualChange) {
      (logs[sc.frame].stageUpdates ??= []).push({
        deckid: sc.deckid, stat: sc.stat, delta: stageRes.actualChange,
      });
    }
    if (stageRes.atLimit === "max") {
      logs.push({
        type: "effect",
        message: `${card.character.name}'s ${sc.stat} won't go any higher!`,
        targetDeckids: [card.deckid],
      });
    } else if (stageRes.atLimit === "min") {
      logs.push({
        type: "effect",
        message: `${card.character.name}'s ${sc.stat} won't go any lower!`,
        targetDeckids: [card.deckid],
      });
    }
  }

  for (const statusChange of result.statusChanges) {
    const card = allDecks.find((c) => c.deckid === statusChange.deckid);
    if (!card) continue;
    card.status = statusChange.status;
    if (!card.status) card.sleepTurns = 0;
    if (logs.length) logs[logs.length - 1].statusUpdate = statusChange;
    card.currentStats = recalcCurrentStats(card);
  }

  for (const flag of result.flags) {
    const card = allDecks.find((c) => c.deckid === flag.deckid);
    if (!card) continue;
    if (flag.flashFireActive !== undefined) {
      card.flashFireActive = flag.flashFireActive;
    }
  }

  return logs;
}

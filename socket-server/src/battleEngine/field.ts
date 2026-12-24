import type { BattleCard, BattleField, BattleLogEntry, PlayerType } from "../types";
import { applyStatStage, recalcCurrentStats } from "./statStages";

export function blizzard(actor: BattleCard, round: number, duration = 3): NonNullable<BattleField["weather"]> {
  return { kind: "blizzard", owner: actor.player, caster: actor.deckid, until: round + duration - 1 };
}

function fieldDamage(card: BattleCard, source: string, divisor: number, log: BattleLogEntry[]) {
  const loss = Math.min(card.currentHP, Math.max(1, Math.floor(card.maxHP / divisor)));
  card.currentHP -= loss;
  card.currentStats.hp = card.currentHP;
  log.push({
    type: "effect", sound: "status", targetDeckids: [card.deckid],
    message: card.character.name + " lost " + loss + " HP to " + source + "!",
    hailHit: source === "Blizzard" ? card.deckid : undefined,
    hpUpdates: [{ deckid: card.deckid, currentHP: card.currentHP }],
  });
  if (!card.currentHP) {
    card.crystalClone = false;
    card.substituteHP = 0;
    log.push({ type: "faint", sound: "faint", targetDeckids: [card.deckid],
      message: card.character.name + " fainted!" });
  }
}

export function applyEntryHazards(card: BattleCard, field: BattleField | undefined, log: BattleLogEntry[]) {
  if (!field?.lotusUntil[card.player] || !card.currentHP) return;
  fieldDamage(card, "Frozen Lotuses", 8, log);
  if (!card.currentHP) return;
  const change = applyStatStage(card.statStages, "speed", -1);
  card.statStages = change.stages;
  card.currentStats = recalcCurrentStats(card);
  if (change.actualChange) log.push({ type: "effect", sound: "stat_down",
    stageUpdates: [{ deckid: card.deckid, stat: "speed", delta: change.actualChange }],
    targetDeckids: [card.deckid], message: card.character.name + "'s Speed fell (-1)!" });
}

export function tickField(field: BattleField, round: number, active: BattleCard[], log: BattleLogEntry[]) {
  const weather = field.weather;
  if (weather?.kind === "blizzard") {
    for (const card of active) {
      if (card.player !== weather.owner && card.currentHP > 0) fieldDamage(card, "Blizzard", 16, log);
    }
    if (round >= weather.until) {
      delete field.weather;
      log.push({ type: "effect", weatherUpdate: null, message: "The Blizzard subsided." });
    }
  }
  for (const side of Object.keys(field.lotusUntil) as PlayerType[]) {
    if (round >= field.lotusUntil[side]!) {
      delete field.lotusUntil[side];
      log.push({ type: "effect", lotusExpired: side, message: "Frozen Lotuses faded from " + side + "'s side." });
    }
  }
}

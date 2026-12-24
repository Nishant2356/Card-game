import { blizzard } from "./field";
import type { BattleField, BattleCard, BattleLogEntry, Move, SelectedMove } from "../types";
import { createDefaultStatStages, recalcCurrentStats } from "./statStages";

const ABSORPTION = 6;
const SHADOW_EXTRACTION = 21;
const SUBSTITUTE = 29;
const FROZEN_LOTUSES = 35;
export const ARCTIC_EXECUTION = 36;
const CRYSTAL_CLONE = 37;
const FROZEN_HEAVEN = 38;
export const SERIOUS_PUNCH = 39;
export const CONSECUTIVE_PUNCHES = 40;
export const TABLE_FLIP = 41;

export const PRAYER_OF_PROTECTION = 44;
export const STONE_REPRISAL = 45;
export const REPETITIVE_ACTION = 46;
export const ARCS_OF_JUSTICE = 47;
export const VOLCANIC_ROCK = 48;
export const BLACK_FLASH = 49;

// Deliberately scoped to one turn. Only direct HP loss counts toward a counter.
export class TurnEffects {
  guards = new Set<BattleCard>();
  private physical = new Map<BattleCard, { source: BattleCard; damage: number }>();

  record(target: BattleCard, source: BattleCard, damage: number) {
    if (source.player === target.player || damage <= 0) return;
    this.physical.set(target, { source, damage: damage + (this.physical.get(target)?.damage ?? 0) });
  }

  reprisal(actor: BattleCard, enemies: BattleCard[]) {
    const hit = this.physical.get(actor);
    if (!hit || hit.source.currentHP <= 0 || !enemies.slice(0, 2).includes(hit.source)) return;
    return { source: hit.source, damage: Math.min(150, hit.damage * 2) };
  }

  leave(actor: BattleCard) {
    this.guards.delete(actor);
    this.physical.delete(actor);
  }
}

export function needsNeutralAttack(move: Move, attack = 0) {
  return move.id === SERIOUS_PUNCH && attack < 0;
}

export function cloneActive(move: Move, active?: boolean) {
  return move.id === CRYSTAL_CLONE && !!active;
}

export function actionCost(move: Move, maxHP: number) {
  return move.id === REPETITIVE_ACTION ? Math.max(1, Math.floor(maxHP * 15 / 100)) : 0;
}

export function hpMoveFailure(move: Move, hp: number, maxHP: number, substituteHP = 0) {
  if (move.id === REPETITIVE_ACTION && hp <= actionCost(move, maxHP)) return "Not enough HP for Repetitive Action!";
  return substituteFailure(move, hp, maxHP, substituteHP);
}

export function substituteFailure(move: Move, hp: number, maxHP: number, substituteHP = 0) {
  if (move.id !== SUBSTITUTE) return;
  if (substituteHP > 0) return "A substitute is already active.";
  if (hp <= substituteCost(maxHP)) return "Not enough HP to create a substitute.";
}

function substituteCost(maxHP: number) {
  return Math.max(1, Math.floor(maxHP / 4));
}

export function isException(move: Move) {
  return move.category?.toUpperCase() === "EXCEPTION" || !!move.categories?.includes("exception");
}

export function targetsFaintedFighter(move: Move) {
  return isException(move) && move.id === SHADOW_EXTRACTION;
}

type Teams = Record<BattleCard["player"], BattleCard[]>;

type Handler = (actor: BattleCard, teams: Teams, targets: SelectedMove["targets"], move: Move, field: BattleField, round: number, turn: TurnEffects) => BattleLogEntry;

const shadowExtraction: Handler = (actor, teams, targets, move) => {
  const ref = targets?.length === 1 ? targets[0] : undefined;
  const target = ref && (ref.player === "Player 1" || ref.player === "Player 2")
    ? teams[ref.player][ref.targetIndex]
    : undefined;
  if (!target || target === actor || target.deckid !== ref?.deckid || target.currentHP !== 0) {
    return { type: "miss", sound: "miss", message: "Shadow Extraction needs one fainted fighter." };
  }
  if (Math.random() * 100 >= move.accuracy) {
    return { type: "miss", sound: "miss", message: "Shadow Extraction failed!" };
  }
  actor.lockedMoveIds = [...(actor.lockedMoveIds ?? []), SHADOW_EXTRACTION];
  target.currentHP = Math.max(1, Math.floor(target.maxHP * 30 / 100));
  target.crystalClone = false;
  target.status = null;
  target.substituteHP = 0;
  target.sleepTurns = 0;
  target.hasFlinched = false;
  target.flashFireActive = false;
  target.statStages = createDefaultStatStages();
  target.activeDurationEffects = [];
  target.currentStats = recalcCurrentStats(target);
  return {
    type: "effect", sound: "stat_up", targetDeckids: [target.deckid],
    message: target.character.name + " revived with " + target.currentHP + " HP!",
    statusUpdate: { deckid: target.deckid, status: null },
    hpUpdates: [{ deckid: target.deckid, currentHP: target.currentHP }],
  };
};

const substitute: Handler = (actor, _teams, _targets, move) => {
  const failure = substituteFailure(move, actor.currentHP, actor.maxHP, actor.substituteHP);
  if (failure) return { type: "miss", sound: "miss", message: failure };
  const cost = substituteCost(actor.maxHP);
  actor.currentHP -= cost;
  actor.currentStats.hp = actor.currentHP;
  actor.substituteHP = cost;
  return {
    type: "effect", sound: "stat_up", actorDeckid: actor.deckid,
    message: actor.character.name + " spent " + cost + " HP to create a substitute!",
    hpUpdates: [{ deckid: actor.deckid, currentHP: actor.currentHP }],
    substituteUpdate: { deckid: actor.deckid, hp: cost },
  };
};

const frozenLotuses: Handler = (actor, _teams, _targets, move, field, round) => {
  const enemy = actor.player === "Player 1" ? "Player 2" : "Player 1";
  // Swaps already resolved this round, so count four upcoming switch windows.
  field.lotusUntil[enemy] = round + (move.duration ?? 4);
  return { type: "effect", sound: "status", message: "Frozen Lotuses covered the opposing side!" };
};

const crystalClone: Handler = actor => {
  if (actor.crystalClone) return { type: "miss", message: "A Crystal Clone is already waiting!" };
  actor.crystalClone = true;
  return { type: "effect", actorDeckid: actor.deckid, sound: "stat_up",
    message: actor.character.name + " summoned a Crystal Clone!" };
};

const frozenHeaven: Handler = (actor, _teams, _targets, move, field, round) => {
  field.weather = blizzard(actor, round, move.duration ?? 3);
  return { type: "effect", sound: "status", weatherUpdate: field.weather, message: actor.character.name + " summoned a Blizzard!" };
};

const handlers = new Map<number, Handler>([
  [PRAYER_OF_PROTECTION, (actor, _teams, _targets, _move, _field, _round, turn) => {
    turn.guards.add(actor);
    return { type: "effect", actorDeckid: actor.deckid, sound: "status",
      message: actor.character.name + " is protecting their ally this turn!" };
  }],
  [SHADOW_EXTRACTION, shadowExtraction], [SUBSTITUTE, substitute],
  [FROZEN_LOTUSES, frozenLotuses], [CRYSTAL_CLONE, crystalClone], [FROZEN_HEAVEN, frozenHeaven],
]);

// Damaging exceptions share normal accuracy, contact, substitute and KO processing.
export function damageException(move: Move) {
  if (isException(move) && move.id === ABSORPTION) return absorbDamage;
}

function absorbDamage(actor: BattleCard, damageDealt: number, log: BattleLogEntry[]) {
  const healed = Math.min(actor.maxHP - actor.currentHP, Math.ceil(damageDealt / 2));
  if (healed <= 0 || actor.currentHP <= 0) return;
  actor.currentHP += healed;
  actor.currentStats.hp = actor.currentHP;
  log.push({
    type: "effect", actorDeckid: actor.deckid, sound: "stat_up", delay: 1050,
    message: actor.character.name + " drained " + healed + " HP!",
    hpUpdates: [{ deckid: actor.deckid, currentHP: actor.currentHP }],
  });
}

export function canUseException(actor: BattleCard, move: Move) {
  const equipped = actor.character.selectedMoves;
  return actor.character.movePool?.some(m => m.id === move.id) &&
    (!equipped?.length || equipped.some(m => m.id === move.id));
}

export function executeException(actor: BattleCard, teams: Teams, selection: SelectedMove, field: BattleField, round: number, turn: TurnEffects): BattleLogEntry {
  const id = selection.move.id;
  const handler = typeof id === "number" && handlers.get(id);
  if (!handler) return { type: "miss", message: "This special move has no handler." };
  return handler(actor, teams, selection.targets, selection.move, field, round, turn);
}

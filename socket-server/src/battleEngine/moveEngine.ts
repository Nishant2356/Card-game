import type { BattleCard, BattleLogEntry, Move, SelectedMove } from "../types";
import { createDefaultStatStages, recalcCurrentStats } from "./statStages";

const SHADOW_EXTRACTION = 21;
const SUBSTITUTE = 29;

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

type Handler = (actor: BattleCard, teams: Teams, targets: SelectedMove["targets"], move: Move) => BattleLogEntry;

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

const handlers = new Map<number, Handler>([[SHADOW_EXTRACTION, shadowExtraction], [SUBSTITUTE, substitute]]);

export function executeException(actor: BattleCard, teams: Teams, selection: SelectedMove): BattleLogEntry {
  const id = selection.move.id;
  const handler = typeof id === "number" && handlers.get(id);
  if (!handler) return { type: "miss", message: "This special move has no handler." };
  const pool = actor.character.movePool ?? [];
  const equipped = actor.character.selectedMoves;
  if (!pool.some(m => m.id === id) || (equipped?.length && !equipped.some(m => m.id === id))) {
    return { type: "miss", message: "This fighter cannot use that move." };
  }
  return handler(actor, teams, selection.targets, selection.move);
}

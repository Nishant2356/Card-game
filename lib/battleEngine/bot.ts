import type { Character, Deck, GameState, Move, SelectedMove, TargetDetails } from "../../app/types";
import { needsNeutralAttack, cloneActive, replacementSlots, substituteFailure, targetsFaintedFighter } from "./engine";

function sample<T>(items: T[], count: number): T[] {
  const pool = [...items];
  const result: T[] = [];
  while (pool.length && result.length < count) {
    result.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
  }
  return result;
}

export function createBotTeam(roster: Character[]) {
  const fighters = sample(roster.filter(c => c.movePool.length > 0), 4);
  if (fighters.length < 4) throw new Error("Solo play requires four fighters with moves.");
  return {
    player: "Player 2" as const,
    characters: fighters.map(({ id, name, movePool }) => ({
      id, name, moves: sample(movePool, 4).map(({ id, name }) => ({ id, name })),
    })),
  };
}

const alive = (card: Deck) => card.currentStats.hp > 0;

export function botReplacements(deck: Deck[]) {
  return sample(deck.slice(2).filter(alive), replacementSlots(deck).length).map(c => c.deckid);
}

export function switchAction(deck: Deck[], activeIndex: number, benchIndex: number): SelectedMove {
  const actor = deck[activeIndex];
  const reserve = deck[benchIndex + 2];
  return {
    deckid: actor.deckid, player: actor.player, moveMaker: actor.character, targets: [],
    actionType: "swap",
    swapTarget: { activeIndex, benchIndex, benchDeckid: reserve.deckid, benchCharacterName: reserve.character.name },
    move: {
      id: "swap", name: "Switch → " + reserve.character.name, element: "normal",
      category: "STATUS", moveType: "special", power: 0, accuracy: 0, priority: 6,
      target: "SELF", contact: false, effects: [], healAmount: 0, duration: 0,
      relatedCharacters: [], createdAt: "", updatedAt: "",
    },
  };
}

function target(card: Deck, targetIndex: number): TargetDetails {
  return { player: card.player, deckid: card.deckid, character: card.character, targetIndex };
}

export function botActions({ player1Deck, player2Deck: team }: GameState): SelectedMove[] {
  const actions: SelectedMove[] = [];
  const reserves = team.slice(2).filter(alive);
  const enemies = player1Deck.slice(0, 2).flatMap((c, i) => alive(c) ? [target(c, i)] : []);
  const fallen = [team, player1Deck].flatMap(deck =>
    deck.flatMap((c, i) => alive(c) ? [] : [target(c, i)]));

  team.slice(0, 2).forEach((actor, i) => {
    if (!alive(actor)) return;
    const cooldowns = (actor as Deck & { moveCooldowns?: Record<string, number> }).moveCooldowns;
    const moves: Move[] = actor.character.selectedMoves.length
      ? actor.character.selectedMoves : actor.character.movePool.slice(0, 4);
    const legal = moves.filter(move => !actor.lockedMoveIds?.includes(move.id) && !cooldowns?.[move.name] &&
      !needsNeutralAttack(move, actor.statStages?.attack) && !cloneActive(move, actor.crystalClone) && !substituteFailure(move, actor.currentStats.hp, actor.maxHP, actor.substituteHP) &&
      (!targetsFaintedFighter(move) || fallen.length > 0));
    // One voluntary switch at most per round. A switch uses this fighter's action.
    if (reserves.length && !actions.some(a => a.actionType === "swap") &&
        (!legal.length || Math.random() < 0.1)) {
      const [reserve] = sample(reserves, 1);
      actions.push(switchAction(team, i, team.indexOf(reserve) - 2));
      return;
    }
    const [move] = sample(legal, 1);
    if (!move) return;
    let targets: TargetDetails[];
    if (targetsFaintedFighter(move)) {
      targets = sample(fallen, 1);
    } else {
      switch (move.targetTypes?.[0] ?? move.target?.toLowerCase()) {
        case "self": targets = [target(actor, i)]; break;
        case "double": targets = enemies; break;
        case "all":
          targets = [...enemies];
          if (team[1-i] && alive(team[1-i])) targets.push(target(team[1-i], 1-i));
          break;
        case "select": targets = sample(enemies, 1 + Math.floor(Math.random() * enemies.length)); break;
        default: targets = sample(enemies, 1);
      }
    }
    if (targets.length) actions.push({
      deckid: actor.deckid, player: actor.player, moveMaker: actor.character, move, targets,
    });
  });
  return actions;
}

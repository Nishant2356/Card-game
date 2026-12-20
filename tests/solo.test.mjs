import test from "node:test";
import assert from "node:assert/strict";
import { createBotTeam, botActions, botReplacements } from "../lib/battleEngine/bot.ts";
import { processTurn, replaceFainted, triggerBattleStartSwitchIns } from "../lib/battleEngine/engine.ts";
import { getLocalCharacters } from "../lib/localDb.ts";

const roster = getLocalCharacters();
function team(player) {
  const squad = createBotTeam(roster);
  assert.equal(new Set(squad.characters.map(c => c.id)).size, 4);
  return squad.characters.map(({ id, moves }) => {
    const fighter = roster.find(c => c.id === id);
    const selectedMoves = moves.map(m => fighter.movePool.find(entry => entry.id === m.id));
    assert.equal(new Set(selectedMoves).size, Math.min(4, fighter.movePool.length));
    assert.ok(selectedMoves.every(Boolean));
    return { player, deckid: player + id, maxHP: fighter.stats.hp, currentStats: fighter.stats,
      character: { ...fighter, selectedMoves } };
  });
}

test("bot switches voluntarily and skips unavailable moves and fainted targets", t => {
  const player1Deck = team("Player 1");
  const player2Deck = team("Player 2");
  const state = { player1Deck, player2Deck };
  const [actor, partner] = player2Deck;
  const moves = roster.flatMap(c => c.movePool);
  const revive = moves.find(m => m.id === 21);
  const spread = moves.find(m => m.id === 1);
  const self = moves.find(m => m.id === 23);
  actor.character.selectedMoves = [revive, self, spread];
  actor.moveCooldowns = { [self.name]: 1 };
  partner.character.selectedMoves = [self];
  let roll = 0.2;
  t.mock.method(Math, "random", () => roll);
  const actions = botActions(state);
  assert.equal(actions[0].move.id, spread.id);
  assert.deepEqual(actions[0].targets.map(t => t.targetIndex), [0, 1]);
  assert.equal(actions[1].targets[0].deckid, partner.deckid);
  player1Deck[0].currentStats = { hp: 0 };
  actor.lockedMoveIds = [revive.id];
  assert.equal(botActions(state)[0].move.id, spread.id);
  actor.character.selectedMoves = [spread];
  assert.deepEqual(botActions(state)[0].targets.map(t => t.targetIndex), [1]);
  roll = 0;
  const swaps = botActions(state).filter(a => a.actionType === "swap");
  assert.equal(swaps.length, 1);
  assert.equal(swaps[0].swapTarget.benchDeckid, player2Deck[2].deckid);
});

test("random squads play complete solo battles with replacements", t => {
  let seed = 324;
  t.mock.method(Math, "random", () => (seed = seed * 16807 % 2147483647) / 2147483647);
  let replacements = 0;
  for (let game = 0; game < 12; game++) {
    let { newState: state } = triggerBattleStartSwitchIns({
      player1Deck: team("Player 1"), player2Deck: team("Player 2"), round: 1,
    });
    while (state.phase !== "GAME_OVER" && state.round <= 150) {
      const bot = botActions(state);
      const rival = botActions({ player1Deck: state.player2Deck, player2Deck: state.player1Deck });
      state = processTurn(state, [...rival, ...bot]).newState;
      while (state.phase === "REPLACING") {
        const ids = botReplacements(state.player2Deck);
        replacements += ids.length;
        state = replaceFainted(state, botReplacements(state.player1Deck), ids).newState;
      }
    }
    assert.equal(state.phase, "GAME_OVER");
  }
  assert.ok(replacements > 0);
});

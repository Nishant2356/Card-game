import assert from "node:assert/strict";
import test from "node:test";
import { calculateDamage } from "../socket-server/src/battleEngine/damage.ts";
import { ensureBattleCard, processTurn, replaceFainted, replacementSlots, triggerBattleStartSwitchIns } from "../socket-server/src/battleEngine/engine.ts";
import { applyStatStage, battleStats, getStatValue, hitChance, recalcCurrentStats } from "../socket-server/src/battleEngine/statStages.ts";
import { getLocalCharacters, getRosterCharacters, readBackupDb } from "../lib/localDb.ts";
import { strikeCue } from "../lib/battleEngine/shardStrike.ts";

function fighter(player, hp = 200) {
  const stats = { hp: 200, attack: 100, defense: 100, speed: 100, spAttack: 150, spDefense: 100 };
  return ensureBattleCard({
    player, deckid: player, currentHP: hp, maxHP: 200,
    character: { name: player, stats, abilities: [] },
  });
}

const move = { name: "Test", category: "DAMAGE", power: 70, accuracy: 100, moveType: "physical" };

test("roster shows saved values while battle setup scales each fighter once", () => {
  const roster = getRosterCharacters();
  const fighters = getLocalCharacters();
  for (const saved of readBackupDb().characters) {
    const card = roster.find(c => c.id === saved.id);
    const fighter = fighters.find(c => c.id === saved.id);
    assert.deepEqual(card.stats, saved.stats);
    assert.deepEqual(fighter.stats, battleStats(saved.stats));
    assert.deepEqual(card.theme, saved.theme);
    assert.deepEqual(card.movePool, fighter.movePool);
  }
});

test("Gear Change rolls every third round, skips capped stats and stops after five boosts", t => {
  const character = getLocalCharacters().find(c => c.name === "Monkey D. Luffy");
  const luffy = ensureBattleCard({ character, player: "Player 1", deckid: "luffy", maxHP: 200 });
  const start = { player1Deck: [luffy], player2Deck: [fighter("Player 2")], round: 1 };
  let roll = 0;
  t.mock.method(Math, "random", () => roll);
  const stats = ["attack", "defense", "spAttack", "spDefense", "speed", "accuracy", "evasiveness"];
  for (const [i, stat] of stats.entries()) {
    roll = (i + 0.5) / stats.length;
    const card = processTurn({ ...start, round: 3 }, []).newState.player1Deck[0];
    assert.deepEqual(card.statStages, { ...luffy.statStages, [stat]: 1 });
  }
  let state = start;
  for (let round = 1; round <= 18; round++) {
    const { newState, log } = processTurn(state, []);
    state = JSON.parse(JSON.stringify(newState));
    const count = Math.min(5, Math.floor(round / 3));
    assert.equal(state.player1Deck[0].gearChangeCount, count);
    assert.equal(state.player1Deck[0].statStages.evasiveness, count);
    assert.equal(log.some(e => e.message.includes("Gear Change")), round % 3 === 0 && round <= 15);
  }
  assert.equal(triggerBattleStartSwitchIns(state).newState.player1Deck[0].gearChangeCount, 0);
  for (const stat of stats) luffy.statStages[stat] = 6;
  assert.equal(processTurn({ ...start, round: 3 }, []).newState.player1Deck[0].gearChangeCount, 0);
  luffy.statStages.speed = 5;
  assert.equal(processTurn({ ...start, round: 3 }, []).newState.player1Deck[0].statStages.speed, 6);
  const reserve = { ...fighter("Player 1"), deckid: "reserve" };
  state.player1Deck.push(fighter("Player 1"), reserve);
  for (const [outgoing, incoming] of [[luffy, reserve], [reserve, luffy]]) {
    state = processTurn(state, [{ player: luffy.player, deckid: outgoing.deckid, actionType: "swap",
      swapTarget: { activeIndex: 0, benchIndex: 0, benchDeckid: incoming.deckid } }]).newState;
  }
  assert.equal(state.round, 21);
  const returned = processTurn(state, []).newState.player1Deck[0];
  assert.equal(returned.gearChangeCount, 5);
  assert.equal(returned.statStages.evasiveness, 0);
});

test("Chakra Restore clears boosts and penalties every fifth round only while active", () => {
  const character = getLocalCharacters().find(c => c.name === "Naruto");
  const naruto = ensureBattleCard({ character, player: "Player 1", deckid: "n", maxHP: 200, currentHP: 120 });
  const base = { ...naruto.currentStats };
  naruto.substituteHP = 18;
  Object.assign(naruto.statStages, { attack: 6, defense: -6, spAttack: 2, spDefense: -3,
    speed: 1, accuracy: -1, evasiveness: 2 });
  const start = { player1Deck: [naruto], player2Deck: [fighter("Player 2")], round: 4 };
  const fourth = processTurn(start, []).newState;
  assert.deepEqual(fourth.player1Deck[0].statStages, naruto.statStages);
  const fifth = processTurn(fourth, []);
  const clean = fifth.newState.player1Deck[0];
  assert.deepEqual(clean.statStages, { hp: 0, attack: 0, defense: 0, spAttack: 0, spDefense: 0,
    speed: 0, accuracy: 0, evasiveness: 2 });
  assert.deepEqual(clean.currentStats, base);
  assert.equal(clean.substituteHP, 18);
  const triggers = result => result.log.filter(e => e.message.includes("Chakra Restore")).length;
  assert.equal(triggers(fifth), 1);
  const reset = fifth.log.find(e => e.message.includes("Chakra Restore")).stageUpdates;
  assert.ok(reset.some(u => u.delta > 0) && reset.some(u => u.delta < 0));
  assert.ok(reset.every(u => u.deckid === clean.deckid && u.stat !== "evasiveness"));
  assert.equal(triggers(processTurn({ ...fifth.newState, round: 10 }, [])), 0);
  assert.equal(triggers(processTurn({ ...start, round: 10 }, [])), 1);
  assert.equal(triggers(processTurn({ ...start, round: 5, player1Deck: [
    fighter("Player 1"), { ...fighter("Player 1"), deckid: "ally" }, naruto,
  ] }, [])), 0);
});

test("Substitute pays a quarter, blocks direct effects and discards excess damage", t => {
  t.mock.method(Math, "random", () => 0.5);
  const sub = getLocalCharacters().find(c => c.name === "Naruto").movePool.find(m => m.id === 29);
  const actor = fighter("Player 1"), opponent = fighter("Player 2");
  actor.character.movePool = [sub];
  actor.maxHP = 199;
  const start = { round: 1, player1Deck: [actor], player2Deck: [opponent] };
  const targets = [{ player: actor.player, deckid: actor.deckid, targetIndex: 0 }];
  const cast = { player: actor.player, deckid: actor.deckid, move: sub, targets };
  const attack = { player: opponent.player, deckid: opponent.deckid, targets,
    move: { ...move, effects: [{ type: "BURN", target: "TARGET", chance: 100 }] } };
  actor.currentHP = 49;
  const failed = processTurn(start, [cast]).newState.player1Deck[0];
  assert.equal(failed.currentHP, 49);
  assert.equal(failed.moveCooldowns.Substitute, undefined);
  actor.currentHP = 50;
  assert.equal(processTurn(start, [cast]).newState.player1Deck[0].currentHP, 1);
  actor.currentHP = 199;
  const created = processTurn(start, [cast]).newState;
  assert.equal(created.player1Deck[0].currentHP, 150);
  assert.equal(created.player1Deck[0].substituteHP, 49);
  assert.equal(created.player1Deck[0].moveCooldowns.Substitute, 5);
  const hit = processTurn(JSON.parse(JSON.stringify(created)), [attack]);
  const shield = hit.newState.player1Deck[0].substituteHP;
  assert.ok(shield > 0 && shield < 49);
  assert.equal(hit.newState.player1Deck[0].status, null);
  assert.ok(hit.log.some(e => e.substituteUpdate?.hp === shield && strikeCue(e)));
  const broken = processTurn(hit.newState, [attack]).newState;
  assert.equal(broken.player1Deck[0].substituteHP, 0);
  assert.equal(broken.player1Deck[0].currentHP, 150);
  assert.equal(broken.player1Deck[0].status, null);
  assert.equal(processTurn(broken, [attack]).newState.player1Deck[0].status, "burn");
  const debuff = { ...attack, move: { ...move, power: 0, affectedStats: [{ stat: "attack", stage: -1 }] } };
  const protectedCard = processTurn(created, [debuff]).newState.player1Deck[0];
  assert.equal(protectedCard.statStages.attack, 0);
  assert.equal(protectedCard.substituteHP, 49);
  created.player1Deck[0].moveCooldowns = {};
  created.player1Deck[0].status = "poison";
  const repeat = processTurn(created, [cast]).newState.player1Deck[0];
  assert.equal(repeat.currentHP, 126);
  assert.equal(repeat.substituteHP, 49);
  assert.equal(repeat.moveCooldowns.Substitute, undefined);
  created.player1Deck[0].status = null;
  created.player1Deck[0].character.abilities = [{ id: "regeneration" }];
  const healed = processTurn(created, []).newState.player1Deck[0];
  assert.equal(healed.currentHP, 159);
  assert.equal(healed.substituteHP, 49);
  created.player1Deck.push({ ...actor, deckid: "partner" }, { ...actor, deckid: "reserve" });
  const swapped = processTurn(created, [{ ...cast, actionType: "swap",
    swapTarget: { activeIndex: 0, benchDeckid: "reserve", benchIndex: 0 } }]).newState;
  assert.equal(swapped.player1Deck[2].substituteHP, 0);
});

test("Shadow Swap copies one enemy ability per entry and never removes the original", t => {
  const roster = getLocalCharacters();
  const make = (name, player) => ensureBattleCard({
    character: roster.find(c => c.name === name), deckid: player + name, player, maxHP: 200, currentHP: 150,
  });
  const jin = make("Sung Jinwoo", "Player 1");
  const sukuna = make("Sukuna", "Player 2");
  const gojo = make("Satoru Gojo", "Player 2");
  const start = { player1Deck: [jin, fighter("Player 1"), make("Akaza", "Player 1")],
    player2Deck: [sukuna, gojo], round: 1 };
  let roll = 0.4;
  t.mock.method(Math, "random", () => roll);
  const { newState: first, log } = triggerBattleStartSwitchIns(start);
  assert.equal(first.player1Deck[0].copiedAbility.id, "intimidate");
  assert.equal(first.player2Deck[0].character.abilities[0].id, "intimidate");
  assert.equal(first.player2Deck[1].statStages.attack, -1);
  assert.ok(log.some(e => e.message.includes("copied Sukuna's Intimidate")));
  const swap = state => processTurn(state, [{
    player: jin.player, actionType: "swap", deckid: state.player1Deck[0].deckid,
    swapTarget: { activeIndex: 0, benchIndex: 0, benchDeckid: state.player1Deck[2].deckid },
  }]).newState;
  roll = 0.9;
  const bench = swap(first);
  assert.equal(bench.player1Deck[2].copiedAbility, undefined);
  const back = swap(bench);
  assert.equal(back.player1Deck[0].copiedAbility.id, "limitless");
  assert.equal(jin.character.abilities[0].id, "shadow_swap");

  const replacement = replaceFainted({ round: 2, phase: "REPLACING",
    player1Deck: [{ ...fighter("Player 1", 0), deckid: "fallen" }, start.player1Deck[1], jin],
    player2Deck: [make("Akaza", "Player 2"), fighter("Player 2"), gojo],
  }, [jin.deckid], []).newState;
  const next = processTurn(JSON.parse(JSON.stringify(replacement)), []).newState;
  assert.equal(next.player1Deck[0].copiedAbility.id, "regeneration");
  assert.equal(next.player1Deck[0].currentHP, 160);
  const mirror = triggerBattleStartSwitchIns({ ...start, player2Deck: [make("Sung Jinwoo", "Player 2")] });
  assert.equal(mirror.newState.player1Deck[0].copiedAbility, undefined);
});

test("one shard per connected target, including criticals, with no extra shard for recoil or misses", t => {
  let roll = 0;
  t.mock.method(Math, "random", () => roll);
  const actor = fighter("Player 1");
  const enemies = [fighter("Player 2"), { ...fighter("Player 2"), deckid: "other" }];
  const run = () => processTurn({ round: 1, player1Deck: [actor], player2Deck: enemies }, [{
    player: actor.player, deckid: actor.deckid,
    move: { ...move, accuracy: 90, target: "DOUBLE", effects: [{ type: "RECOIL", target: "SELF", chance: 100 }] },
    targets: enemies.map(({ player, deckid }, targetIndex) => ({ player, deckid, targetIndex })),
  }]).log.map(strikeCue).filter(Boolean);
  for (roll of [0, 0.5]) {
    assert.deepEqual(run(), enemies.map(card => ({
      source: actor.deckid, target: card.deckid, critical: roll === 0,
    })));
  }
  roll = 0.95;
  assert.deepEqual(run(), []);
});

test("special stat toasts show both changes in order, including partial and capped stages", () => {
  const a = fighter("Player 1"), b = fighter("Player 2");
  b.statStages.spDefense = 5;
  const action = {
    player: a.player, deckid: a.deckid,
    targets: [{ player: b.player, deckid: b.deckid, targetIndex: 0 }],
    move: { ...move, category: "STATUS", power: 0, roles: ["support"],
      affectedStats: [{ stat: "spAttack", stage: -2 }, { stat: "spDefense", stage: 2 }] },
  };
  const result = processTurn({ round: 1, player1Deck: [a], player2Deck: [b] }, [action]);
  const effects = result.log.filter(e => e.type === "effect");
  assert.deepEqual(effects.map(e => e.message), [
    "Player 2's Special Attack fell (-2)!",
    "Player 2's Special Defense rose (+1)!",
  ]);
  assert.deepEqual(effects.map(e => e.sound), ["stat_down", "stat_up"]);
  assert.deepEqual(effects.flatMap(e => e.stageUpdates), [
    { deckid: b.deckid, stat: "spAttack", delta: -2 },
    { deckid: b.deckid, stat: "spDefense", delta: 1 },
  ]);
  assert.ok(effects.every(e => e.delay >= 1500 && e.targetDeckids[0] === b.deckid));
  const repeat = processTurn(result.newState, [action]);
  assert.ok(repeat.log.some(e => e.message.includes("Special Defense can't go any higher")));
  assert.ok(!repeat.log.some(e => e.stageUpdates?.some(u => u.stat === "spDefense")));
});

test("level 50 attributes and all thirteen stage ratios", () => {
  const stats = battleStats({ hp: 106, attack: 110, defense: 90, speed: 130, spAttack: 154, spDefense: 90 });
  assert.deepEqual(stats, { hp: 181, attack: 130, defense: 110, speed: 150, spAttack: 174, spDefense: 110 });
  assert.deepEqual(Array.from({ length: 13 }, (_, i) => getStatValue(100, i - 6)),
    [25, 28, 33, 40, 50, 66, 100, 150, 200, 250, 300, 350, 400]);
  const card = fighter("Player 1");
  card.statStages.speed = 5;
  assert.equal(applyStatStage(card.statStages, "speed", 2).actualChange, 1);
  card.status = "paralysis";
  assert.equal(recalcCurrentStats(card).speed, 87);
});

test("70 power at level 50, independent special stages, spread, burn and criticals", () => {
  const a = fighter("Player 1"), b = fighter("Player 2");
  const hit = (crit = false, spread = false, roll = 100) => calculateDamage(a, b, move, crit, spread, roll);
  assert.equal(hit(), 32);
  assert.equal(hit(false, false, 85), 27);
  assert.equal(hit(false, true), 17);
  a.statStages.attack = 1;
  assert.equal(hit(), 48);
  a.statStages.attack = -1;
  b.statStages.defense = 1;
  assert.equal(hit(), 15);
  assert.equal(hit(true), 64);
  assert.equal(calculateDamage(a, b, { ...move, moveType: "special" }, false, false, 100), 48);
  a.status = "burn";
  assert.equal(hit(true), 34);
});

test("drain uses actual HP removed and stops at full HP", () => {
  for (const hp of [150, 199]) {
    const a = fighter("Player 1", hp), b = fighter("Player 2", 10);
    const { newState } = processTurn({ player1Deck: [a], player2Deck: [b], round: 1 }, [{
      deckid: a.deckid, player: a.player, targets: [{ player: b.player, targetIndex: 0, deckid: b.deckid }],
      move: { ...move, effects: [{ type: "HEAL", chance: 100, target: "SELF" }] },
    }]);
    assert.equal(newState.player1Deck[0].currentStats.hp, Math.min(hp + 5, 200));
    assert.equal(newState.player2Deck[0].currentStats.hp, 0);
  }
});

test("every assigned move has a selectable target and resolves with its saved definition", () => {
  for (const character of getLocalCharacters()) {
    for (const attack of character.movePool) {
      const a = ensureBattleCard({ character, player: "Player 1", deckid: "user", maxHP: character.stats.hp });
      const b = fighter("Player 2");
      assert.ok(attack.targetTypes.some(type => ["single", "double", "select", "all", "self"].includes(type)), attack.name);
      const target = attack.targetTypes.includes("self") ? a : b;
      const { newState } = processTurn({ player1Deck: [a], player2Deck: [b], round: 1 }, [{
        deckid: a.deckid, player: a.player, move: attack, targets: [{ player: target.player, targetIndex: 0, deckid: target.deckid }],
      }]);
      for (const card of [...newState.player1Deck, ...newState.player2Deck]) {
        assert.ok(card.currentHP >= 0 && card.currentHP <= card.maxHP);
        assert.equal(card.currentHP, card.currentStats.hp);
      }
    }
  }
});

test("self buffs apply once and a wounded ally receives only its missing HP", () => {
  const a = fighter("Player 1", 150), ally = fighter("Player 1", 193), b = fighter("Player 2");
  ally.deckid = "ally";
  const result = processTurn({ player1Deck: [a, ally], player2Deck: [b], round: 1 }, [{
    deckid: a.deckid, player: a.player, targets: [{ player: b.player, targetIndex: 0, deckid: b.deckid }],
    move: { ...move, roles: ["selfheal", "healpartymember", "selfsupport"], healAmount: 40,
      selfeffects: [{ stat: "speed", stage: 1 }] },
  }]);
  assert.equal(result.newState.player1Deck[0].currentHP, 190);
  assert.equal(result.newState.player1Deck[1].currentHP, 200);
  assert.equal(result.newState.player1Deck[0].currentStats.speed, 150);
  assert.ok(result.log.some(e => e.message.includes("recovered 7 HP")));
});

test("double knockouts require exactly the healthy reserves and do not consume the next turn", () => {
  const team = (player, health) => health.map((hp,i) => ({
    ...fighter(player, hp), deckid: player + i, status: i < 2 ? "poison" : undefined,
  }));
  const { newState: waiting } = processTurn({
    player1Deck: team("A",[1,1,84,70]), player2Deck: team("B",[1,1,0,64]), round: 1,
  }, []);
  assert.equal(waiting.phase, "REPLACING");
  assert.deepEqual(replacementSlots(waiting.player1Deck), [0,1]);
  assert.deepEqual(replacementSlots(waiting.player2Deck), [0]);
  for (const invalid of [[], ["A2"], ["A2","A2"], ["A0","A2"], ["B3","A2"]]) {
    assert.throws(() => replaceFainted(waiting, invalid, ["B3"]));
  }
  const { newState: ready } = replaceFainted(waiting, ["A3","A2"], ["B3"]);
  assert.equal(ready.round, 2);
  assert.equal(ready.phase, "SELECTING");
  assert.deepEqual(ready.player1Deck.map(c => c.currentHP), [70,84,0,0]);
  assert.deepEqual(ready.player2Deck.map(c => c.currentHP), [64,0,0,0]);
  assert.equal(processTurn(ready, []).newState.phase, "SELECTING");
  assert.equal(processTurn({ ...ready, player2Deck: team("B",[1,1,0,0]) }, []).newState.phase, "GAME_OVER");
});

test("Shadow Extraction rolls once for a single fainted fighter on either field or bench", t => {
  const jinwoo = getLocalCharacters().find(c => c.name === "Sung Jinwoo");
  const extraction = jinwoo.movePool.find(m => m.id === 21);
  extraction.moveSound = "revive.mp3";
  assert.equal(extraction.category, "EXCEPTION");
  assert.deepEqual(extraction.targetTypes, ["single"]);
  assert.equal(extraction.accuracy, 50);
  assert.equal(extraction.cooldown, 0);
  let roll = 0.49999;
  t.mock.method(Math, "random", () => roll);
  const actor = fighter("Player 1");
  actor.character.movePool = [extraction];
  const fallen = { ...fighter("Player 1", 0), maxHP: 181, deckid: "fallen", status: "poison" };
  const enemy = { ...fighter("Player 2", 0), deckid: "enemy" };
  const target = { player: actor.player, deckid: "fallen", targetIndex: 1 };
  const opponent = { player: enemy.player, deckid: enemy.deckid, targetIndex: 1 };
  function cast(targets, bench = false, move = extraction) {
    const partner = { ...fighter("Player 1"), deckid: "partner" };
    const rival = { ...fighter("Player 2"), deckid: "rival" };
    return processTurn({
      round: 1,
      player1Deck: bench ? [actor, partner, fallen] : [actor, fallen],
      player2Deck: bench ? [fighter("Player 2"), rival, enemy] : [fighter("Player 2"), enemy],
    }, [{ player: actor.player, deckid: actor.deckid, move, targets }]);
  }
  const { newState, log } = cast([target]);
  assert.equal(log.find(e => e.type === "move").moveSound, "revive.mp3");
  assert.equal(newState.player1Deck[1].currentHP, 54);
  assert.equal(newState.player1Deck[1].currentStats.hp, 54);
  assert.equal(newState.faintedPlayer1.fallen, false);
  assert.deepEqual(log.find(entry => entry.hpUpdates).hpUpdates, [{ deckid: "fallen", currentHP: 54 }]);
  const revived = cast([opponent]).newState;
  assert.equal(revived.player2Deck[1].currentHP, 60);
  assert.equal(revived.faintedPlayer2.enemy, false);
  assert.equal(revived.player1Deck[1].currentHP, 0);
  for (const ref of [target, opponent]) {
    const stale = cast([ref], true);
    assert.ok(stale.log.some(e => e.type === "miss"));
    const result = cast([{ ...ref, targetIndex: 2 }], true);
    assert.equal(result.newState.player1Deck[2].currentHP, ref === target ? 54 : 0);
    assert.equal(result.newState.player2Deck[2].currentHP, ref === opponent ? 60 : 0);
    assert.equal(result.newState.phase, "SELECTING");
  }
  for (const targets of [[], [target,opponent], [{ ...target, player: "Player 2" }],
    [{ ...opponent, deckid: "Player 2", targetIndex: 0 }]]) {
    assert.ok(cast(targets).log.some(e => e.type === "miss"));
  }
  const unknown = cast([{ player: "Player 2", deckid: "Player 2", targetIndex: 0 }], undefined,
    { ...extraction, id: 999, power: 999 });
  assert.equal(unknown.newState.player2Deck[0].currentHP, 200);
  assert.deepEqual(newState.player1Deck[0].lockedMoveIds, [21]);
  roll = 0.5;
  const miss = cast([target], false, { ...extraction, accuracy: 100, cooldown: 0 });
  assert.equal(miss.newState.player1Deck[1].currentHP, 0);
  assert.ok(miss.log.some(e => e.type === "miss"));
  assert.ok(!miss.log.some(e => e.moveSound));
  roll = 0;
  assert.equal(miss.newState.player1Deck[0].moveCooldowns[extraction.name], undefined);
  const retry = { player: actor.player, deckid: actor.deckid, move: extraction, targets: [target] };
  let state = processTurn(miss.newState, [retry]).newState;
  assert.equal(state.player1Deck[1].currentHP, 54);
  retry.targets = [opponent];
  const reserve = { ...fighter("Player 1"), deckid: "reserve" };
  state.player1Deck.push(reserve);
  for (const [outgoing, incoming] of [[actor, reserve], [reserve, actor]]) {
    state = processTurn(state, [{ player: actor.player, deckid: outgoing.deckid, actionType: "swap",
      swapTarget: { activeIndex: 0, benchIndex: 0, benchDeckid: incoming.deckid } }]).newState;
  }
  // The opposing caster can revive Jinwoo, but that must not restore his spent use.
  const rival = state.player2Deck[0];
  rival.character.movePool = [extraction];
  state.player1Deck[0].currentHP = 0;
  state = processTurn(state, [{ ...retry, player: rival.player, deckid: rival.deckid,
    targets: [{ player: actor.player, deckid: actor.deckid, targetIndex: 0 }] }]).newState;
  assert.equal(state.player1Deck[0].currentHP, 60);
  for (let i = 0; i < 5; i++) state = processTurn(state, []).newState;
  const blocked = processTurn(JSON.parse(JSON.stringify(state)), [retry]);
  assert.equal(blocked.newState.player2Deck[1].currentHP, 0);
  assert.ok(blocked.log.some(e => e.message.includes("already been used")));
  const fresh = triggerBattleStartSwitchIns(state).newState;
  assert.equal(processTurn(fresh, [retry]).newState.player2Deck[1].currentHP, 60);
});

test("regular moves start cooldown only when at least one target is hit", t => {
  const actor = fighter("Player 1");
  const enemies = [fighter("Player 2"), { ...fighter("Player 2"), deckid: "other" }];
  const start = { player1Deck: [actor], player2Deck: enemies, round: 1 };
  const targets = enemies.map(({ player, deckid }, targetIndex) => ({ player, deckid, targetIndex }));
  const action = { player: actor.player, deckid: actor.deckid, targets,
    move: { ...move, accuracy: 50, cooldown: 2, target: "DOUBLE", moveSound: "strike.mp3" } };
  const rng = t.mock.method(Math, "random", () => 0.8);
  const missed = processTurn(start, [action]);
  assert.equal(missed.log.filter(e => e.type === "miss").length, 2);
  assert.ok(!missed.log.some(e => e.moveSound));
  assert.equal(missed.newState.player1Deck[0].moveCooldowns[move.name], undefined);
  // Miss the first enemy and hit the second.
  rng.mock.mockImplementationOnce(() => 0.1, rng.mock.callCount() + 2);
  const partial = processTurn(missed.newState, [action]).newState;
  assert.equal(partial.log.filter(e => e.moveSound === "strike.mp3").length, 1);
  assert.equal(partial.player2Deck[0].currentHP, 200);
  assert.ok(partial.player2Deck[1].currentHP < 200);
  assert.equal(partial.player1Deck[0].moveCooldowns[move.name], 2);

  const status = { ...action, targets: [targets[0]], move: { ...action.move, power: 0, category: "STATUS" } };
  const failed = processTurn(start, [status]).newState;
  assert.equal(failed.player1Deck[0].moveCooldowns[move.name], undefined);
  rng.mock.mockImplementation(() => 0.1);
  assert.equal(processTurn(failed, [status]).newState.player1Deck[0].moveCooldowns[move.name], 2);
});

test("Emerald hit rates use the net stage, integer rounding, caps and always-hit rule", () => {
  assert.deepEqual(Array.from({ length: 13 }, (_, i) => hitChance(30, i - 6, 0)),
    [9, 10, 12, 15, 18, 22, 30, 39, 49, 60, 69, 79, 90]);
  assert.equal(hitChance(90, 0, 1), 67);
  assert.equal(hitChance(90, 0, -1), 100);
  assert.equal(hitChance(90, -3, -3), 90);
  assert.equal(hitChance(90, -6, 6), 29);
  assert.equal(hitChance(30, 6, -6), 90);
  assert.equal(hitChance(0, -6, 6), 100);
});

test("selected targets lose evasion on a hit, affecting subsequent attacks until switched out", t => {
  const actor = fighter("Player 1");
  const enemy = fighter("Player 2");
  const other = { ...fighter("Player 2"), deckid: "other" };
  const reserve = { ...fighter("Player 2"), deckid: "reserve" };
  const start = { round: 1, player1Deck: [actor], player2Deck: [enemy, other, reserve] };
  const action = {
    player: actor.player, deckid: actor.deckid,
    targets: [{ player: enemy.player, targetIndex: 0, deckid: enemy.deckid }],
    move: { name: "Evasion drop", power: 0, accuracy: 90, roles: ["support"], targetTypes: ["select"],
      affectedStats: [{ stat: "evasion", stage: -1 }] },
  };
  let roll = 0.9;
  t.mock.method(Math, "random", () => roll);
  assert.equal(processTurn(start, [action]).newState.player2Deck[0].statStages.evasiveness, 0);
  roll = 0.899;
  const hit = processTurn(start, [action]).newState;
  assert.equal(hit.player2Deck[0].statStages.evasiveness, -1);
  assert.equal(hit.player2Deck[1].statStages.evasiveness, 0);
  assert.equal(hit.player2Deck[0].currentHP, 200);
  roll = 0.99;
  const follow = { ...action, move: { ...move, accuracy: 90 } };
  assert.ok(processTurn(hit, [follow]).newState.player2Deck[0].currentHP < 200);
  action.move.affectedStats[0].stat = "evasiveness";
  const twice = processTurn(hit, [action]).newState;
  assert.equal(twice.player2Deck[0].statStages.evasiveness, -2);
  twice.player2Deck[0].statStages.accuracy = 3;
  const switched = processTurn(twice, [{ actionType: "swap", deckid: enemy.deckid, player: enemy.player,
    swapTarget: { activeIndex: 0, benchDeckid: reserve.deckid, benchIndex: 0 } }]).newState;
  assert.equal(switched.player2Deck[2].statStages.evasiveness, 0);
  assert.equal(switched.player2Deck[2].statStages.accuracy, 0);
});

test("Sung Jinwoo's saved Stealth raises only his evasion and makes an incoming attack miss", t => {
  const character = getLocalCharacters().find(c => c.name === "Sung Jinwoo");
  const stealth = character.movePool.find(m => m.id === 23);
  assert.deepEqual(stealth.targetTypes, ["self"]);
  const jinwoo = ensureBattleCard({ character, player: "Player 1", deckid: "jinwoo", maxHP: character.stats.hp });
  const ally = fighter("Player 1");
  const enemy = fighter("Player 2");
  const start = { round: 1, player1Deck: [jinwoo, ally], player2Deck: [enemy] };
  const targets = [{ deckid: jinwoo.deckid, player: jinwoo.player, targetIndex: 0 }];
  const cast = { deckid: jinwoo.deckid, player: jinwoo.player, move: stealth, targets };
  const attack = { deckid: enemy.deckid, player: enemy.player, move, targets };
  let roll = 0.8;
  t.mock.method(Math, "random", () => roll);
  assert.ok(processTurn(start, [attack]).newState.player1Deck[0].currentHP < jinwoo.maxHP);
  const { newState } = processTurn(start, [cast, attack]);
  assert.equal(newState.player1Deck[0].statStages.evasiveness, 1);
  assert.equal(newState.player1Deck[0].currentHP, jinwoo.maxHP);
  assert.equal(newState.player1Deck[1].statStages.evasiveness, 0);
  assert.equal(newState.player2Deck[0].statStages.evasiveness, 0);
  roll = 0.95;
  assert.equal(processTurn(start, [cast]).newState.player1Deck[0].statStages.evasiveness, 0);
  roll = 0.1;
  const mixed = { ...stealth, roles: ["selfsupport", "supportpartymember"],
    selfeffects: [{ stat: "speed", stage: 1 }] };
  const team = processTurn(start, [{ ...cast, move: mixed }]).newState.player1Deck;
  assert.equal(team[0].statStages.speed, 1);
  assert.equal(team[0].statStages.evasiveness, 0);
  assert.equal(team[1].statStages.evasiveness, 1);
});

function applyCondition(attack, target = fighter("Player 2"), actor = fighter("Player 1")) {
  return processTurn({ round: 1, player1Deck: [actor], player2Deck: [target] }, [{
    deckid: actor.deckid, player: actor.player, move: attack,
    targets: [{ player: target.player, deckid: target.deckid, targetIndex: 0 }],
  }]);
}

test("Doma's Freezing Fog has one 80% hit check, respects substitutes and thaws before acting", t => {
  let roll = 0.79999;
  t.mock.method(Math, "random", () => roll);
  const fog = getLocalCharacters().find(c => c.name === "Doma").movePool.find(m => m.id === 34);
  assert.deepEqual(fog.targetTypes, ["single"]);
  assert.deepEqual(fog.statuseffects, [{ effectname: "freeze", accuracy: 100 }]);
  const hit = applyCondition(fog);
  const frozen = hit.newState.player2Deck[0];
  assert.equal(frozen.status, "freeze");
  assert.equal(frozen.currentHP, 200);
  const actor = fighter("Player 1");
  actor.character.movePool = [fog];
  const enemy = fighter("Player 2");
  const pair = [enemy, { ...enemy, deckid: "second" }];
  const single = processTurn({ round: 1, player1Deck: [actor], player2Deck: pair }, [{
    deckid: actor.deckid, player: actor.player, move: { id: fog.id },
    targets: pair.map(({ player, deckid }, targetIndex) => ({ player, deckid, targetIndex })),
  }]);
  assert.deepEqual(single.newState.player2Deck.map(c => c.status), ["freeze", null]);
  assert.equal(hit.newState.player1Deck[0].moveCooldowns[fog.name], 2);
  assert.ok(hit.log.some(e => e.statusUpdate?.status === "freeze"));
  assert.equal(applyCondition(fog, { ...fighter("Player 2"), substituteHP: 20 }).newState.player2Deck[0].status, null);
  roll = 0.8;
  const miss = applyCondition(fog);
  assert.equal(miss.newState.player2Deck[0].status, null);
  assert.equal(miss.newState.player1Deck[0].moveCooldowns[fog.name], undefined);
  const act = () => applyCondition(move, fighter("Player 2"), { ...fighter("Player 1"), status: "freeze" });
  roll = 0.2;
  assert.equal(act().newState.player2Deck[0].currentHP, 200);
  roll = 0.199;
  const thaw = act();
  assert.equal(thaw.newState.player1Deck[0].status, null);
  assert.ok(thaw.newState.player2Deck[0].currentHP < 200);
});

test("status rows roll in order, respect existing conditions and tick burn and poison", t => {
  t.mock.method(Math, "random", () => 0.5);
  const attack = { ...move, power: 0, statuseffects: [
    { effectname: "sleep", accuracy: 0 }, { effectname: "burn", accuracy: 50 },
    { effectname: "poisoned", accuracy: 100 }, { effectname: "freeze", accuracy: 100 },
  ] };
  const poisoned = applyCondition(attack).newState.player2Deck[0];
  assert.equal(poisoned.status, "poison");
  assert.equal(poisoned.currentHP, 175);
  const burn = { ...attack, statuseffects: [{ effectname: "burn", accuracy: 51 }] };
  assert.equal(applyCondition(burn, poisoned).newState.player2Deck[0].status, "poison");
  const burned = applyCondition(burn).newState.player2Deck[0];
  assert.equal(burned.status, "burn");
  assert.equal(burned.currentHP, 175);
});

test("paralysis quarters speed and sleep blocks up to four actions across serialized turns", t => {
  let roll = 0.99;
  t.mock.method(Math, "random", () => roll);
  const inflict = effectname => applyCondition({ ...move, power: 0,
    statuseffects: [{ effectname, accuracy: 100 }] }).newState.player2Deck[0];
  const act = actor => applyCondition(move, fighter("Player 2"), {
    ...JSON.parse(JSON.stringify(actor)), deckid: "Player 1", player: "Player 1",
  }).newState;
  let sleeper = inflict("sleep");
  for (let i = 0; i < 4; i++) {
    const state = act(sleeper);
    assert.equal(state.player2Deck[0].currentHP, 200);
    sleeper = state.player1Deck[0];
  }
  assert.ok(act(sleeper).player2Deck[0].currentHP < 200);
  const slowed = inflict("paralysis");
  assert.equal(slowed.currentStats.speed, 25);
  roll = 0.249;
  assert.equal(act(slowed).player2Deck[0].currentHP, 200);
  roll = 0.25;
  assert.ok(act(slowed).player2Deck[0].currentHP < 200);
});

function iceBattle() {
  const doma = fighter("Player 1");
  doma.character.movePool = getLocalCharacters().find(c => c.name === "Doma").movePool;
  const enemy = deckid => ({ ...fighter("Player 2"), deckid });
  return { round: 1, player1Deck: [doma], player2Deck: ["a","b","c","d"].map(enemy) };
}

function iceTurn(state, id) {
  const actor = state.player1Deck[0];
  const move = actor.character.movePool.find(m => m.id === id);
  const target = move.target === "SELF" ? actor : state.player2Deck[0];
  return processTurn(JSON.parse(JSON.stringify(state)), [{
    player: actor.player, deckid: actor.deckid, move,
    targets: [{ player: target.player, targetIndex: 0, deckid: target.deckid }],
  }]);
}

function castIce(state, id) {
  return iceTurn(state, id).newState;
}

test("Frozen Lotuses blooms on the opposing side, refreshes and expires independently", () => {
  const start = iceBattle();
  const caster = start.player1Deck[0], rival = start.player2Deck[0];
  rival.character.movePool = caster.character.movePool;
  const move = caster.character.movePool.find(m => m.id === 35);
  const cast = (state, card) => processTurn(state, [actionBy(card, move, card)]);
  const first = cast(start, caster);
  const garden = { name:"frozen_lotuses", side:"Player 2", until:5 };
  assert.deepEqual(first.log.find(e => e.type === "move").fieldAnimation, garden);
  assert.deepEqual(first.newState.fieldAnimations, [garden]);
  const second = cast(first.newState, rival);
  assert.equal(second.newState.fieldAnimations.length, 2);
  const ready = second.newState;
  ready.player1Deck[0].moveCooldowns = {};
  let state = cast(ready, caster).newState;
  assert.equal(state.fieldAnimations.length, 2);
  assert.equal(state.field.lotusUntil["Player 2"], 7);
  while (state.round < 6) state = processTurn(state, []).newState;
  const expiry = processTurn(state, []);
  assert.ok(expiry.log.some(e => e.lotusExpired === "Player 1"));
  assert.deepEqual(expiry.newState.fieldAnimations, [{...garden, until:7}]);
  const last = processTurn(expiry.newState, []);
  assert.ok(last.log.some(e => e.lotusExpired === "Player 2"));
  assert.deepEqual(last.newState.fieldAnimations, []);
});

test("Frozen Lotuses affects four upcoming switch windows and leaves the bench untouched", () => {
  let state = castIce(iceBattle(), 35);
  assert.equal(state.player2Deck[0].currentHP, 200);
  for (let i = 1; i <= 5; i++) {
    const [actor,,reserve] = state.player2Deck;
    state = processTurn(state, [{ actionType: "swap", player: actor.player, deckid: actor.deckid,
      swapTarget: { activeIndex: 0, benchIndex: 0, benchDeckid: reserve.deckid } }]).newState;
    const entered = state.player2Deck[0];
    assert.equal(entered.currentHP, reserve.currentHP - (i <= 4 ? 25 : 0));
    assert.equal(entered.statStages.speed, i <= 4 ? -1 : 0);
    assert.equal(state.player2Deck[2].statStages.speed, 0);
  }
});

test("lotus KOs during forced entry can require another reserve or decide the game", () => {
  const state = castIce(iceBattle(), 35);
  state.phase = "REPLACING";
  for (const [i, hp] of [0,0,25,100].entries()) {
    state.player2Deck[i].currentStats.hp = state.player2Deck[i].currentHP = hp;
  }
  const filled = replaceFainted(state, [], ["c","d"]).newState;
  assert.equal(filled.player2Deck[1].currentHP, 75);
  assert.equal(filled.player2Deck[1].statStages.speed, -1);
  assert.equal(filled.activePlayer2Count, 1);
  assert.equal(filled.round, state.round);
  state.player2Deck[3].currentStats.hp = state.player2Deck[3].currentHP = 1;
  assert.equal(replaceFainted(state, [], ["c","d"]).newState.winner, "Player 1");
  state.player2Deck[1].currentStats.hp = state.player2Deck[1].currentHP = 100;
  assert.equal(replaceFainted(state, [], ["c"]).newState.phase, "REPLACING");
});

test("Arctic Execution doubles power and only thaws on direct damage", t => {
  let roll = 0.5;
  t.mock.method(Math, "random", () => roll);
  const state = iceBattle();
  const target = state.player2Deck[0];
  const damage = power => calculateDamage(state.player1Deck[0], target, { ...move, moveType: "special", power }, false, false, 93);
  assert.equal(castIce(state, 36).player2Deck[0].currentHP, 200 - damage(65));
  target.status = "freeze";
  const shatters = () => processTurn(state, [actionBy(state.player1Deck[0], { id: 36 }, target)])
    .log.some(e => e.shattersIce && e.strikeAnimation === "ice_fan");
  assert.ok(shatters());
  const result = castIce(state, 36);
  assert.equal(result.player2Deck[0].currentHP, 200 - damage(130));
  assert.equal(result.player2Deck[0].status, null);
  target.substituteHP = 1;
  assert.ok(!shatters());
  assert.equal(castIce(state, 36).player2Deck[0].status, "freeze");
  target.substituteHP = 0;
  target.statStages.evasiveness = 6;
  roll = 0.99;
  const miss = castIce(state, 36);
  assert.equal(miss.player2Deck[0].status, "freeze");
  assert.equal(miss.player1Deck[0].moveCooldowns["Arctic Execution"], undefined);
});

test("Crystal Clone skips exceptions and support, repeats once and recalculates after thaw", t => {
  t.mock.method(Math, "random", () => 0.5);
  let state = castIce(iceBattle(), 37);
  state = castIce(state, 35);
  state = castIce(state, 34);
  assert.equal(state.player1Deck[0].crystalClone, true);
  assert.equal(state.player2Deck[0].status, "freeze");
  const result = castIce(state, 36);
  const damage = power => calculateDamage(state.player1Deck[0], state.player2Deck[0],
    { ...move, moveType: "special", power }, false, false, 93);
  assert.equal(result.player2Deck[0].currentHP, 200 - damage(130) - damage(26));
  assert.equal(result.player2Deck[1].currentHP, 200);
  assert.equal(result.player1Deck[0].crystalClone, false);
  assert.equal(result.player1Deck[0].moveCooldowns["Arctic Execution"], 1);
  assert.equal(result.log.filter(e => e.type === "move").length, 2);
});

test("Frozen Heaven boosts ice damage and chips active enemies for exactly three ticks", t => {
  t.mock.method(Math, "random", () => 0.5);
  const start = iceBattle();
  const base = 200 - castIce(start, 36).player2Deck[0].currentHP;
  const storm = iceTurn(start, 38);
  let state = storm.newState;
  const cast = storm.log.findIndex(entry => entry.weatherUpdate?.kind === "blizzard");
  assert.ok(cast >= 0);
  assert.deepEqual(storm.log[cast].weatherUpdate, state.field.weather);
  assert.deepEqual(storm.log.slice(cast+1).filter(e => e.hailHit).map(e => e.hailHit),
    state.player2Deck.slice(0, 2).map(c => c.deckid));
  assert.deepEqual(state.player2Deck.map(c => c.currentHP), [188,188,200,200]);
  state = castIce(state, 36);
  assert.equal(state.player2Deck[0].currentHP, 176 - Math.floor(base * 1.2));
  const last = processTurn(state, []);
  state = last.newState;
  const expired = last.log.findIndex(e => e.weatherUpdate === null);
  assert.equal(last.log.slice(0, expired).filter(e => e.hailHit).length, 2);
  assert.ok(expired > 0);
  assert.equal(state.field.weather, undefined);
  state = processTurn(state, []).newState;
  assert.equal(state.player1Deck[0].currentHP, 200);
  assert.equal(state.player2Deck[1].currentHP, 164);
});

test("field animations follow successful moves, overlap and expire on battle rounds", t => {
  let roll = 0.5;
  t.mock.method(Math, "random", () => roll);
  const moves = getLocalCharacters().flatMap(c => c.movePool);
  const voidMove = moves.find(m => m.id === 15);
  const shrine = moves.find(m => m.id === 5);
  const actor = fighter("Player 1");
  actor.character.movePool = [voidMove, shrine];
  const start = { round: 1, player1Deck: [actor], player2Deck: [fighter("Player 2")] };
  const cast = (state, attack) => processTurn(JSON.parse(JSON.stringify(state)), [{
    player: actor.player, deckid: actor.deckid, move: attack,
    targets: [{ player: "Player 2", targetIndex: 0, deckid: "Player 2" }],
  }]);
  roll = .99;
  const miss = cast(start, voidMove);
  assert.equal(miss.log.some(e => e.fieldAnimation), false);
  assert.deepEqual(miss.newState.fieldAnimations, []);
  roll = .5;
  const first = cast(start, { id: voidMove.id });
  const voidEffect = { name: "infinite_void", until: 4 };
  assert.deepEqual(first.log.find(e => e.type === "move").fieldAnimation, voidEffect);
  const second = cast(first.newState, shrine);
  assert.deepEqual(second.newState.fieldAnimations, [voidEffect, { name: "malevolent_shrine", until: 4 }]);
  let state = processTurn(second.newState, []).newState;
  assert.equal(state.fieldAnimations.length, 2);
  state = processTurn(state, []).newState;
  assert.deepEqual(state.fieldAnimations, []);

  const reused = cast(start, { ...move, animation: "malevolent_shrine", duration: 1 });
  assert.deepEqual(reused.log[0].fieldAnimation, { name: "malevolent_shrine", until: 1 });
  assert.deepEqual(reused.newState.fieldAnimations, []);
  const short = cast(first.newState, { ...move, animation: "malevolent_shrine", duration: 2 });
  assert.deepEqual(processTurn(short.newState, []).newState.fieldAnimations, [voidEffect]);
});

test("Absorption drains half actual damage rounded up, with one target and no flat healing", t => {
  let roll = 0.5;
  t.mock.method(Math, "random", () => roll);
  const state = iceBattle();
  const actor = state.player1Deck[0];
  actor.currentHP = actor.currentStats.hp = 100;
  actor.crystalClone = true;
  const target = state.player2Deck[0];
  const attack = actor.character.movePool.find(m => m.id === 6);
  assert.equal(attack.category, "EXCEPTION");
  assert.equal(attack.healAmount, 0);
  const cast = () => processTurn(state, [{
    player: actor.player, deckid: actor.deckid, move: { id: 6 },
    targets: state.player2Deck.slice(0, 2).map(({ deckid, player }, targetIndex) => ({ deckid, player, targetIndex })),
  }]).newState;
  const hit = cast();
  const loss = 200 - hit.player2Deck[0].currentHP;
  assert.ok(loss > 0);
  assert.equal(hit.player1Deck[0].currentHP, 100 + Math.ceil(loss / 2));
  assert.equal(hit.player1Deck[0].crystalClone, true);
  assert.equal(hit.player2Deck[1].currentHP, 200);
  assert.equal(hit.player1Deck[0].moveCooldowns.Absorption, 2);
  target.substituteHP = 7;
  const shield = cast();
  assert.equal(shield.player1Deck[0].currentHP, 104);
  assert.equal(shield.player2Deck[0].currentHP, 200);
  target.substituteHP = 0;
  for (const hp of [1, 8, 9]) {
    target.currentHP = target.currentStats.hp = hp;
    const ko = cast();
    assert.equal(ko.player2Deck[0].currentHP, 0);
    assert.equal(ko.player1Deck[0].currentStats.hp, 100 + Math.ceil(hp / 2));
  }
  actor.currentHP = actor.currentStats.hp = 199;
  assert.equal(cast().player1Deck[0].currentHP, 200);
  roll = .96;
  const miss = cast();
  assert.equal(miss.player1Deck[0].currentHP, 199);
  assert.equal(miss.player1Deck[0].moveCooldowns.Absorption, undefined);
});

function heavyweightBattle() {
  const actor = fighter("Player 1");
  const { abilities, movePool } = getLocalCharacters().find(c => c.id === 9);
  Object.assign(actor.character, { abilities, movePool });
  return { ...iceBattle(), player1Deck: [actor] };
}

function actionBy(actor, attack, target, targetIndex = 0) {
  return { deckid: actor.deckid, player: actor.player, move: attack,
    targets: [{ player: target.player, deckid: target.deckid, targetIndex }] };
}

test("Boredom starts at -3, gains one per turn up to +2 and resets on reentry", () => {
  let state = triggerBattleStartSwitchIns(heavyweightBattle()).newState;
  assert.equal(state.player1Deck[0].statStages.attack, -3);
  for (const stage of [-2,-1,0,1,2,2]) {
    state = processTurn(state, []).newState;
    assert.equal(state.player1Deck[0].statStages.attack, stage);
  }
  state.player1Deck.push(...["ally","bench"].map(deckid => ({ ...fighter("Player 1"), deckid })));
  const swap = () => processTurn(state, [{ player: "Player 1", deckid: state.player1Deck[0].deckid,
    actionType: "swap", swapTarget: { activeIndex: 0, benchIndex: 0 } }]).newState;
  state = swap();
  assert.equal(state.player1Deck[2].statStages.attack, 0);
  state = swap();
  assert.equal(state.player1Deck[0].statStages.attack, -2);
});

test("an ally faint can unlock Serious Punch before its action in the same round", t => {
  t.mock.method(Math, "random", () => 0.5);
  const state = heavyweightBattle();
  const actor = state.player1Deck[0], enemy = state.player2Deck[0];
  actor.statStages.attack = -1;
  const ally = { ...fighter("Player 1",1), deckid: "partner" };
  state.player1Deck.push(ally);
  const attack = actionBy(actor, { id: 39 }, enemy);
  const { newState: blocked, log } = processTurn(state, [attack]);
  assert.ok(!log.some(e => e.strikeAnimation));
  assert.equal(blocked.player2Deck[0].currentHP, 200);
  assert.equal(blocked.player1Deck[0].moveCooldowns["Serious Punch"], undefined);
  const result = processTurn(state, [attack, actionBy(enemy, { ...move, priority: 1 }, ally, 1)]).newState;
  assert.equal(result.player1Deck[1].currentHP, 0);
  assert.equal(result.player1Deck[0].moveCooldowns["Serious Punch"], 4);
  assert.equal(result.player1Deck[0].statStages.attack, -2);
  assert.equal(processTurn(result, []).newState.player1Deck[0].statStages.attack, -1);
});

test("Serious Punch bypasses positive Defense only and Death Punch drops both offenses", t => {
  t.mock.method(Math, "random", () => 0.5);
  const state = heavyweightBattle();
  const actor = state.player1Deck[0], enemy = state.player2Deck[0];
  const hit = stage => {
    enemy.statStages.defense = stage;
    return processTurn(state, [actionBy(actor, { id: 39 }, enemy)]).newState.player2Deck[0].currentHP;
  };
  assert.equal(hit(6), hit(0));
  assert.ok(hit(-1) < hit(0));
  const intimidated = processTurn(state, [actionBy(actor, { id: 42 }, enemy)]).newState.player2Deck[0];
  assert.equal(intimidated.currentHP, 200);
  assert.equal(intimidated.statStages.attack, -1);
  assert.equal(intimidated.statStages.spAttack, -1);
});

test("Consecutive Normal Punches rolls independent hits through a broken substitute", t => {
  let rolls = [];
  t.mock.method(Math, "random", () => rolls.shift() ?? 0.5);
  const state = heavyweightBattle();
  const actor = state.player1Deck[0], enemy = state.player2Deck[0];
  enemy.substituteHP = 1;
  for (const count of [2,3,4,5]) {
    rolls = [.5,.5,(count-2)/4,.5,.5,.01,.5];
    const result = processTurn(state, [actionBy(actor, { id: 40 }, enemy)]);
    assert.equal(result.log.filter(e => strikeCue(e)).length, count);
    assert.equal(result.newState.player2Deck[0].substituteHP, 0);
    assert.ok(result.newState.player2Deck[0].currentHP < 200);
    assert.equal(result.log.filter(e => e.type === "crit").length, 1);
    const criticalSounds = result.log.filter(e => e.sound === "crit");
    assert.equal(criticalSounds.length, 1);
    assert.ok(strikeCue(criticalSounds[0])?.critical);
  }
});

test("Table Flip hits both opponents, switches one, triggers traps and cancels its queued move", t => {
  t.mock.method(Math, "random", () => 0.1);
  const state = heavyweightBattle();
  state.field = { lotusUntil: { "Player 2": 3 } };
  const actor = state.player1Deck[0], enemy = state.player2Deck[0];
  actor.statStages.speed = 1;
  const flip = actionBy(actor, { id: 41 }, enemy);
  const result = processTurn(state, [flip, actionBy(enemy, move, actor)]).newState;
  assert.deepEqual(result.player2Deck.map(c => c.deckid), ["c","b","a","d"]);
  assert.equal(result.player2Deck[0].currentHP, 175);
  assert.equal(result.player2Deck[0].statStages.speed, -1);
  assert.ok(result.player2Deck[1].currentHP < 200 && result.player2Deck[2].currentHP < 200);
  assert.equal(result.player1Deck[0].currentHP, 200);
  state.player2Deck.length = 2;
  assert.equal(processTurn(state, [flip]).log.some(e => e.type === "swap"), false);
});

import { combatTypes, matchup, typeMultiplier } from "../socket-server/src/battleEngine/combatTypes.ts";

test("all combat types have two wins, two resistances and four neutral matchups", () => {
  assert.equal(combatTypes.length,8);
  for (const type of combatTypes) {
    assert.equal(matchup(type,type),1);
    assert.deepEqual(combatTypes.map(d=>matchup(type,d)).sort(),[.75,.75,1,1,1,1,1.5,1.5]);
    for (const d of combatTypes) if (matchup(type,d)>1) assert.equal(matchup(d,type),.75);
  }
  for (const item of [...readBackupDb().characters,...readBackupDb().moves]) {
    assert.ok(combatTypes.includes(item.combatType),item.name);
  }
  assert.equal(typeMultiplier("Psyche","Psyche","Chaos"),1.875);
  assert.equal(typeMultiplier(undefined,"Might","Chaos"),1);
});

test("direct type damage stacks once per hit and tracks each defender separately", t => {
  t.mock.method(Math,"random",()=>.5);
  const a=fighter("Player 1"), b=fighter("Player 2"), c={...fighter("Player 2"),deckid:"other"};
  a.character.combatType="Psyche";
  b.character.combatType="Chaos";
  c.character.combatType="Instinct";
  const attack={...move,combatType:"Psyche",target:"DOUBLE"};
  const base=calculateDamage(a,b,move,false,true,93);
  const result=processTurn({round:1,player1Deck:[a],player2Deck:[b,c]},[{
    deckid:a.deckid,player:a.player,move:attack,
    targets:[b,c].map(({deckid,player},targetIndex)=>({deckid,player,targetIndex})),
  }]);
  assert.deepEqual(result.newState.player2Deck.map(card=>card.currentHP),
    [200-Math.floor(base*1.875),200-Math.floor(base*.9375)]);
  assert.deepEqual(result.log.filter(e=>e.effectiveness).map(e=>e.effectiveness),[1.5,.75]);
  const shrine=getLocalCharacters().flatMap(c=>c.movePool).find(m=>m.id===5);
  a.character.combatType=shrine.combatType;
  b.character.combatType="Resolve";
  const tick=applyCondition(shrine,b,a);
  assert.equal(tick.newState.player2Deck[0].currentHP,170);
  assert.ok(!tick.log.some(e=>e.effectiveness));
});

function stoneBattle(t, roll = .5) {
  t.mock.method(Math, "random", () => roll);
  const guardian = fighter("Player 1"), ally = { ...fighter("Player 1"), deckid: "ally" };
  const a = fighter("Player 2"), b = { ...fighter("Player 2"), deckid: "second" };
  const { movePool: pool, abilities } = getLocalCharacters().find(c => c.id === 10);
  guardian.character.movePool = pool;
  guardian.character.abilities = abilities;
  const use = (id, target = guardian) => actionBy(guardian, pool.find(m => m.id === id), target);
  const run = (...actions) => processTurn({ round: 1, player1Deck: [guardian, ally], player2Deck: [a, b] }, actions);
  return { guardian, ally, a, b, use, run };
}

test("Prayer intercepts before ordinary attacks, expires and leaves spread moves alone", t => {
  const { ally, a, b, use, run } = stoneBattle(t);
  const attack = actionBy(a, { ...move, targetTypes: ["single"], contact: true }, ally, 1);
  const { newState, log } = run(attack, use(44));
  assert.equal(newState.player1Deck[1].currentHP, 200);
  assert.ok(newState.player1Deck[0].currentHP < 200);
  assert.equal(newState.player2Deck[0].currentHP, 175);
  assert.deepEqual(log.find(e => e.type === "move" && e.actorDeckid === a.deckid).targetDeckids, ["Player 1"]);
  assert.ok(processTurn(newState, [attack]).newState.player1Deck[1].currentHP < 200);
  const spread = actionBy(b, { ...move, targetTypes: ["double"] }, ally, 1);
  assert.ok(run(use(44), spread).newState.player1Deck[1].currentHP < 200);
});

test("Stone Reprisal totals physical damage, targets the last attacker and caps at 150", t => {
  const { guardian, a, b, use, run } = stoneBattle(t);
  const punch = actor => actionBy(actor, move, guardian);
  const one = run(use(45), punch(a)).newState;
  assert.equal(200 - one.player2Deck[0].currentHP, 2 * (200 - one.player1Deck[0].currentHP));
  const both = run(use(45), punch(a), punch(b)).newState;
  assert.equal(both.player2Deck[0].currentHP, 200);
  assert.equal(200 - both.player2Deck[1].currentHP, 2 * (200 - both.player1Deck[0].currentHP));
  const capped = run(use(45), actionBy(a, { ...move, power: 220 }, guardian)).newState;
  assert.ok(capped.player1Deck[0].currentHP <= 125);
  assert.equal(capped.player2Deck[0].currentHP, 50);
  const special = run(use(45), actionBy(a, { ...move, moveType: "special" }, guardian));
  assert.ok(special.log.some(e => e.type === "miss" && e.message.includes("Reprisal")));
  assert.ok(!special.newState.player1Deck[0].moveCooldowns?.["Stone Reprisal"]);
  guardian.substituteHP = 1;
  assert.equal(run(use(45), punch(a)).newState.player2Deck[0].currentHP, 200);
});

test("Rough Body punishes fatal contact, skips decoys and stops a multi-hit KO", t => {
  const { guardian, a, run } = stoneBattle(t);
  const punch = actionBy(a, { ...move, contact: true }, guardian);
  guardian.substituteHP = 1;
  assert.equal(run(punch).newState.player2Deck[0].currentHP, 200);
  guardian.substituteHP = 0;
  a.currentHP = a.currentStats.hp = 20;
  const multi = run({ ...punch, move: { ...punch.move, id: 40 } }).newState;
  assert.equal(multi.player2Deck[0].currentHP, 0);
  assert.equal(multi.player1Deck[0].currentHP, run(punch).newState.player1Deck[0].currentHP);
  guardian.currentHP = guardian.currentStats.hp = 1;
  assert.equal(run(punch).newState.player2Deck[0].currentHP, 0);
});

test("Stone Skin and Repetitive Action raise stages, Arcs scales only with Defense", t => {
  const { guardian, a, use, run } = stoneBattle(t);
  const skin = run(use(43)).newState.player1Deck[0];
  assert.equal(skin.statStages.defense, 2);
  const boost = run(use(46)).newState.player1Deck[0];
  assert.equal(boost.currentHP, 170);
  assert.equal(boost.statStages.attack, 2);
  assert.equal(boost.statStages.defense, 1);
  const damage = card => calculateDamage(card, a, use(47, a).move, false, false, 100);
  assert.ok(damage(skin) > damage(boost) && damage(boost) > damage(guardian));
  guardian.currentHP = guardian.currentStats.hp = 30;
  assert.equal(run(use(46)).newState.player1Deck[0].statStages.attack, 0);
});

test("Volcanic Rock hits both enemy slots and applies its Defense roll per target", t => {
  const { a, use, run } = stoneBattle(t, .1);
  const cards = run(use(48, a)).newState.player2Deck;
  assert.ok(cards.every(c => c.currentHP < 200 && c.statStages.defense === -1));
});

test("Compass Needle animates once over the caster without a field or damage animation", () => {
  const actor = fighter("Player 1");
  actor.character.movePool = getLocalCharacters().find(c => c.id === 3).movePool;
  const { log, newState } = processTurn({round:1, player1Deck:[actor], player2Deck:[fighter("Player 2")]},
    [actionBy(actor, {id:18}, actor)]);
  const cues = log.filter(e => e.castAnimation === "compass_needle");
  assert.equal(cues.length, 1);
  assert.equal(cues[0].actorDeckid, actor.deckid);
  assert.equal(cues[0].type, "move");
  assert.ok(!log.some(e => e.fieldAnimation || e.strikeAnimation));
  assert.equal(newState.player1Deck[0].statStages.attack, 1);
  assert.equal(newState.player1Deck[0].statStages.speed, 1);
});

for (const [fighterId, moveId, animation] of [
  [7, 32, "giant_punch"], [1, 17, "violet_nova"], [2, 4, "fire_arrow"], [6, 27, "spiral_sphere"],
  [4, 36, "ice_fan"], [9, 39, "serious_punch"], [2, 49, "black_flash"], [1, 49, "black_flash"],
  [3, 20, "annihilation_type"], [1, 10, "lapse_blue"], [1, 19, "reversal_red"],
]) {
  test(animation + " follows the resolved hit, including substitutes, but never a miss", t => {
    let roll = .5;
    t.mock.method(Math, "random", () => roll);
    const actor = fighter("Player 1"), target = fighter("Player 2");
    actor.character.movePool = getLocalCharacters().find(c => c.id === fighterId).movePool;
    const run = () => processTurn({round:1, player1Deck:[actor], player2Deck:[target]},
      [actionBy(actor, {id:moveId}, target)]).log;
    for (const shield of [0, 5]) {
      target.substituteHP = shield;
      roll = shield ? 0 : .5;
      const log = run();
      const strikes = log.filter(e => e.strikeAnimation === animation);
      assert.equal(strikes.length, 1);
      assert.deepEqual(strikeCue(strikes[0]), {source:actor.deckid,target:target.deckid,critical:!!shield});
      assert.ok(!log.some(e => e.fieldAnimation));
    }
    // Evasion can cause a miss even for a move with 100 base accuracy.
    target.statStages.evasiveness = 1;
    roll = .99;
    const miss = run();
    assert.ok(miss.some(e => e.type === "miss"));
    assert.ok(!miss.some(e => e.strikeAnimation || e.moveSound));
  });
}

test("Black Flash multiplies the user's crit chance and boosts both offenses only on hit", t => {
  let roll = 0;
  t.mock.method(Math, "random", () => roll);
  const users = getLocalCharacters().filter(c => c.movePool.some(m => m.id === 49));
  assert.deepEqual(users.map(c => c.id).sort(), [1, 2]);
  for (const user of users) {
    const actor = fighter("Player 1"), target = fighter("Player 2");
    actor.character.abilities = user.abilities;
    actor.character.movePool = user.movePool;
    const flash = user.movePool.find(m => m.id === 49);
    assert.equal(flash.power, 80);
    assert.equal(flash.accuracy, 70);
    const run = () => processTurn({round:1, player1Deck:[actor], player2Deck:[target]},
      [actionBy(actor, {id:49}, target)]);
    assert.equal(flash.animation, "black_flash");
    const chance = (1/16 + (user.name === "Satoru Gojo" ? .2 : 0)) * 1.5;
    for (roll of [chance - .00001, chance, .6999]) {
      const { log, newState } = run();
      assert.equal(log.some(e => e.type === "crit"), roll < chance);
      assert.equal(log.filter(e => e.strikeAnimation === "black_flash").length, 1);
      const card = newState.player1Deck[0];
      assert.equal(card.statStages.attack, 1);
      assert.equal(card.statStages.spAttack, 1);
      assert.equal(card.moveCooldowns["Black Flash"], 2);
      assert.ok(newState.player2Deck[0].currentHP < 200);
    }
    roll = .70;
    const miss = run().newState;
    assert.equal(miss.player2Deck[0].currentHP, 200);
    assert.equal(miss.player1Deck[0].statStages.attack, 0);
    assert.equal(miss.player1Deck[0].statStages.spAttack, 0);
    assert.equal(miss.player1Deck[0].moveCooldowns["Black Flash"], undefined);
  }
});

test("Hailstorm starts on lead, coexists with Regeneration and refreshes on re-entry", () => {
  const start = iceBattle();
  const doma = start.player1Deck[0];
  doma.character.abilities = getLocalCharacters().find(c => c.name === "Doma").abilities;
  doma.currentHP = doma.currentStats.hp = 150;
  start.player1Deck.push(...["ally","reserve"].map(deckid => ({...fighter("Player 1"), deckid})));
  const opening = triggerBattleStartSwitchIns(start);
  const weather = { kind:"blizzard", owner:"Player 1", caster:doma.deckid, until:3 };
  assert.deepEqual(opening.newState.field.weather, weather);
  assert.deepEqual(opening.log.find(e => e.type === "ability").weatherUpdate, weather);
  const tick = processTurn(opening.newState, []).newState;
  assert.equal(tick.player1Deck[0].currentHP, 160);
  assert.equal(tick.player2Deck[0].currentHP, 188);
  const swap = state => processTurn(state, [{actionType:"swap", player:"Player 1",
    deckid:state.player1Deck[0].deckid, swapTarget:{activeIndex:0, benchIndex:0, benchDeckid:state.player1Deck[2].deckid}}]).newState;
  const away = swap(tick);
  assert.deepEqual(away.field.weather, weather);
  const back = swap(away);
  assert.equal(back.field.weather.until, 5);
  assert.equal(back.player2Deck[0].currentHP, 164);
});

test("Hailstorm on replacement follows hazard damage and requires surviving entry", () => {
  const start = castIce(iceBattle(), 35);
  start.phase = "REPLACING";
  const [out,,reserve] = start.player2Deck;
  reserve.character.abilities = getLocalCharacters().find(c => c.name === "Doma").abilities;
  out.currentHP = out.currentStats.hp = 0;
  const result = replaceFainted(structuredClone(start), [], ["c"]);
  assert.deepEqual(result.newState.field.weather, {kind:"blizzard",owner:"Player 2",caster:"c",until:4});
  assert.equal(result.newState.round, 2);
  assert.ok(result.log.findIndex(e => e.weatherUpdate) > result.log.findIndex(e => e.hpUpdates));
  reserve.currentStats.hp = reserve.currentHP = 20;
  assert.equal(replaceFainted(start, [], ["c"]).newState.field.weather, undefined);
});

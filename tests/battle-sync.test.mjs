import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { createInterface } from "node:readline";
import { setTimeout as delay } from "node:timers/promises";
import test from "node:test";
import { io } from "socket.io-client";

test("both players resolve one round despite delayed, repeated and interrupted deliveries", { timeout: 20000 }, async t => {
  const server = spawn(process.execPath, ["--import", "tsx", "socket-server/server.ts"], {
    env: { ...process.env, PORT: "0" }, stdio: ["ignore", "pipe", "inherit"],
  });
  t.after(() => server.kill());
  const lines = createInterface({ input: server.stdout });
  const [ready] = await once(lines, "line");
  const port = ready.match(/port (\d+)/)[1];
  const clients = ["host", "guest"].map(() => io("http://localhost:" + port, {
    autoConnect: false, reconnectionDelay: 50, randomizationFactor: 0,
  }));
  t.after(() => clients.forEach(client => client.disconnect()));
  await Promise.all(clients.map(async client => {
    const connected = once(client, "connect");
    client.connect();
    await connected;
  }));
  const [host, guest] = clients;
  const roomId = "round-sync";
  const created = once(host, "roomCreated");
  host.emit("createRoom", { roomId, playerName: "Host" });
  await created;
  const joined = once(guest, "playerJoined");
  guest.emit("joinRoom", { roomId, playerName: "Guest" });
  await joined;

  const stats = { hp: 200, attack: 35, defense: 35, speed: 35 };
  const card = player => ({
    player, deckid: player, character: { name: player, stats, abilities: [] },
    currentStats: stats, maxHP: stats.hp,
  });
  const snapshot = { player1Deck: [card("Player 1")], player2Deck: [card("Player 2"), {...card("Player 2"), deckid:"partner"}, {...card("Player 2"), deckid:"reserve"}] };
  const initial = Promise.all(clients.map(c => once(c, "battleState")));
  host.emit("battleStart", { roomId, snapshot });
  const [[start], [otherStart]] = await initial;
  assert.deepEqual(start, otherStart);

  const move = {
    player: "Player 1", deckid: "Player 1", moveMaker: snapshot.player1Deck[0].character,
    move: { name: "Strike", power: 20, accuracy: 0, category: "DAMAGE", moveType: "physical", effects: [] },
    targets: [{ player: "Player 2", targetIndex: 0, deckid: "Player 2" }],
  };
  const confirm = (client, round, moves = []) => client.emit("playerConfirmMoves", { roomId, round, moves });
  confirm(host, 1, [move]);
  // An older client sends animation frames and a second confirmation while the peer is slow.
  host.emit("syncGameState", { roomId, gameState: { ...start.state, processingMoves: true, round: 99 } });
  const duplicate = once(host, "battleState");
  confirm(host, 1);
  const [waiting] = await duplicate;
  assert.equal(waiting.confirmed["Player 1"], true);
  assert.equal(waiting.state.round, 1);

  const result = Promise.all(clients.map(c => once(c, "battleState")));
  await delay(180);
  confirm(guest, 1);
  const [[hostResult], [guestResult]] = await result;
  assert.deepEqual(hostResult, guestResult);
  assert.equal(hostResult.state.round, 2);
  assert.ok(hostResult.state.player2Deck[0].currentHP < 200);
  assert.equal(hostResult.playback.before.player2Deck[0].currentHP, 200);
  assert.ok(hostResult.playback.log.some(entry => entry.hpUpdates?.length));

  const recovered = once(guest, "connect");
  guest.io.engine.close();
  await recovered;
  assert.equal(guest.recovered, true);
  const synced = once(guest, "battleState");
  guest.emit("getBattleState", roomId);
  const [resumed] = await synced;
  assert.deepEqual(resumed.state, hostResult.state);
  assert.equal(resumed.playback.startsAt, hostResult.playback.startsAt);
  assert.deepEqual(resumed.history, []);
  assert.ok(resumed.playback.log.every(e => e.delay >= 1250));
  assert.equal(resumed.playback.endsAt - resumed.playback.startsAt, resumed.playback.log.reduce((sum, e) => sum + e.delay, 0));
  await delay(Math.max(0, hostResult.playback.endsAt - Date.now()) + 20);

  const stale = once(host, "battleState");
  confirm(host, 1, [move]);
  const [ignored] = await stale;
  assert.equal(ignored.state.round, 2);
  assert.equal(ignored.playback, undefined);
  assert.deepEqual(ignored.history.map(e => e.message), resumed.playback.log.map(e => e.message));
  assert.ok(ignored.history.every(e => e.round === 1 && !e.deckUpdates && !e.hpUpdates));
  assert.equal(ignored.confirmed["Player 1"], false);

  const next = Promise.all(clients.map(c => once(c, "battleState")));
  confirm(guest, 2);
  confirm(host, 2);
  const [[third], [otherThird]] = await next;
  assert.deepEqual(third, otherThird);
  assert.equal(third.state.round, 3);
  assert.equal(third.state.processingMoves, false);

  const knockout = once(guest, "battleState");
  confirm(host, 3, [{ ...move, move: { ...move.move, power: 10000 } }]);
  confirm(guest, 3);
  const [pending] = await knockout;
  assert.equal(pending.state.phase, "REPLACING");
  await delay(Math.max(0, pending.playback.endsAt - Date.now()) + 20);
  const early = once(host, "battleState");
  confirm(host, 4);
  assert.equal((await early)[0].confirmed["Player 1"], false);
  const replace = id => guest.emit("replaceFainted", { roomId, round: 4, ids: [id] });
  const invalid = once(guest, "battleState");
  replace("partner");
  assert.equal((await invalid)[0].state.phase, "REPLACING");
  const sent = Promise.all(clients.map(c => once(c, "battleState")));
  replace("reserve");
  const [[left], [right]] = await sent;
  assert.deepEqual(left, right);
  assert.equal(left.state.phase, "SELECTING");
  assert.equal(left.state.round, 4);
  assert.equal(left.state.player2Deck[0].deckid, "reserve");
});

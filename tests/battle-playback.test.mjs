import assert from "node:assert/strict";
import test from "node:test";
import { createBattleAudio } from "../lib/battleEngine/battleAudio.ts";
import { eventDuration } from "../socket-server/src/battleEngine/playback.ts";

test("announcements slow down and long effects get extra reading time", () => {
  const event = {type: "move", message: "Strike!", delay: 1100};
  assert.equal(eventDuration(event), 1650);
  assert.ok(eventDuration({...event, message: "x".repeat(90)}) > eventDuration(event));
});

test("custom clips duck standard SFX for five seconds from playback, not request", async t => {
  let now = 0;
  t.mock.method(performance, "now", () => now);
  const clips = [];
  const original = globalThis.Audio;
  t.after(() => { if (original) globalThis.Audio = original; else delete globalThis.Audio; });
  globalThis.Audio = class {
    constructor(src) { this.src = src; clips.push(this); }
    play() { return new Promise((resolve, reject) => { this.start = resolve; this.fail = reject; }); }
    pause() { this.paused = true; }
  };
  const audio = createBattleAudio();
  audio.play({sound:"hit"});
  audio.play({moveSound:"special sound.mp3", sound:"hit"});
  assert.equal(clips[1].src, "/sounds/moves/special%20sound.mp3");
  now = 1000;
  clips[1].start();
  await Promise.resolve();
  assert.ok(clips[0].paused);
  now = 5999;
  audio.play({sound:"crit"});
  assert.equal(clips.length, 2);
  now = 6000;
  audio.play({sound:"hit"});
  assert.equal(clips.length, 3);
  audio.play({moveSound:"missing.mp3"});
  clips[3].fail();
  await Promise.resolve();
  await Promise.resolve();
  audio.play({sound:"miss"});
  assert.equal(clips.length, 5);
  audio.stop();
  assert.ok(clips[4].paused);
});

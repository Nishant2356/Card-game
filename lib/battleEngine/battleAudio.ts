import type { BattleLogEntry } from "../../app/types";

export function createBattleAudio() {
  let custom: HTMLAudioElement | undefined;
  let normal: HTMLAudioElement | undefined;
  let quietUntil = 0;

  function play(entry: BattleLogEntry) {
    if (entry.moveSound) {
      custom?.pause();
      const clip = new Audio("/sounds/moves/" + encodeURIComponent(entry.moveSound));
      custom = clip;
      clip.volume = 0.78;
      void clip.play().then(() => {
        if (custom !== clip) return;
        normal?.pause();
        quietUntil = performance.now() + 5000;
      }).catch(() => {
        if (custom === clip) custom = undefined;
      });
      return;
    }
    if (!entry.sound || performance.now() < quietUntil) return;
    normal?.pause();
    normal = new Audio("/sounds/battle/" + entry.sound + ".wav");
    normal.volume = 0.38;
    void normal.play().catch(() => {});
  }

  function stop() {
    custom?.pause();
    normal?.pause();
    custom = normal = undefined;
    quietUntil = 0;
  }

  return { play, stop };
}

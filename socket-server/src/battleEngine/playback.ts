import type { BattleLogEntry } from "../types";

export type BattleNote = Pick<BattleLogEntry, "type" | "message" | "sound" | "effectiveness"> & { round: number };

export function battleNote({ type, message, sound, effectiveness }: BattleLogEntry, round: number): BattleNote {
  return { round, type, message, sound, effectiveness };
}

// The server sends paced delays so both clients and the room clock agree.
export function eventDuration(event: BattleLogEntry) {
  const base = event.delay ?? 1100;
  const reading = Math.min(2450, 900 + 16 * event.message.length);
  return Math.max(Math.round(base * 1.25), reading, event.type === "move" ? 1650 : 1250);
}

import type { EffectType, StatusEffect } from "../types";

export const statusTypes = {
  paralysis: "PARALYZE",
  burn: "BURN",
  freeze: "FREEZE",
  poison: "POISON",
  sleep: "SLEEP",
} as const satisfies Record<StatusEffect["effectname"], EffectType>;

const aliases = new Map<string, StatusEffect["effectname"]>([
  ["paralyze", "paralysis"], ["paralyzed", "paralysis"], ["poisoned", "poison"],
  ["frozen", "freeze"], ["burned", "burn"], ["asleep", "sleep"],
]);

// Accept a single object for hand-edited moves and store an ordered list.
export function parseStatusEffects(value: unknown): StatusEffect[] | null {
  if (value == null) return [];
  const result: StatusEffect[] = [];
  for (const row of Array.isArray(value) ? value : [value]) {
    if (typeof row?.effectname !== "string") return null;
    const name = row.effectname.trim().toLowerCase();
    const effectname = aliases.get(name) ?? name;
    const accuracy = row.accuracy;
    if (!Object.prototype.hasOwnProperty.call(statusTypes, effectname) ||
        !Number.isFinite(accuracy) || accuracy < 0 || accuracy > 100) return null;
    result.push({ effectname: effectname as StatusEffect["effectname"], accuracy });
  }
  return result;
}

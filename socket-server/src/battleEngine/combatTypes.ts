export const combatTypes = ["Psyche", "Chaos", "Might", "Instinct", "Technique", "Resolve", "Dominion", "Divine"] as const;
export type CombatType = typeof combatTypes[number];

export const strengths: Record<CombatType, CombatType[]> = {
  Psyche: ["Chaos", "Might"],
  Chaos: ["Divine", "Dominion"],
  Might: ["Instinct", "Chaos"],
  Instinct: ["Psyche", "Technique"],
  Technique: ["Might", "Resolve"],
  Resolve: ["Psyche", "Divine"],
  Dominion: ["Resolve", "Technique"],
  Divine: ["Dominion", "Instinct"],
};

export function parseCombatType(value: unknown) {
  if (typeof value !== "string") return;
  return combatTypes.find(type => type.toLowerCase() === value.trim().toLowerCase());
}

export function matchup(move?: CombatType, defender?: CombatType) {
  if (!move || !defender) return 1;
  if (strengths[move]?.includes(defender)) return 1.5;
  return strengths[defender]?.includes(move) ? 0.75 : 1;
}

export function typeBonus(move?: CombatType, user?: CombatType) {
  return move && move === user ? 1.25 : 1;
}

export function typeMultiplier(move?: CombatType, user?: CombatType, defender?: CombatType) {
  return typeBonus(move, user) * matchup(move, defender);
}

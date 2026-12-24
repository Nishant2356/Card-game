// Shared by the server's hit log and the client's renderer table.
const strikes = [
  "giant_punch", "violet_nova", "fire_arrow", "spiral_sphere", "ice_fan",
  "serious_punch", "black_flash", "lapse_blue", "reversal_red", "annihilation_type",
] as const;

export type StrikeAnimation = typeof strikes[number];

export function strikeFor(name?: string): StrikeAnimation | undefined {
  return strikes.find(key => key === name);
}

// =============================================================================
// ABILITY REGISTRY — Mirrors include/constants/abilities.h in pokeemerald
// Every ability declares which battle lifecycle hooks it listens to.
// =============================================================================

import { AbilityDefinition } from "@/app/types";

export const ABILITIES = {
  boredom: {
    id: "boredom",
    name: "Boredom",
    description: "Start at -3 Attack on entry. Gain 1 Attack stage each turn until +2, and 1 extra stage when an active ally faints. Switching resets the buildup.",
    hooks: ["ON_SWITCH_IN", "ON_TURN_END", "ON_ALLY_FAINT"],
  },
  shadow_swap: {
    id: "shadow_swap",
    name: "Shadow Swap",
    description: "On entry, copy one ability from a random active opponent until you switch out. The opponent keeps their ability.",
    hooks: ["ON_SWITCH_IN"],
  },
  // ── Switch-in abilities ─────────────────────────────────────────────────
  intimidate: {
    id: "intimidate",
    name: "Intimidate",
    description: "Lowers all opposing active fighters' Attack by 1 stage on entry.",
    hooks: ["ON_SWITCH_IN"],
  },

  // ── Immunity / Absorption abilities ─────────────────────────────────────
  water_absorb: {
    id: "water_absorb",
    name: "Water Absorb",
    description: "Heals 25% max HP instead of taking damage from Water moves.",
    hooks: ["IMMUNITY"],
  },
  volt_absorb: {
    id: "volt_absorb",
    name: "Volt Absorb",
    description: "Heals 25% max HP instead of taking damage from Lightning moves.",
    hooks: ["IMMUNITY"],
  },
  flash_fire: {
    id: "flash_fire",
    name: "Flash Fire",
    description: "Absorbs Fire moves and boosts own Fire moves by 50%.",
    hooks: ["IMMUNITY"],
  },
  levitate: {
    id: "levitate",
    name: "Levitate",
    description: "Grants immunity to ground/normal shockwave attacks.",
    hooks: ["IMMUNITY"],
  },

  // ── Move-blocking abilities ─────────────────────────────────────────────
  damp: {
    id: "damp",
    name: "Damp",
    description: "Prevents self-destruction / explosion moves on the field.",
    hooks: ["ON_MOVE_PREVENTED"],
  },
  inner_focus: {
    id: "inner_focus",
    name: "Inner Focus",
    description: "Prevents the fighter from flinching.",
    hooks: ["ON_MOVE_PREVENTED"],
  },

  // ── Contact abilities ───────────────────────────────────────────────────
  static: {
    id: "static",
    name: "Static",
    description: "30% chance to paralyze attackers that make physical contact.",
    hooks: ["ON_CONTACT"],
  },
  flame_body: {
    id: "flame_body",
    name: "Flame Body",
    description: "30% chance to burn attackers that make physical contact.",
    hooks: ["ON_CONTACT"],
  },
  poison_point: {
    id: "poison_point",
    name: "Poison Point",
    description: "30% chance to poison attackers that make physical contact.",
    hooks: ["ON_CONTACT"],
  },
  rough_body: {
    id: "rough_body",
    name: "Rough Body",
    description: "Each direct contact hit costs the attacker 1/8 of its maximum HP, even on a knockout.",
    hooks: ["ON_CONTACT"],
  },
  rough_skin: {
    id: "rough_skin",
    name: "Rough Skin",
    description: "Deals 1/16 max HP recoil to attackers that make contact.",
    hooks: ["ON_CONTACT"],
  },

  // ── Secondary-effect modifiers ──────────────────────────────────────────
  serene_grace: {
    id: "serene_grace",
    name: "Serene Grace",
    description: "Doubles the chance of secondary effects triggering.",
    hooks: ["ON_TURN_START"],
  },
  shield_dust: {
    id: "shield_dust",
    name: "Shield Dust",
    description: "Blocks all secondary effects of incoming damaging moves.",
    hooks: ["ON_DAMAGE_TAKEN"],
  },

  // ── End-of-turn abilities ───────────────────────────────────────────────
  speed_boost: {
    id: "speed_boost",
    name: "Speed Boost",
    description: "Raises Speed by 1 stage at the end of every turn.",
    hooks: ["ON_TURN_END"],
  },
  shed_skin: {
    id: "shed_skin",
    name: "Shed Skin",
    description: "33% chance to cure primary status condition at end of turn.",
    hooks: ["ON_TURN_END"],
  },
  rain_dish: {
    id: "rain_dish",
    name: "Rain Dish",
    description: "Restores 1/16 max HP at the end of each turn.",
    hooks: ["ON_TURN_END"],
  },
  gear_change: {
    id: "gear_change",
    name: "Gear Change",
    description: "While active, raise one random stat by 1 stage at the end of every third round. Includes Accuracy and Evasion. Up to 5 boosts per battle.",
    hooks: ["ON_TURN_END"],
  },
  chakra_restore: {
    id: "chakra_restore",
    name: "Chakra Restore",
    description: "While active, reset all your stat boosts and penalties except evasion at the end of every fifth round.",
    hooks: ["ON_TURN_END"],
  },
  hailstorm: {
    id: "hailstorm",
    name: "Hailstorm",
    description: "On entry, summon or refresh Blizzard for 3 turns. Active foes lose 1/16 of max HP at each turn end. Your ice moves deal 20% more damage.",
    hooks: ["ON_SWITCH_IN"],
  },
  regeneration: {
    id: "regeneration",
    name: "Regeneration",
    description: "Regenerates 5% of max HP at the end of every turn.",
    hooks: ["ON_TURN_END"],
  },

  // ── On-faint / Knockout abilities ───────────────────────────────────────
  moxie: {
    id: "moxie",
    name: "Moxie",
    description: "Raises Attack by 1 stage after knocking out an opponent.",
    hooks: ["ON_FAINT"],
  },

  // ── Anime Crossover Abilities (using the exact same hook architecture) ──
  limitless: {
    id: "limitless",
    name: "Limitless",
    description: "Takes 80% less damage from incoming contact moves.",
    hooks: ["ON_DAMAGE_TAKEN"],
  },
  six_eyes: {
    id: "six_eyes",
    name: "Six Eyes",
    description: "Increases critical hit chance by 20%.",
    hooks: ["ON_TURN_START"],
  },
  ackerman_instincts: {
    id: "ackerman_instincts",
    name: "Ackerman Instincts",
    description: "Raises Attack by 1 stage at the end of every turn.",
    hooks: ["ON_TURN_END"],
  },
  sun_breathing: {
    id: "sun_breathing",
    name: "Sun Breathing",
    description: "Raises Attack by 1 stage when taking damage below 50% HP.",
    hooks: ["ON_DAMAGE_TAKEN"],
  },
} as const satisfies Record<string, AbilityDefinition>;

export type AbilityId = keyof typeof ABILITIES;

export function getAbilityDefinition(id: string | null | undefined): AbilityDefinition | null {
  if (!id) return null;
  return (ABILITIES as Record<string, AbilityDefinition>)[id] ?? null;
}

/**
 * Resolves an ability ID from either `ability.id` or by normalizing `ability.name`
 * (e.g. "Six Eyes" -> "six_eyes") so legacy DB rows still work.
 */
export function resolveAbilityId(
  ability: { id?: string; name?: string } | null | undefined
): string | null {
  if (!ability) return null;
  if (ability.id) return ability.id;
  if (!ability.name) return null;
  return ability.name.trim().toLowerCase().replace(/\s+/g, "_");
}

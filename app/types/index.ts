// =============================================================================
// ANIME CLASH — Type System v2
// Built to mirror Pokémon Emerald's battle engine architecture.
// Every type has a clear role; nothing is duplicated across files.
// =============================================================================

// ---------------------------------------------------------------------------
// PRIMITIVES
// ---------------------------------------------------------------------------

export type PlayerType = "Player 1" | "Player 2";

/** Stage keys include battle-only accuracy and evasiveness. */
export type StatName = "spAttack" | "spDefense" | "hp" | "attack" | "defense" | "speed" | "accuracy" | "evasiveness";

/**
 * Stat stage values (-6 to +6), exactly like Pokémon.
 * Stage 0 = no modifier. Applied via STAGE_MULTIPLIERS in statStages.ts.
 */
export type StatStages = Record<StatName, number>;

/** Primary status conditions — only one can be active at a time. */
export type StatusCondition =
  | "burn"       // lose 1/8 max HP per turn, physical ATK halved
  | "paralysis"  // 25% chance to skip move, Speed quartered
  | "poison"     // lose 1/8 max HP per turn
  | "sleep"      // unable to move; cured after 1-4 turns
  | "freeze"     // unable to move; thaw chance each turn
  | "flinch"     // skip this turn's move (cleared next turn)
  | null;

// ---------------------------------------------------------------------------
// MOVE ELEMENT (type system — like Fire / Water in Pokémon)
// ---------------------------------------------------------------------------

export type MoveElement =
  | "normal"
  | "fire"
  | "ice"
  | "water"
  | "lightning"
  | "dark"
  | "psychic"
  | "holy"
  | "physical_force" // pure physical (no elemental)
  | "void";

// ---------------------------------------------------------------------------
// MOVE EFFECTS (secondary effects, each with their own chance roll)
// ---------------------------------------------------------------------------

/**
 * What kind of secondary effect the move can apply.
 * This maps directly to Pokémon's secondaryEffectChance system:
 * each MoveEffect has its own independent `chance` roll.
 */
export type EffectType =
  | "BURN"        // e.g. Flamethrower: 10% burn
  | "PARALYZE"    // e.g. Thunderbolt: 10% paralysis
  | "POISON"      // e.g. Sludge Bomb: 30% poison
  | "SLEEP"       // status-only sleep move
  | "FREEZE"      // e.g. Ice Beam: 10% freeze
  | "FLINCH"      // e.g. Rock Slide: 30% flinch
  | "STAT_CHANGE" // e.g. Crunch: 20% DEF drop; Nasty Plot: +2 SpATK self
  | "HEAL"        // e.g. Drain moves, Leech Seed tick
  | "RECOIL";     // e.g. Double-Edge: user takes 1/3 dmg dealt

export type DurationEffectRule = {
  type: "hpeffect" | string;
  amount: number; // percentage of maxHP per turn (e.g. 10 = 10%)
  mode?: "damage" | "heal";
};

export type ActiveDurationEffect = {
  id: string;
  moveName: string;
  type: "hpeffect" | string;
  amount: number;
  mode?: "damage" | "heal";
  turnsRemaining: number;
};

/**
 * A single secondary effect on a move.
 * A move can have MULTIPLE of these (each rolled independently).
 *
 * @example Flamethrower:
 *   effects: [{ type: "BURN", chance: 10, target: "TARGET" }]
 *
 * @example Crunch:
 *   effects: [{ type: "STAT_CHANGE", chance: 20, target: "TARGET",
 *               statChanges: [{ stat: "defense", stages: -1 }] }]
 */
export type StatusEffect = { effectname: Exclude<StatusCondition, "flinch" | null>; accuracy: number };

export type MoveEffect = {
  type: EffectType;
  chance: number;           // 0–100 (like secondaryEffectChance in Pokémon)
  target: "SELF" | "TARGET" | "PARTY_MEMBER";
  statChanges?: { stat: StatName; stages: number }[]; // only for STAT_CHANGE
  healFraction?: number;    // e.g. 0.5 for Drain Punch (50% of damage dealt)
  recoilFraction?: number;  // e.g. 0.33 for Double-Edge
};

// ---------------------------------------------------------------------------
// MOVE CATEGORY & TARGET
// ---------------------------------------------------------------------------

/** Whether the move deals damage, applies a status, or both. */
export type MoveCategory = "DAMAGE" | "STATUS" | "DAMAGE_STATUS" | "EXCEPTION";

/**
 * Who the move targets.
 * Maps to your old `targetTypes` string[]; now a strict union.
 */
export type MoveTarget =
  | "SINGLE"        // player picks one target
  | "DOUBLE"        // player picks two targets
  | "SELECT"        // flexible: player picks 1 or more targets
  | "ALL_ENEMIES"   // hits all enemy active cards
  | "ALL"           // hits everyone on the field (except self)
  | "SELF"          // only affects the user
  | "PARTY_MEMBER"; // the user's partner card

// ---------------------------------------------------------------------------
// MOVE
// ---------------------------------------------------------------------------

/**
 * Full move definition — the equivalent of `struct BattleMove` in Pokémon Emerald.
 * Stored in the DB (Prisma `Move` model) and fetched once per battle.
 *
 * Key design: `effects[]` replaces the old `affectedStats` / `affectedStats2` split.
 * Each effect carries its own chance, type, and target — no ambiguity.
 */
export type Move = {
  combatType?: import("../../socket-server/src/battleEngine/combatTypes").CombatType;
  id: number | "swap";
  name: string;

  // Classification
  element: MoveElement;             // elemental type (Fire, Water, etc.)
  category: MoveCategory;           // DAMAGE | STATUS | DAMAGE_STATUS | EXCEPTION
  moveType: "physical" | "special"; // determines which stat formula to use

  // Battle mechanics
  power: number;                    // base power (0 for STATUS moves)
  accuracy: number;                 // 0–100; 0 = always hits
  priority: number;                 // move order bracket: -3 to +3 (default 0)
  target: MoveTarget;               // targeting mode
  contact: boolean;                 // true → triggers contact-based abilities (Static, etc.)
  statuseffects?: StatusEffect[];
  effects: MoveEffect[];            // ALL secondary effects (each rolled independently)
  healAmount: number;               // flat HP restored (for pure healing moves)
  duration: number;                 // how many turns a persistent effect lasts
  cooldown?: number;                // turns before this move can be used again (0 = none)

  // Multimedia
  moveSound?: string;
  animation?: string;
  description?: string;

  // Metadata
  relatedCharacters: { characterid: number; name: string }[];
  createdAt: string;
  updatedAt: string;

  // ---------------------------------------------------------------------------
  // LEGACY COMPAT — kept so existing DB rows still parse without crashing.
  // Will be removed in Step 7 (server-side engine refactor).
  // ---------------------------------------------------------------------------
  /** @deprecated Use `effects` with type STAT_CHANGE instead. */
  affectedStats?: { stat: string; stage?: number; stages?: number; amount?: number }[];
  /** Applies to the partner for supportpartymember, otherwise to the caster for selfsupport. */
  affectedStats2?: { stat: string; stage?: number; stages?: number; amount?: number }[];
  /** Self buffs when affectedStats2 is empty or used for the partner. */
  selfeffects?: { stat: string; stage?: number; stages?: number; amount?: number }[];
  /** Per-turn duration effects applied when `roles` includes "durationeffect". */
  durationeffects?: DurationEffectRule[];
  /** @deprecated Use `target` (MoveTarget) instead. */
  targetTypes?: string[];
  /** @deprecated Use `category` and `target` instead. */
  categories?: string[];
  /** @deprecated Use `effects` instead. */
  roles?: string[];
  /** @deprecated Use `healAmount` (camelCase). */
  healamount?: number;
};

// ---------------------------------------------------------------------------
// ABILITY
// ---------------------------------------------------------------------------

/**
 * When in the turn lifecycle this ability hook fires.
 * Mirrors all `ABILITYEFFECT_*` case IDs from Pokémon's AbilityBattleEffects().
 */
export type AbilityHookType =
  | "ON_SWITCH_IN"      // Intimidate, Drizzle, Sand Stream
  | "ON_TURN_START"     // checked before moves are executed
  | "ON_MOVE_PREVENTED" // Damp (blocks Explosion), Soundproof
  | "IMMUNITY"          // Water Absorb, Volt Absorb, Flash Fire
  | "ON_CONTACT"        // Static, Flame Body, Rough Skin, Poison Point
  | "ON_DAMAGE_TAKEN"   // Color Change, Justified, Anger Point
  | "ON_TURN_END"       // Speed Boost, Shed Skin, Rain Dish
  | "ON_ALLY_FAINT"
  | "ON_FAINT";         // Moxie, Soul Heart

/**
 * A single ability definition (stored as a constant, not in the DB).
 * Characters reference abilities by `id` string.
 */
export type AbilityDefinition = {
  id: string;                 // unique key e.g. "intimidate", "static", "speed_boost"
  name: string;               // display name e.g. "Intimidate"
  description: string;        // tooltip text
  hooks?: AbilityHookType[];  // which phases this ability listens to
};

/** A character can have any number of passive abilities, all active in battle. */
export type CharacterAbilities = AbilityDefinition[];

// ---------------------------------------------------------------------------
// CHARACTER (static definition — lives in the DB)
// ---------------------------------------------------------------------------

export type BaseStats = {
  spAttack?: number;
  spDefense?: number;
  hp: number;
  attack: number;
  defense: number;
  speed: number;
};

/**
 * Static character data, fetched from the DB once.
 * `baseStats` are the unmodified values; live values during battle
 * are stored on `BattleCard` (which also holds stat stages).
 *
 * NOTE: `stats` is kept as a legacy alias pointing at the same values.
 * Existing code using `character.stats` continues to work.
 */
export type Character = {
  combatType?: import("../../socket-server/src/battleEngine/combatTypes").CombatType;
  id: number;
  name: string;
  title: string;
  universe: string;
  image: string;
  baseStats: BaseStats;
  movePool: Move[];
  abilities: CharacterAbilities;
  theme: {
    primaryColor: string;
    secondaryColor: string;
    borderColor: string;
    glowColor: string;
  };

  // ---------------------------------------------------------------------------
  // LEGACY COMPAT — `stats` alias so existing code using character.stats
  // doesn't crash. The API route will populate BOTH fields from the same data.
  // ---------------------------------------------------------------------------
  /** @deprecated Use `baseStats` instead. */
  stats?: BaseStats;
};

// ---------------------------------------------------------------------------
// BATTLE CARD (live instance of a character in a battle)
// ---------------------------------------------------------------------------

/**
 * One character's live state during a battle.
 * This is the new, richer replacement for the old `Deck` type.
 *
 * Think of this as the `gBattleMons[battlerId]` struct in Pokémon Emerald —
 * it holds the character reference PLUS all mutable battle state.
 */
export type BattleCard = {
  crystalClone?: boolean;
  gearChangeCount?: number;
  substituteHP?: number;
  copiedAbility?: AbilityDefinition;
  deckid: string;
  player: PlayerType;
  character: Character & { selectedMoves: Move[] };

  // HP (separated from currentStats so they're never out of sync)
  maxHP: number;
  currentHP: number;

  // Live stats (recalculated from baseStats + statStages each time stages change)
  currentStats: BaseStats;

  // Stat stages (-6 to +6), recalculated into currentStats via STAGE_MULTIPLIERS
  statStages: StatStages;

  // Status
  status: StatusCondition;

  // Which ability slot is active ("special" | "hidden")
  // null = not yet triggered (abilities trigger on switch-in)
  activeAbility: "special" | "hidden" | null;

  // Ability-specific state flags (add more as abilities are implemented)
  flashFireActive?: boolean; // Flash Fire — boosts own Fire moves after absorbing one
  hasFlinched?: boolean;     // set by FLINCH effect; cleared at start of next turn
  sleepTurns?: number;       // how many turns remaining of sleep
  moveCooldowns?: { [moveName: string]: number }; // remaining cooldown turns per move
  lockedMoveIds?: Move["id"][];
  activeDurationEffects?: ActiveDurationEffect[]; // per-turn duration effects (e.g. Blizzard hpeffect)
};

/**
 * @deprecated Use `BattleCard` instead.
 * Kept as a type alias so the existing battle-page code doesn't break.
 * Will be migrated in Step 9 (UI replay refactor).
 */
export type Deck = {
  statStages?: Partial<StatStages>;
  status?: StatusCondition;
  crystalClone?: boolean;
  gearChangeCount?: number;
  substituteHP?: number;
  copiedAbility?: AbilityDefinition;
  lockedMoveIds?: Move["id"][];
  deckid: string;
  player: PlayerType;
  character: Character & { selectedMoves: any[] };
  maxHP: number;
  currentStats: any;
};

// ---------------------------------------------------------------------------
// LEGACY ABILITY — simple display object used by BattleCard component
// ---------------------------------------------------------------------------

/**
 * @deprecated Use `AbilityDefinition` for engine logic.
 * This simple shape is kept for the BattleCard component's tooltip display.
 */
export type Ability = { name: string; description: string };

// ---------------------------------------------------------------------------
// TARGETING
// ---------------------------------------------------------------------------

export type TargetDetails = {
  deckid: string;
  character: Character;
  player: PlayerType;
  targetIndex: number; // deck index at selection time, including reserves for revival
};

// ---------------------------------------------------------------------------
// SELECTED MOVE (a player's choice for one of their active cards)
// ---------------------------------------------------------------------------

export type SelectedMove = {
  deckid: string;     // deckid of the move-maker / switching-out card
  player: PlayerType;
  moveMaker: Character;
  targets: TargetDetails[];
  move: Move;
  actionType?: "move" | "swap";
  swapTarget?: {
    activeIndex: number;
    benchIndex: number;
    benchDeckid: string;
    benchCharacterName: string;
  };
};

// ---------------------------------------------------------------------------
// STAT EFFECT (legacy persistent buff/debuff — ticked each round)
// ---------------------------------------------------------------------------

/**
 * A currently-active persistent stat effect lasting N turns.
 * This system is kept for backward compat; it will be replaced
 * by StatStages + BattleCard.status in Step 2 / Step 7.
 */
export type StatEffect = {
  id: string;
  moveDetails: Move;
  affectedStats: { stat: string; stage?: number; stages?: number; amount?: number }[];
  duration: number;
  targets: TargetDetails[];
};

// ---------------------------------------------------------------------------
// BATTLE LOG (UI replay queue — populated by processTurn() in Step 7)
// ---------------------------------------------------------------------------

/**
 * One entry in the battle event log — replayed sequentially by the client
 * with configurable delays between entries.
 *
 * Equivalent to the `BattleScript_*` subroutine push in Pokémon Emerald:
 * the engine queues events, the UI dequeues and displays them in order.
 */
export type BattleLogSound =
  | "hit"
  | "crit"
  | "miss"
  | "stat_up"
  | "stat_down"
  | "faint"
  | "status"
  | "ability";

export type FieldAnimation = { name: string; until: number; side?: PlayerType };

export type BattleLogEntry = {
  castAnimation?: "compass_needle";
  strikeAnimation?: import("../../socket-server/src/battleEngine/strikeAnimations").StrikeAnimation;
  shattersIce?: boolean;
  stageUpdates?: { deckid: string; stat: StatName; delta: number }[];
  effectiveness?: number;
  fieldAnimation?: FieldAnimation;
  lotusExpired?: PlayerType;
  weatherUpdate?: BattleField["weather"] | null;
  hailHit?: string;
  statusUpdate?: { deckid: string; status: StatusCondition };
  substituteUpdate?: { deckid: string; hp: number };
  type: "move" | "effect" | "ability" | "faint" | "miss" | "swap" | "crit" | "status";
  message: string;
  actorDeckid?: string;      // who caused this event
  targetDeckids?: string[];  // who was affected
  delay?: number;            // ms to wait before showing next entry
  sound?: BattleLogSound;    // GBA-style battle SFX
  moveSound?: string;        // optional custom move sound in /sounds/moves/
  hpUpdates?: { deckid: string; currentHP: number }[]; // live HP bar updates during replay
  deckUpdates?: { player1Deck: Deck[]; player2Deck: Deck[] }; // live swap updates during replay
};

// ---------------------------------------------------------------------------
// GAME PHASE
// ---------------------------------------------------------------------------

export type GamePhase =
  | "REPLACING"  // choose healthy reserves before selecting moves
  | "SELECTING"   // players are picking moves
  | "PROCESSING"  // server is running processTurn()
  | "END_TURN"    // end-of-turn effects (abilities, status ticks)
  | "GAME_OVER";  // one side has no active cards left

// ---------------------------------------------------------------------------
// GAME STATE (source of truth)
// ---------------------------------------------------------------------------

export type BattleField = {
  // Inclusive round numbers. Replacement phases do not advance the clock.
  lotusUntil: Partial<Record<PlayerType, number>>;
  weather?: { kind: "blizzard"; owner: PlayerType; caster: string; until: number };
};

export type GameState = {
  fieldAnimations?: FieldAnimation[];
  field?: BattleField;
  // Decks (Deck[] kept for compat; will migrate to BattleCard[] in Step 9)
  player1Deck: Deck[];
  player2Deck: Deck[];

  // Faint tracking
  faintedPlayer1: { [deckid: string]: boolean };
  faintedPlayer2: { [deckid: string]: boolean };
  activePlayer1Count: number;
  activePlayer2Count: number;

  // Turn state
  turn: PlayerType;
  round: number;
  phase?: GamePhase;           // optional until Step 7 wires it in
  winner?: PlayerType | null;  // set when game ends

  // Current selections
  selectedMoves: SelectedMove[];

  // Visual effects
  glowingCards: { moveMaker: string | null; targets: string[] };

  // Flags
  teamsLoaded: boolean;
  processingMoves: boolean;

  // Battle log (populated by processTurn(), replayed by client in Step 9)
  log?: BattleLogEntry[];

  // Field-position duration effects keyed by "${player}-${slotIndex}" (e.g. "Player 2-0")
  slotDurationEffects?: Record<string, ActiveDurationEffect[]>;
};

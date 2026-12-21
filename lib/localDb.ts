import { parseCombatType } from "../socket-server/src/battleEngine/combatTypes";
import { battleStats } from "../socket-server/src/battleEngine/statStages";
// =============================================================================
// LOCAL JSON DATA SOURCE — Fast zero-DB testing layer backed by prisma/backup-db.json
// Reads fresh from disk so entries added via /admin-entry appear immediately.
// =============================================================================

import fs from "node:fs";
import path from "node:path";

const BACKUP_DB_PATH = path.join(process.cwd(), "prisma", "backup-db.json");

type Reference = { id: number; name: string };
type BackupDb = { characters: any[]; moves: any[] };

export function nextId(entries: Reference[]) {
  return Math.max(0, ...entries.map(entry => entry.id)) + 1;
}

export function resolvePool(pool: Partial<Reference>[], moves: Reference[]) {
  if (!Array.isArray(pool)) return null;
  const result = new Map<number, Reference>();
  for (const ref of pool) {
    const move = ref?.id == null
      ? moves.find(m => m.name === ref?.name)
      : moves.find(m => m.id === ref.id);
    if (!move) return null;
    result.set(move.id, { id: move.id, name: move.name });
  }
  return [...result.values()];
}

function indexPools(db: BackupDb) {
  const owners = new Map<number, { characterid: number; name: string }[]>();
  for (const move of db.moves) owners.set(move.id, []);
  for (const character of db.characters) {
    const refs = resolvePool(character.movePool ?? [], db.moves);
    if (!refs) throw new Error("Unknown move in pool for " + character.name);
    character.movePool = refs;
    for (const ref of refs) {
      owners.get(ref.id)!.push({ characterid: character.id, name: character.name });
    }
  }
  for (const move of db.moves) move.relatedCharacters = owners.get(move.id);
  return db;
}

export function readBackupDb(): BackupDb {
  return indexPools(JSON.parse(fs.readFileSync(BACKUP_DB_PATH, "utf8")));
}

export function writeBackupDb(data: BackupDb) {
  const temp = BACKUP_DB_PATH + "." + process.pid + ".tmp";
  try {
    fs.writeFileSync(temp, JSON.stringify(indexPools(data), null, 2) + "\n");
    fs.renameSync(temp, BACKUP_DB_PATH);
  } finally {
    if (fs.existsSync(temp)) fs.unlinkSync(temp);
  }
}

export function getRosterCharacters() {
  const db = readBackupDb();
  const moves = new Map(db.moves.map(move => [move.id, moveDetails(move)]));
  return db.characters.map(character => ({
    ...character,
    image: character.image?.trim() || "/images/duel-courtyard.webp",
    combatType: parseCombatType(character.combatType),
    movePool: character.movePool.map(({ id }: Reference) => {
      const move = moves.get(id);
      return { ...move, type: move.moveType };
    }),
  }));
}

// Only battle setup uses level-scaled stats. The roster shows the saved base values.
export function getLocalCharacters() {
  return getRosterCharacters().map(character => ({
    ...character,
    stats: battleStats(character.stats),
  }));
}

const V2_MOVE_OVERRIDES: Record<string, any> = {
  "Contorted Dodge": {
    element: "normal",
    category: "STATUS",
    priority: 1,
    target: "SELF",
  },
  "Cursed Blood Mist": {
    element: "dark",
    category: "STATUS",
    priority: 0,
    target: "ALL",
    moveEffects: [{ type: "POISON", chance: 100, target: "TARGET" }],
  },
  "Compass Needle": {
    element: "physical_force",
    category: "DAMAGE_STATUS",
    priority: 1,
    target: "SINGLE",
  },
  "Hollow Purple": {
    element: "void",
    category: "DAMAGE_STATUS",
    priority: 0,
    target: "SINGLE",
    moveEffects: [
      {
        type: "STAT_CHANGE",
        chance: 30,
        target: "TARGET",
        statChanges: [{ stat: "defense", stages: -1 }],
      },
    ],
  },
};

export function getLocalMoves() {
  return readBackupDb().moves.map(moveDetails);
}

function moveDetails(m: any) {
  const override = V2_MOVE_OVERRIDES[m.name];
  const moveEffects = override?.moveEffects ?? m.moveEffects;
  return {
    ...m,
    combatType: parseCombatType(m.combatType),
    ...(override ?? {}),
    affectedStats: m.affectedStats as { stat: string; stage?: number; amount?: number }[],
    affectedStats2: m.affectedStats2 as { stat: string; stage?: number; amount?: number }[],
    selfeffects: (m.selfeffects ?? []) as { stat: string; stage?: number; amount?: number }[],
    durationeffects: (m.durationeffects ?? []) as any[],
    effects:
      Array.isArray(moveEffects) && moveEffects.length > 0
        ? moveEffects
        : m.effects,
    healAmount: m.healamount ?? 0,
    cooldown: m.cooldown ?? 0,
  };
}

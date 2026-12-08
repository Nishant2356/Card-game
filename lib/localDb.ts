// =============================================================================
// LOCAL JSON DATA SOURCE — Fast zero-DB testing layer backed by prisma/backup-db.json
// Reads fresh from disk so entries added via /admin-entry appear immediately.
// =============================================================================

import fs from "node:fs";
import path from "node:path";

const BACKUP_DB_PATH = path.join(process.cwd(), "prisma", "backup-db.json");

export function readBackupDb(): { characters: any[]; moves: any[] } {
  const raw = fs.readFileSync(BACKUP_DB_PATH, "utf8");
  return JSON.parse(raw);
}

export function writeBackupDb(data: { characters: any[]; moves: any[] }) {
  fs.writeFileSync(BACKUP_DB_PATH, JSON.stringify(data, null, 2) + "\n", "utf8");
}

export function getLocalCharacters() {
  const db = readBackupDb();
  return db.characters.map((char: any) => {
    const existingPool = Array.isArray(char.movePool) ? [...char.movePool] : [];
    const existingNames = new Set(existingPool.map((m: any) => m.name?.toLowerCase()));

    for (const m of db.moves) {
      const related: string[] = Array.isArray(m.relatedCharacters) ? m.relatedCharacters : [];
      const matchesChar =
        related.includes(String(char.id)) ||
        related.some((r) => r.toLowerCase() === String(char.name).toLowerCase());

      if (matchesChar && !existingNames.has(String(m.name).toLowerCase())) {
        existingPool.push({
          name: m.name,
          type: m.moveType || "physical",
          power: m.power ?? 0,
          accuracy: m.accuracy ?? 100,
          description: m.description || "",
        });
        existingNames.add(String(m.name).toLowerCase());
      }
    }

    return {
      ...char,
      movePool: existingPool,
    };
  });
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
  return readBackupDb().moves.map((m: any) => {
    const override = V2_MOVE_OVERRIDES[m.name];
    const moveEffects = override?.moveEffects ?? m.moveEffects;
    return {
      ...m,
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
  });
}

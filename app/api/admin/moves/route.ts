import { parseStatusEffects } from "@/socket-server/src/battleEngine/statusEffects";
import { parseCombatType } from "@/socket-server/src/battleEngine/combatTypes";
import { NextResponse } from "next/server";
import { nextId, readBackupDb, writeBackupDb } from "@/lib/localDb";

export async function GET() {
  const db = readBackupDb();
  return NextResponse.json(db.moves);
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const name = String(body.name || "").trim();
    if (!name) {
      return NextResponse.json({ error: "Move name is required" }, { status: 400 });
    }

    const db = readBackupDb();
    if (db.moves.some((m: any) => m.name.toLowerCase() === name.toLowerCase())) {
      return NextResponse.json({ error: "A move with this name already exists" }, { status: 409 });
    }

    const now = new Date().toISOString();
    const target = String(body.target || "SINGLE").toUpperCase();
    const category = String(body.category || "DAMAGE").toUpperCase();
    const moveEffects = Array.isArray(body.moveEffects) ? body.moveEffects : [];

    const statuseffects = parseStatusEffects(body.statuseffects);
    if (!statuseffects) {
      return NextResponse.json({ error: "Each status needs a valid effectname and a numeric accuracy from 0 to 100." }, { status: 400 });
    }

    const combatType = parseCombatType(body.combatType);
    if (body.combatType && !combatType) {
      return NextResponse.json({ error: "Unknown combat type" }, { status: 400 });
    }
    const newMove = {
      combatType,
      statuseffects,
      id: nextId(db.moves),
      name,
      categories: Array.isArray(body.categories) && body.categories.length > 0 ? body.categories : ["target"],
      roles: Array.isArray(body.roles) ? body.roles : [],
      effects: Array.isArray(body.effects) ? body.effects : [],
      affectedStats: Array.isArray(body.affectedStats) ? body.affectedStats : [],
      affectedStats2: Array.isArray(body.affectedStats2) ? body.affectedStats2 : [],
      selfeffects: Array.isArray(body.selfeffects) ? body.selfeffects : [],
      durationeffects: Array.isArray(body.durationeffects) ? body.durationeffects : [],
      element: body.element || "normal",
      category,
      priority: Number(body.priority ?? 0),
      target,
      moveEffects,
      power: Number(body.power ?? 0),
      accuracy: Number(body.accuracy ?? 100),
      healamount: Number(body.healamount ?? 0),
      cooldown: Number(body.cooldown ?? 0),
      targetTypes:
        Array.isArray(body.targetTypes) && body.targetTypes.length > 0
          ? body.targetTypes
          : [target.toLowerCase()],
      duration: Number(body.duration ?? 1),
      moveType: body.moveType === "special" ? "special" : "physical",
      contact: Boolean(body.contact),
      exceptionHandler: body.exceptionHandler ? String(body.exceptionHandler).trim() : null,
      moveSound: body.moveSound ? String(body.moveSound).trim() : null,
      animation: body.animation ? String(body.animation).trim() : null,
      relatedCharacters: [],
      description: body.description ? String(body.description).trim() : "",
      createdAt: now,
      updatedAt: now,
    };

    db.moves.push(newMove);
    writeBackupDb(db);

    return NextResponse.json(newMove, { status: 201 });
  } catch (err) {
    console.error("Failed to create move:", err);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}

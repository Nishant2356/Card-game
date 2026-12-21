import { parseCombatType } from "@/socket-server/src/battleEngine/combatTypes";
import { NextResponse } from "next/server";
import { nextId, resolvePool, readBackupDb, writeBackupDb } from "@/lib/localDb";

export async function GET() {
  const db = readBackupDb();
  return NextResponse.json(db.characters);
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const name = String(body.name || "").trim();
    if (!name) {
      return NextResponse.json({ error: "Character name is required" }, { status: 400 });
    }

    const db = readBackupDb();
    if (db.characters.some((c: any) => c.name.toLowerCase() === name.toLowerCase())) {
      return NextResponse.json(
        { error: "A character with this name already exists" },
        { status: 409 }
      );
    }

    const movePool = resolvePool(body.movePool ?? [], db.moves);
    if (!movePool) return NextResponse.json({ error: "Unknown move" }, { status: 400 });
    const now = new Date().toISOString();

    const stats = {
      hp: Number(body.stats?.hp ?? 90),
      attack: Number(body.stats?.attack ?? 80),
      defense: Number(body.stats?.defense ?? 75),
      spAttack: Number(body.stats?.spAttack ?? body.stats?.attack ?? 80),
      spDefense: Number(body.stats?.spDefense ?? body.stats?.defense ?? 75),
      speed: Number(body.stats?.speed ?? 85),
    };
    if (Object.values(stats).some(value => !Number.isInteger(value) || value < 1 || value > 255)) {
      return NextResponse.json({ error: "Base stats must be integers from 1 to 255" }, { status: 400 });
    }
    const combatType = parseCombatType(body.combatType);
    if (body.combatType && !combatType) {
      return NextResponse.json({ error: "Unknown combat type" }, { status: 400 });
    }
    const newCharacter = {
      combatType,
      id: nextId(db.characters),
      name,
      title: String(body.title || "Fighter").trim(),
      universe: String(body.universe || "Multiverse").trim(),
      image: String(body.image || "/images/landing-bg.png").trim(),
      description: String(body.description || "").trim(),
      stats,
      movePool,
      abilities: Array.isArray(body.abilities) ? body.abilities : [],
      theme: {
        primaryColor: body.theme?.primaryColor || "#6366f1",
        secondaryColor: body.theme?.secondaryColor || "#312e81",
        borderColor: body.theme?.borderColor || "#818cf8",
        glowColor: body.theme?.glowColor || "rgba(99, 102, 241, 0.7)",
      },
      createdAt: now,
      updatedAt: now,
    };

    db.characters.push(newCharacter);
    writeBackupDb(db);

    return NextResponse.json(newCharacter, { status: 201 });
  } catch (err) {
    console.error("Failed to create character:", err);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}

export async function PATCH(req: Request) {
  const { id, movePool } = await req.json();
  const db = readBackupDb();
  const character = db.characters.find(c => c.id === id);
  if (!character) return NextResponse.json({ error: "Character not found" }, { status: 404 });
  const refs = resolvePool(movePool, db.moves);
  if (!refs) return NextResponse.json({ error: "Invalid move pool" }, { status: 400 });
  character.movePool = refs;
  character.updatedAt = new Date().toISOString();
  writeBackupDb(db);
  return NextResponse.json(character);
}

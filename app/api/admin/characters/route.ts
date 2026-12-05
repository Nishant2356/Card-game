import { NextResponse } from "next/server";
import { readBackupDb, writeBackupDb } from "@/lib/localDb";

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

    const maxId = db.characters.reduce(
      (max: number, c: any) => (typeof c.id === "number" && c.id > max ? c.id : max),
      0
    );
    const now = new Date().toISOString();

    const newCharacter = {
      id: maxId + 1,
      name,
      title: String(body.title || "Fighter").trim(),
      universe: String(body.universe || "Multiverse").trim(),
      image: String(body.image || "/images/landing-bg.png").trim(),
      description: String(body.description || "").trim(),
      stats: {
        hp: Number(body.stats?.hp ?? 90),
        attack: Number(body.stats?.attack ?? 80),
        defense: Number(body.stats?.defense ?? 75),
        speed: Number(body.stats?.speed ?? 85),
      },
      movePool: Array.isArray(body.movePool) ? body.movePool : [],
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

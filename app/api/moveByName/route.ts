import { NextResponse } from "next/server";
import { getLocalMoves } from "@/lib/localDb";

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const namesParam = searchParams.get("names");

    if (!namesParam) {
      return NextResponse.json(
        { error: "Missing 'names' query parameter" },
        { status: 400 }
      );
    }

    const names = namesParam.split(",").map((n) => n.trim());
    const moves = getLocalMoves().filter((m: any) => names.includes(m.name));

    return NextResponse.json(moves);
  } catch (error) {
    console.error("Error fetching moves:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}

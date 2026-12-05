import { NextResponse } from "next/server";
import { getLocalCharacters } from "@/lib/localDb";

export async function GET() {
  const characters = getLocalCharacters();
  return NextResponse.json(characters);
}

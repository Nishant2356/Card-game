import { NextResponse } from "next/server";
import { getRosterCharacters } from "@/lib/localDb";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json(getRosterCharacters(), { headers: { "Cache-Control": "no-store" } });
}

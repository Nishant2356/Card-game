import { getRosterCharacters } from "@/lib/localDb";
import { getAbilityDefinition } from "@/lib/constants/abilities";
import Guide from "./Guide";
import type { Move } from "@/app/types";

import { connection } from "next/server";
export const metadata = { title: "Field Guide | Anime Clash" };

export default async function GuidePage() {
  if (process.env.NEXT_PUBLIC_ANDROID !== "1") await connection();
  const roster = getRosterCharacters().map(fighter => ({
    combatType: fighter.combatType, name: fighter.name, image: fighter.image, stats: fighter.stats,
    color: fighter.theme?.primaryColor ?? "#ff583d",
    abilities: fighter.abilities.map((a: { id: string; name: string; description: string }) => ({
      name: a.name,
      description: a.id === "six_eyes" ? "Adds 20 percentage points to critical hit chance." :
        a.description || getAbilityDefinition(a.id)?.description || "",
    })),
    moves: fighter.movePool.map((m: Move) => ({
      combatType: m.combatType, name: m.name, description: m.description, accuracy: m.accuracy, power: m.power,
      type: m.power ? m.moveType : "support", cooldown: m.cooldown ?? 0, target: m.targetTypes?.join(" / ") ?? m.target,
    })),
  }));
  return <Guide roster={roster}/>;
}

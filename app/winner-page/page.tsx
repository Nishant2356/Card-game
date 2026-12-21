"use client";

import { LastBattle } from "@/components/BattleJournal";
import { Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowRight, Trophy } from "lucide-react";
import { ArenaBrand, Sparks } from "@/components/ArenaFrame";

function Result() {
  const params = useSearchParams();
  const solo = params.get("mode") === "solo";
  const winner = params.get("winner")?.trim();
  return (
    <main className="arena-result" data-outcome={!winner ? "draw" : solo && winner === "Player 2" ? "loss" : "win"}>
      <Sparks/>
      <ArenaBrand/>
      <section>
        <span className="trophy-seal"><Trophy size={44} strokeWidth={1.4}/></span>
        <p className="result-label">{solo ? "Solo battle" : "Multiplayer"}</p>
        <h1>{solo ? winner === "Player 1" ? "Victory" : winner === "Player 2" ? "Defeat" : "Draw" : winner ? "Winner" : "Draw"}</h1>
        <p className="champion">{solo ? winner === "Player 1" ? "You defeated the Arena Bot." : winner === "Player 2" ? "Arena Bot won the duel." : "Both squads fell." : winner ? <><strong>{winner}</strong> wins the duel.</> : "The duel has ended."}</p>
        <Link className="arena-action" href={solo ? "/solo" : "/"}>Play again <ArrowRight size={17}/></Link>
        <LastBattle/>
        {solo && <Link className="block mt-5 underline" href="/">Back to arena</Link>}
      </section>
    </main>
  );
}

export default function WinnerPage() {
  return <Suspense fallback={<main className="arena-result"/>}><Result/></Suspense>;
}

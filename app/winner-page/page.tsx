"use client";

import { Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowRight, Trophy } from "lucide-react";
import { ArenaBrand } from "@/components/ArenaFrame";

function Result() {
  const winner = useSearchParams().get("winner")?.trim();
  return (
    <main className="arena-result">
      <ArenaBrand/>
      <section>
        <span className="trophy-seal"><Trophy size={44} strokeWidth={1.4}/></span>
        <p className="result-label">Match result</p>
        <h1>Battle over</h1>
        <p className="champion">{winner ? <><strong>{winner}</strong> wins the duel.</> : "The duel has ended."}</p>
        <Link className="arena-action" href="/">Play again <ArrowRight size={17}/></Link>
      </section>
    </main>
  );
}

export default function WinnerPage() {
  return <Suspense fallback={<main className="arena-result"/>}><Result/></Suspense>;
}

import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import type { ReactNode } from "react";

export function Sparks() {
  return <div aria-hidden="true" className="arena-sparks">
    {Array.from({length:26}, (_,i) => <i key={i} style={{
      left: (i*37%101)+"%", top: (i*53%111)+"%", animationDelay: -i*.69+"s",
      animationDuration: 5+i%8+"s"
    }}/>)}
  </div>;
}

export function ArenaBrand() {
  return <span className="arena-brand"><span aria-hidden="true" className="arena-stripes"><i/><i/><i/></span>Anime Clash</span>;
}

export function RoomStage({ children, navigation = false }: { children: ReactNode; navigation?: boolean }) {
  return (
    <main className="game-room">
      <Sparks/>
      <header><ArenaBrand/>{navigation && <Link href="/"><ArrowLeft size={15}/> Back to arena</Link>}</header>
      <div className="room-stage"><section className="room-panel">{children}</section></div>
    </main>
  );
}

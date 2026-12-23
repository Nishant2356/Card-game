import type { CSSProperties } from "react";
import { ChevronsDown, ChevronsUp } from "lucide-react";
import type { BattleLogEntry } from "@/app/types";
import styles from "./StatFlow.module.css";

const labels = {
  attack: "ATK", defense: "DEF", spAttack: "SpA", spDefense: "SpD",
  speed: "SPE", accuracy: "ACC", evasiveness: "EVA", evasion: "EVA", hp: "HP",
};

export type StatFrame = {
  updates: NonNullable<BattleLogEntry["stageUpdates"]>;
  elapsed: number;
  id: number;
};

// Mirroring just the light layers keeps the stage labels readable in both directions.
function Current({ up, strength }: { up: boolean; strength: number }) {
  return <div className={styles.current} data-up={up} style={{ "--strength": strength } as CSSProperties}>
    <div className={styles.sweep}>
      <div className={styles.wave}/>
      {[0,1,2].map(i => <i className={styles.chevron} key={i} style={{ "--i": i } as CSSProperties}/>)}
      {Array.from({ length: 10 + 4 * strength }, (_, i) =>
        <i className={styles.spark} key={i} style={{
          left: (3 + i * 37 % 94) + "%",
          "--wait": (i * 83 % 325) + "ms",
          "--drift": (i * 13 % 31 - 15) + "px",
          "--travel": (470 + i * 59 % 290) + "ms",
        } as CSSProperties}/>)}
    </div>
  </div>;
}

export function StatFlow({ frame, deckid }: { frame: StatFrame | null; deckid: string }) {
  const changes = frame?.updates.filter(c => c.deckid === deckid && c.delta !== 0);
  if (!frame || !changes?.length) return null;
  const ups = changes.filter(c => c.delta > 0);
  const downs = changes.filter(c => c.delta < 0);
  return <div key={frame.id} aria-hidden="true" className={styles.flow}
    style={{ "--seek": -frame.elapsed + "ms" } as CSSProperties}>
    {[ups, downs].map((group, i) => group.length > 0 && <Current key={i} up={i === 0}
      strength={Math.min(3, Math.max(...group.map(c => Math.abs(c.delta))))}/>)}
    <div className={styles.labels}>
      {changes.map(({ stat, delta }, i) => {
        const Arrow = delta > 0 ? ChevronsUp : ChevronsDown;
        return <span key={i} data-up={delta > 0}>
          <Arrow size={15} strokeWidth={3}/>{labels[stat]} {delta > 0 ? "+" : ""}{delta}
        </span>;
      })}
    </div>
  </div>;
}

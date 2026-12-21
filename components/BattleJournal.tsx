"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { ArrowDown, ArrowUp, ArrowLeftRight, Crosshair, History, ShieldAlert, Skull, Sparkles, Swords, X, Zap, Flame, Activity } from "lucide-react";
import type { BattleNote } from "@/socket-server/src/battleEngine/playback";
import styles from "./BattleJournal.module.css";

const kinds = {
  move: [Swords, "Move", "#ff9369"],
  ability: [Sparkles, "Ability", "#cc9bff"],
  crit: [Zap, "Critical", "#ffe371"],
  swap: [ArrowLeftRight, "Switch", "#62d5ff"],
  status: [Flame, "Status", "#ff9dcc"],
  miss: [Crosshair, "Miss", "#b8bfce"],
  faint: [Skull, "Knockout", "#ff6479"],
  effect: [Activity, "Effect", "#86dfff"],
  hit: [ShieldAlert, "Hit", "#ff806b"],
  stat_up: [ArrowUp, "Boost", "#68ebbf"],
  stat_down: [ArrowDown, "Drop", "#ffac72"],
  strong: [Zap, "Effective", "#ffe371"],
  resist: [ShieldAlert, "Resisted", "#91adff"],
} as const;

export function EventLine({ note }: { note: BattleNote }) {
  const rate = note.effectiveness ?? 1;
  const kind = note.type !== "effect" ? note.type : rate > 1 ? "strong" : rate < 1 ? "resist" : note.sound ?? "effect";
  const [Icon, label, color] = kinds[kind];
  return <div className={styles.line} style={{ "--tone": color } as CSSProperties}>
    <span className={styles.mark}><Icon size={17} aria-hidden/><b>{label}</b></span>
    <span>{note.message}</span>
  </div>;
}

const key = "anime-clash:last-battle";
export function saveBattle(notes: BattleNote[]) {
  try { sessionStorage.setItem(key, JSON.stringify(notes)); } catch { /* Storage may be disabled. */ }
}

export function LastBattle() {
  const [notes, setNotes] = useState<BattleNote[]>([]);
  useEffect(() => {
    try { setNotes(JSON.parse(sessionStorage.getItem(key) || "[]")); } catch { /* No saved log. */ }
  }, []);
  return notes.length ? <div className={styles.result}><BattleJournal notes={notes}/></div> : null;
}

export function BattleJournal({ notes }: { notes: BattleNote[] }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const feed = useRef<HTMLDivElement>(null);
  const follow = useRef(true);
  function latest() {
    if (feed.current) feed.current.scrollTop = feed.current.scrollHeight;
  }
  useEffect(() => {
    if (dialog.current?.open && follow.current) latest();
  }, [notes.length]);

  return <>
    <button type="button" aria-haspopup="dialog" aria-label="Open battle history" title="Battle history"
      className={styles.trigger} onClick={() => { dialog.current?.showModal(); follow.current = true; latest(); }}>
      <History size={17}/><span>Battle log</span>
    </button>
    <dialog ref={dialog} aria-label="Battle log" className={styles.dialog}
      onClick={e => { if (e.target === e.currentTarget) dialog.current?.close(); }}>
      <div className={styles.head}><History size={22}/> Battle log
        <button aria-label="Close battle log" onClick={() => dialog.current?.close()}><X size={21}/></button>
      </div>
      <div ref={feed} className={styles.feed} tabIndex={0} onScroll={({currentTarget: el}) => {
        follow.current = el.scrollHeight - el.scrollTop - el.clientHeight < 24;
      }}>
        {!notes.length && <p>Moves and effects will appear here as the battle unfolds.</p>}
        {notes.map((note, i) => <div key={i}>
          {notes[i-1]?.round !== note.round && <h3>Round {note.round}</h3>}
          <EventLine note={note}/>
        </div>)}
      </div>
      <button className={styles.latest} onClick={() => { follow.current = true; latest(); }}>Latest event <ArrowDown size={15}/></button>
    </dialog>
  </>;
}

export function LiveNotice({ notes }: { notes: BattleNote[] }) {
  const last = notes[notes.length - 1];
  return <div role="status" aria-atomic="true" className={styles.live}>
    {last && <EventLine key={notes.length} note={last}/>}
  </div>;
}

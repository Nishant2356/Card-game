"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ChristmasScene, Greeting, SantaHat } from "./ChristmasScene";
import { Download, Snowflake, BookOpen, ChevronsRight, DoorOpen, Plus, Swords, UserRound, UsersRound, X } from "lucide-react";
import "./menu.css";

function Title({ festive }: { festive: boolean }) {
  return <h1 aria-label="Anime Clash">
    <svg viewBox="-30 -12 496 255" aria-hidden="true" fillRule="evenodd">
      <g transform="translate(49 0) skewX(-15)">
        <path fill="#fff9e9" d="M0 103 24 0H85L94 103H61L60 86H37L33 103ZM42 63H59L56 21H52Z
          M100 103V0H136L156 48V0H186V103H151L130 55V103Z
          M192 0H225V103H192Z
          M231 103V0H272L286 46 301 0H341V103H311V48L296 92H275L261 48V103Z
          M347 0H426L420 25H379V39H415V62H379V78H421L414 103H347Z"/>
        <path transform="translate(0 110)" fill="url(#vermilion)" d="M18 0H85L81 29H36L33 33V75L37 79H83L77 108H14L0 93V18Z
          M90 0H124V79H158L151 108H90Z
          M156 108 181 0H239L252 108H219L217 89H193L189 108ZM198 66H215L211 22H208Z
          M274 0H342L337 26H292L289 29V39L329 46 341 59V91L324 108H255L260 81H304L308 78V68L269 61 256 48V17Z
          M348 0H380V40H402V0H435V108H402V68H380V108H348Z"/>
        <path fill="#ff4933" d="M-26 105 -3 29 -9 84Z M-45 105 -14 48 -32 100Z M175 236 444 220 378 231Z"/>
      </g>
      <defs><linearGradient id="vermilion" x2="0" y2="1"><stop stopColor="#ff6341"/><stop offset="1" stopColor="#ee221b"/></linearGradient></defs>
    </svg>
    {festive && <SantaHat/>}
  </h1>;
}

export default function LandingPage() {
  const rooms = useRef<HTMLDialogElement>(null);
  const [festive, setFestive] = useState(true);
  useEffect(() => {
    try { setFestive(localStorage.getItem("christmasTheme") !== "off"); }
    catch { /* Storage can be disabled in private browsing. */ }
  }, []);
  const toggleTheme = () => {
    setFestive(!festive);
    try { localStorage.setItem("christmasTheme", festive ? "off" : "on"); }
    catch { /* The switch still works for this visit. */ }
  };
  return <main className={festive ? "title-screen festive" : "title-screen"}>
    <div className="title-art" aria-hidden="true"/>
    {festive ? <ChristmasScene/> : <div className="cinders" aria-hidden="true">{Array.from({length:48},(_,i)=>
      <i key={i} style={{left:(i*37%101)+"%",top:(i*61%113)+"%",animationDelay:-i*.87+"s",animationDuration:5+i%9+"s"}}/>)}</div>}
    <button className="season-toggle" type="button" role="switch" aria-checked={festive} aria-label="Christmas theme" title="Christmas theme" onClick={toggleTheme}><Snowflake size={21}/><span/></button>
    <Link className="book-link" href="/guide" aria-label="Game guide" title="Game guide"><BookOpen/></Link>
    <section>
      <Title festive={festive}/>
      {festive && <Greeting/>}
      <div className="mode-list">
        <Link href="/solo"><UserRound/>Single Player<ChevronsRight/></Link>
        <button onClick={()=>rooms.current?.showModal()} aria-haspopup="dialog"><UsersRound/>Multiplayer<ChevronsRight/></button>
      </div>
      {process.env.NEXT_PUBLIC_ANDROID !== "1" && (
        <a className="apk-download" href="https://github.com/nishantGH23/Anime-Clash-Releases/releases/latest/download/Anime-Clash-1.3.1.apk">
          <Download size={17} aria-hidden="true"/> Download Android APK
        </a>
      )}
    </section>
    <dialog ref={rooms} aria-labelledby="room-title" onClick={e=>{if(e.target===rooms.current) rooms.current?.close()}}>
      <div>
        <button aria-label="Close" onClick={()=>rooms.current?.close()}><X/></button>
        <Swords color="#ff543c" size={34}/>
        <h2 id="room-title">Multiplayer</h2>
        <div className="mode-list">
          <Link href="/create-room-page"><Plus/>Create room<ChevronsRight/></Link>
          <Link href="/join-room-page"><DoorOpen/>Join room<ChevronsRight/></Link>
        </div>
      </div>
    </dialog>
  </main>;
}

"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { ArrowRight, AudioLines, Bot, BookOpen, DoorOpen, Layers3, Play, Swords, VolumeX, X, Zap } from "lucide-react";

const features = [
  { icon: Layers3, title: "Build your deck", text: "Assemble a squad of four fighters with complementary abilities." },
  { icon: Swords, title: "Challenge a rival", text: "Create a private room and face a friend in a head-to-head duel." },
  { icon: Zap, title: "Master your moves", text: "Time your attacks and swap fighters to turn the tide of battle." },
];

export default function LandingPage() {
  const guide = useRef<HTMLDialogElement>(null);
  const music = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);

  async function toggleMusic() {
    const track = music.current;
    if (!track) return;
    if (!track.paused) return track.pause();
    track.volume = 0.3;
    try { await track.play(); } catch { setPlaying(false); }
  }

  return (
    <main className="landing-arena" id="arena">
      <header className="landing-header">
        <a href="#arena" className="landing-brand"><span className="landing-mark" aria-hidden="true"><i/><i/><i/></span>ANIME CLASH</a>
        <nav aria-label="Main navigation"><a href="#arena" className="landing-active" aria-current="page">Arena</a><button onClick={() => guide.current?.showModal()}>How to play</button></nav>
        <button className="landing-sound" onClick={toggleMusic} aria-label="Arena music" aria-pressed={playing}>{playing ? <AudioLines size={16}/> : <VolumeX size={16}/>}<span>Sound {playing ? "on" : "off"}</span></button>
        <audio ref={music} preload="none" loop src="/sounds/background/background_music.mp3" onPlaying={() => setPlaying(true)} onPause={() => setPlaying(false)}/>
      </header>
      <section className="landing-hero" aria-labelledby="game-title">
        <div className="landing-art" aria-hidden="true"/>
        <div className="landing-shade"/>
        <div className="landing-embers" aria-hidden="true">{Array.from({length: 18}, (_, i) => <i key={i} style={{left: (15 + i * 29 % 85) + "%", top: (12 + i * 19 % 84) + "%", animationDelay: (-i * .87) + "s"}}/>)}</div>
        <div className="landing-copy">
          <div className="landing-kicker"><i/> Multiverse card arena</div>
          <h1 id="game-title">ANIME<br/><em>CLASH</em></h1>
          <p>Build your deck. Summon your legends.<br/>Challenge a rival in tactical 1v1 card battles.</p>
          <div className="landing-actions">
            <Link className="landing-play" href="/create-room-page"><Play size={16} fill="currentColor"/>Create room<ArrowRight size={17}/></Link>
            <Link className="landing-join" href="/join-room-page"><DoorOpen size={17}/>Join a room</Link>
            <Link className="landing-join landing-solo" href="/solo"><Bot size={18}/>Play vs Bot</Link>
          </div>
        </div>
        <div className="landing-caption" aria-hidden="true"><i/> THE CRIMSON RONIN</div>
      </section>
      <section className="landing-manual" aria-labelledby="manual-title">
        <div className="landing-sectionHead"><h2 id="manual-title"><i/>Battle briefing</h2><span/></div>
        <div className="landing-grid">{features.map(({icon: Icon,title,text}) => <article key={title}><div className="landing-icon"><Icon size={23} strokeWidth={1.6}/></div><div><h3>{title}</h3><p>{text}</p></div></article>)}</div>
      </section>
      <dialog className="landing-dialog" ref={guide} aria-labelledby="guide-title" onClick={e => {if (e.target === guide.current) guide.current?.close();}}>
        <div><button className="landing-close" onClick={() => guide.current?.close()} aria-label="Close guide"><X/></button>
          <BookOpen color="#ff5645"/><h2 id="guide-title">How to play</h2>
          <ol><li><strong>Choose your opponent</strong>Play vs Bot for a solo match, or create a room and share its ID with a friend.</li><li><strong>Choose four fighters</strong>Confirm your squad in battle preparation. Once both teams are ready, start the match.</li><li><strong>Win the duel</strong>Choose moves and swap fighters to counter your rival. Defeat their team to win.</li></ol>
          <Link className="landing-play" href="/create-room-page">Create a room <ArrowRight size={17}/></Link>
        </div>
      </dialog>
    </main>
  );
}

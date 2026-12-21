"use client";

import { TypeBadge, TypeMatchups } from "@/components/CombatType";
import { combatTypes, matchup, strengths, typeMultiplier, type CombatType } from "@/socket-server/src/battleEngine/combatTypes";
import Link from "next/link";
import { useState } from "react";
import { ArrowLeft, ArrowRight, BookOpen, ChevronLeft, RotateCcw, Swords } from "lucide-react";
import { battleStats, getStatValue, hitChance } from "@/lib/battleEngine/statStages";
import { DomainField } from "@/components/DomainField";
import "./guide.css";

type Fighter = {
  combatType?:CombatType; name:string; image:string; color:string; stats:Parameters<typeof battleStats>[0];
  abilities:{ name:string; description:string }[];
  moves:{ combatType?:CombatType; name:string; description:string; accuracy:number; power:number; type:string; cooldown:number; target:string }[];
};

const chapters = ["Start a match","Build your squad","Play a round","Stats & accuracy","Status conditions","Switches & survival","Field effects","Combat types","Fighter handbook"];
const conditions = [
  ["Burn","Physical damage is reduced by half before the flat damage bonus. Lose 1/8 of max HP at each active turn end.","160 HP → 140 HP → 120 HP"],
  ["Poison","Lose 1/8 of max HP at each active turn end. The damage stays constant.","160 HP → 140 HP → 120 HP"],
  ["Paralysis","Speed falls to one quarter. Each attempted move has a 25% chance to fail.","120 Speed → 30 Speed"],
  ["Sleep","Miss 1 to 4 actions. Once the counter runs out, you wake up and can act immediately.","Sleep for 2 → skip twice → act"],
  ["Freeze","Before each move, roll a 20% chance to thaw and act. Direct fire damage or Arctic Execution also thaws you.","Frozen → 1 in 5 chance to act"],
];

function TypeLab() {
  const [attack,setAttack] = useState<CombatType>("Psyche");
  const [defender,setDefender] = useState<CombatType>("Chaos");
  const [match,setMatch] = useState(true);
  const factor = typeMultiplier(attack,match ? attack : undefined,defender);
  const rate = matchup(attack,defender);
  return <>
    <p>Each fighter and move has a combat style. Compare the move's type with the defender's badge. A strong matchup deals 1.5 times normal damage, a resisted one deals 0.75 times and the rest deal normal damage.</p>
    <div className="practice">
      <small>Try a 60 damage hit</small>
      <p>Move type</p>
      <div className="options">{combatTypes.map(t=><button key={t} aria-pressed={attack===t} onClick={()=>setAttack(t)}><TypeBadge value={t}/></button>)}</div>
      <label>Defending fighter<select value={defender} onChange={e=>setDefender(e.target.value as CombatType)}>
        {combatTypes.map(t=><option key={t}>{t}</option>)}
      </select></label>
      <label><input style={{display:"inline",width:"auto"}} type="checkbox" checked={match} onChange={e=>setMatch(e.target.checked)}/> User matches move (+25%)</label>
      <div aria-live="polite">
        <span className="multiplier" data-rate={rate}>{rate>1?"Super effective":rate<1?"Resisted":"Neutral"}</span>
        <b>60 &times; {rate}{match && " x 1.25"} = {Math.floor(60*factor)} HP</b>
      </div>
    </div>
    <p>For example, a Psyche fighter using a Psyche attack against Chaos gets both bonuses. The game rounds down after combining them. Each target and each punch is calculated separately.</p>
    <h3>Matchup chart</h3>
    <p>Read across from the attacking move. Tap a type in either matchup column to try it above.</p>
    <div className="type-table">
      <small>Move</small><small>1.5&times; against</small><small>0.75&times; against</small>
      {combatTypes.map(t=><div key={t} className="type-row">
        <TypeBadge value={t}/>
        {[strengths[t],combatTypes.filter(d=>matchup(t,d)<1)].map((list,i)=><div key={i}>{list.map(d=>
          <button key={d} aria-label={t+" against "+d} onClick={e=>{
            setAttack(t);setDefender(d);
            e.currentTarget.closest("article")?.querySelector(".practice")?.scrollIntoView({block:"center"});
          }}><TypeBadge value={d}/></button>)}</div>)}
      </div>)}
    </div>
    <p>Combat type is separate from element. Arctic Execution is Technique and ice, so Blizzard still boosts it. Support moves, healing, status chances, weather, traps and Shrine ticks keep their listed values. A stronger draining hit can heal more because it removes more HP.</p>
  </>;
}

function Portrait({ fighter }: {fighter:Fighter}) {
  return <div className="portrait" style={{borderColor:fighter.color}}>
    <strong>{fighter.name[0]}</strong>
    <img src={fighter.image} alt="" onError={e=>{e.currentTarget.hidden=true}}/>
    <span>{fighter.name}</span>
  </div>;
}

function Lab({page,roster}:{page:number;roster:Fighter[]}) {
  const [pick,setPick] = useState(0);
  const [stage,setStage] = useState(0);
  const [evade,setEvade] = useState(1);
  const [line,setLine] = useState([0,1,2,3]);
  const [step,setStep] = useState(0);
  const [slot,setSlot] = useState(0);
  const fighter = roster[pick];
  const options = (items:string[]) => <div className="options">{items.map((name,i)=>
    <button key={name} aria-pressed={i===pick} onClick={()=>setPick(i)}>{name}</button>)}</div>;
  const squad = <div className="squad">{line.map((id,i)=><button key={id} disabled={i<2 || (page===5 && step>0)}
    onClick={()=>{const next=[...line]; [next[slot],next[i]]=[next[i],next[slot]]; setLine(next); setStep(1)}}>
    <Portrait fighter={roster[id]}/>{i===0&&page===5&&!step?"Fainted":i<2?"Active":"Reserve"}</button>)}</div>;

  switch(page){
    case 0:return <>
      <p>Defeat all four opposing fighters before your own team falls. Two fighters battle at a time. The other two wait on the bench.</p>
      <div className="guide-art"><Swords size={44}/><b>2 vs 2</b></div>
      {options(["Single Player","Multiplayer"])}
      {pick===0?<ol><li>Choose Single Player from the main menu.</li><li>Pick four fighters and confirm your team. The bot chooses its own squad and moves at random.</li><li>Press Start Battle. The bot chooses actions and replacements automatically.</li></ol>:
        <ol><li>Choose Multiplayer. One player creates a room and shares the room ID.</li><li>The second player chooses Join Room and enters the ID and their name.</li><li>Once both players are in, the host opens squad selection. Picks are hidden during preparation.</li><li>Confirm both squads. The host starts the battle. Both players choose their moves each round.</li></ol>}
    </>;
    case 1:return <>
      <p>Tap Select Characters and choose four different fighters. The first two lead. Put a sturdy fighter beside someone who can deal damage right away.</p>
      <div className="practice"><small>Practice · swap a starter</small>
      {squad}
      <div className="options">{[0,1].map(i=><button key={i} onClick={()=>setSlot(i)} aria-pressed={slot===i}>Replace {roster[line[i]].name}</button>)}</div>
      <p aria-live="polite">{step?"Lineup changed. Try another reserve.":"Choose a starter below the cards, then tap a reserve."}</p></div>
      <p>Flip a card with the circular arrow to customize its moves. Mix matching moves for bonus damage with other types to cover weaknesses. Equip up to four from that fighter’s pool. Use the info icon to read the effects. Confirm your squad when the order and moves look right.</p>
      <p>Abilities work automatically. Some trigger on entry, others on contact, after damage or at turn end. The handbook lists each fighter’s abilities.</p>
    </>;
    case 2:return <>
      <p>Your fighters are below the VS sign. Choose a move or a switch for each active fighter. Confirm Moves locks your choices. Both sides choose before the round resolves.</p>
      <div className="practice"><small>Practice · one attack</small>
      <div className="targets">{[2,3].map((id,i)=><button key={id} disabled={step!==1} onClick={()=>{setSlot(i);setStep(2)}}>
        <Portrait fighter={roster[id]}/><meter min="0" max="160" value={step===3&&slot===i?112:160}/>{step===3&&slot===i?112:160} / 160 HP</button>)}</div>
      <p aria-live="polite">{["Choose an attack.","Tap one enemy above.","Target locked. Confirm the attack.",roster[slot+2].name+" lost 48 HP. This example uses fixed damage."][step]}</p>
      <button className="primary" disabled={step===1} onClick={()=>setStep(step===3?0:step+1)}>{["Choose strike","Choose a target","Confirm Moves","Try again"][step]}</button></div>
      <h3>Targeting</h3><p>Self targets the user. Single picks one slot. Double hits both enemies, or the survivor if only one remains. Select allows one or more targets. All includes your partner too. The target preview compares the move icon with each fighter’s type. The displayed multiplier includes the matching bonus. Check the highlighted cards before confirming.</p>
      <h3>Resolution order</h3><ol><li>Switches resolve first. Higher move priority acts earlier, then higher Speed. Ties are random.</li><li>A fainted or forced-out attacker loses its action. Each target rolls accuracy separately. Damage, abilities and secondary effects resolve before the next action.</li><li>Cooldowns tick down. A move that connects starts its listed cooldown. Missing every target leaves it available. A two-turn cooldown skips the next two rounds.</li><li>End-of-turn abilities, burn or poison, marked positions and weather resolve. Fill empty slots before the next round.</li></ol>
    </>;
    case 3:return <>
      <p>The roster shows base stats. Level 50 adds 75 HP and 20 to each other base stat. Flip a card in battle to see its current values. Accuracy and evasion start at stage 0.</p>
      <div className="practice"><small>Stage simulator</small>
      <label>Attack stage {stage>0?"+":""}{stage}<input type="range" min="-6" max="6" value={stage} onChange={e=>setStage(+e.target.value)}/></label>
      <b>100 Attack → {getStatValue(100,stage)}</b>
      <label>Target evasion {evade>0?"+":""}{evade}<input type="range" min="-6" max="6" value={evade} onChange={e=>setEvade(+e.target.value)}/></label>
      <b>80% base accuracy → {hitChance(80,0,evade)}% hit chance</b>
      <button onClick={()=>{setStage(0);setEvade(0)}}><RotateCcw size={16}/> Reset</button></div>
      <p>Stages run from −6 to +6. At +1 a regular stat becomes 1.5× its neutral value. At −1 it falls to about two thirds. Accuracy uses the attacker’s accuracy stage minus the target’s evasion. Self moves use their base chance.</p>
      <h3>Where damage comes from</h3><p>Physical moves compare Attack with Defense. Special moves compare SpA with SpD. Power is an input, not an HP amount. For example, 70 power with 100 Attack against 100 Defense deals 27–32 HP on an ordinary single hit.</p>
      <p>Combat types multiply direct damage after the random roll. See chapter 8 for the chart. Damage rolls vary from 85% to 100%. A standard critical hit has a 1 in 16 chance, doubles damage before the random roll and bypasses offensive penalties and defensive boosts. Hitting two enemies with a double move halves the damage component before the flat bonus.</p>
      <p>Contact can trigger abilities even on a physical hit. Healing stops at max HP. Drain scales with actual HP removed, so excess knockout damage gives no extra healing.</p>
    </>;
    case 4:return <>
      <p>Look for a badge on the affected card. A fighter can carry one major condition at a time. Switching preserves it, but benched fighters take no burn or poison ticks.</p>
      {options(conditions.map(c=>c[0]))}
      <div className="practice" aria-live="polite"><small>{conditions[pick][0]}</small><b>{conditions[pick][2]}</b><p>{conditions[pick][1]}</p></div>
      <h3>Two separate chances</h3><p>First the move must hit. Then its status chance rolls. Freezing Fog has 80% base accuracy and always freezes an eligible target on a hit. If several conditions are listed, the first successful one sticks.</p>
      <p>Flinching only stops an action that hasn’t happened yet this round. It clears at turn end. A stat drop can coexist with a major condition.</p>
    </>;
    case 5:return <>
      <p>Open the deck menu beside the music control. Choose a healthy reserve and the active fighter to replace. Switching spends that fighter’s action. Attacks aimed at the slot hit the incoming fighter.</p>
      <div className="practice"><small>Practice · forced replacement</small>{squad}
      <p aria-live="polite">{step?"Replacement ready. The next round can begin.":"Your first slot is down. Tap a reserve to fill it."}</p>
      {step>0&&<button onClick={()=>{setStep(0);setLine([0,1,2,3])}}>Reset</button>}</div>
      <p>At 0 HP a fighter faints. If you have a healthy reserve, you must bring one in. This replacement costs no turn. With only one fighter left, keep playing alone. Losing the whole team ends the match. If both teams fall together, it’s a draw.</p>
      <p>Switching resets stages, copied abilities, substitutes and waiting clones. Cooldowns continue on the bench. Entry hazards apply before entry abilities and can force another replacement.</p>
      <h3>Protecting your partner</h3><p>Prayer of Protection intercepts single-target attacks for one turn at +2 priority. Spread attacks bypass it. Each contact hit on Rough Body costs the attacker one eighth of its max HP, even if the hit knocks out the defender. A substitute blocks this recoil.</p>
      <p>Stone Reprisal acts after ordinary attacks and deals twice the physical HP lost this turn to the last physical attacker, up to 150 HP. Damage to a substitute does not count. Arcs of Justice uses your Defense stages for offense, so Stone Skin boosts its damage.</p>
      <h3>Substitutes and revival</h3><p>Substitute spends a quarter of max HP to block direct damage and targeted effects. A breaking hit stops at the decoy, but later punches can reach the fighter. Shadow Extraction can revive a fainted fighter on either team, including reserves. They return to their own side at 30% HP. It has a 50% chance and locks after one success.</p>
    </>;
    case 6:return <>
      <p>Some effects follow a fighter. Others stay on a slot or an entire side. Switch carefully.</p>
      {options(["Infinite Void","Shrine","Lotuses","Blizzard"])}
      {pick<2&&<div className="domain-demo"><DomainField effect={pick?"malevolent_shrine":"infinite_void"}/></div>}
      <div className="practice"><small>{["Fighter · stat stages","Position · 3 turns","Side · 4 turns","Weather · 3 turns"][pick]}</small>
      <p>{["Infinite Void lowers Attack, Special Attack and Speed by one stage on each hit. Its visual lasts four turns. The stat drops stay until switching or a stage reset.","Shrine marks both enemy slots. Starting this turn, each occupant loses 15% of max HP at turn end. Switching changes who takes the hit.","Frozen Lotuses costs each incoming enemy 1/8 max HP and one Speed stage, including forced replacements. Recasting refreshes the trap.","Frozen Heaven starts Blizzard immediately. Active enemies lose 1/16 max HP at each turn end. The caster’s ice moves deal 20% more damage. New weather replaces old weather."][pick]}</p></div>
      <p>Domain visuals start on a hit. The newest visual takes the foreground. Earlier effects still follow their own timers.</p>
    </>;
    case 7:return <TypeLab/>;
    default:return <>
      <p>Choose a fighter to inspect their battle stats, automatic abilities and full move pool. Open any move for its rules.</p>
      <select aria-label="Fighter" value={pick} onChange={e=>setPick(+e.target.value)}>{roster.map((f,i)=><option key={f.name} value={i}>{f.name}</option>)}</select>
      <div key={fighter.name}><TypeMatchups value={fighter.combatType}/><div className="profile"><Portrait fighter={fighter}/><div>{Object.entries(battleStats(fighter.stats)).map(([name,n])=><p key={name}>{name}<b>{n}</b></p>)}</div></div>
      {fighter.abilities.map(a=><p key={a.name}><strong>{a.name}</strong> · {a.description}</p>)}
      {fighter.moves.map(m=><details key={m.name}><summary><TypeBadge value={m.combatType}/> {m.name}{m.power>0 && m.combatType && m.combatType===fighter.combatType && " +25%"}</summary><small>{m.type} · {m.target} · {m.power} PWR · {m.accuracy||100}% ACC · {m.cooldown}T cooldown</small><p>{m.description}</p></details>)}</div>
    </>;
  }
}

export default function Guide({roster}:{roster:Fighter[]}) {
  const [page,setPage]=useState(0);
  function go(i:number){setPage(i); window.scrollTo(0,0)}
  return <main className="manual">
    <header><Link href="/"><ArrowLeft size={18}/>Main menu</Link><span><BookOpen size={20}/> Field guide</span></header>
    <div className="spread">
      <nav aria-label="Guide chapters">{chapters.map((name,i)=><button key={name} aria-current={i===page?"step":undefined} onClick={()=>go(i)}><small>0{i+1}</small>{name}</button>)}</nav>
      <article>
        <select aria-label="Chapter" value={page} onChange={e=>go(+e.target.value)}>{chapters.map((name,i)=><option key={name} value={i}>0{i+1} · {name}</option>)}</select>
        <small>Chapter 0{page+1} / 0{chapters.length}</small><h1>{chapters[page]}</h1>
        <Lab key={page} page={page} roster={roster}/>
        <footer><button disabled={!page} onClick={()=>go(page-1)}><ChevronLeft size={16}/>Back</button>
        {page<chapters.length-1?<button className="primary" onClick={()=>go(page+1)}>Next chapter <ArrowRight size={16}/></button>:<Link className="primary" href="/solo">Play solo <ArrowRight size={16}/></Link>}</footer>
      </article>
    </div>
  </main>;
}

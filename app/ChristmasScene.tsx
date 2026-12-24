import { useEffect, useRef } from "react";

export function SantaHat() {
  return <svg className="santa-hat" viewBox="0 0 145 105" aria-hidden="true">
    <defs>
      <linearGradient id="velvet" x2=".8" y2="1">
        <stop stopColor="#ff9b70"/><stop offset=".38" stopColor="#f8342d"/><stop offset=".8" stopColor="#a20c21"/><stop offset="1" stopColor="#5c071b"/>
      </linearGradient>
      <linearGradient id="trim" x2="0" y2="1">
        <stop stopColor="#fff"/><stop offset=".52" stopColor="#fff9e8"/><stop offset="1" stopColor="#a6bed5"/>
      </linearGradient>
    </defs>
    <g stroke="#450f20" strokeWidth="3" strokeLinejoin="round">
      <path fill="url(#velvet)" d="M17 72Q9 47 29 24Q66 -13 94 15Q117 36 131 73L44 81L48 41Q31 46 17 72Z"/>
      <path fill="#98091c" stroke="none" d="M48 41Q65 29 68 24Q48 50 60 66L44 73Z"/>
      <path fill="#ff8161" stroke="none" d="M39 21Q78 -4 96 26Q76 9 39 21"/>
      <path fill="url(#trim)" d="M37 73Q32 63 45 60Q55 53 66 57Q79 51 88 55Q99 51 111 56Q127 51 131 60Q146 61 140 73Q145 89 129 87Q119 92 108 87Q97 91 86 88Q75 95 63 91Q50 98 44 93Q31 95 37 82Q32 79 37 73Z"/>
      <path fill="url(#trim)" d="M7 64Q9 54 20 57Q30 52 32 64Q44 71 34 80Q34 91 21 89Q13 96 7 85Q-2 83 4 73Q0 67 7 64Z"/>
    </g>
  </svg>;
}

export function Greeting() {
  return <div className="christmas-greeting">
    <span aria-hidden="true">✦</span>
    <svg viewBox="0 0 354 62" role="img" aria-label="Merry Christmas">
      <title>Merry Christmas</title>
      <g stroke="currentColor" fill="none" strokeLinecap="round" strokeLinejoin="round">
        <path strokeWidth="3.7" d="M5 44Q16 51 25 12L19 43L40 10Q22 59 47 35
          C61 26 54 20 47 28C37 45 51 47 61 32L65 25Q62 40 59 42Q72 19 77 26
          M72 40L81 25Q75 40 75 42Q87 21 92 26
          M96 25Q82 58 105 31L109 25Q97 64 88 57Q81 52 102 43L119 31
          M168 20C184 -9 145 12 137 32C127 57 154 42 165 31
          M164 42Q189 -7 188 10Q189 15 171 30Q190 17 181 34Q176 49 193 32
          M196 25L189 42Q203 19 208 26
          M213 26Q198 56 224 32L233 23C222 27 241 40 226 42Q215 42 227 37
          M231 40Q239 38 254 13Q228 60 259 33M239 24L264 21
          M264 26L256 42Q282 10 269 41Q294 11 283 36Q279 47 295 32
          M311 28C307 18 289 32 294 41Q299 46 312 26Q301 54 325 31L334 23
          C323 26 342 40 326 42Q315 41 327 37M333 41Q343 42 350 31"/>
        <path strokeWidth="5" d="M217 16h.1"/>
        <path strokeWidth="1.6" d="M115 55Q193 44 333 53Q282 48 215 49"/>
      </g>
    </svg>
    <span aria-hidden="true">✦</span>
  </div>;
}

function Snowfall() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(()=>{
    const canvas = ref.current!;
    const context = canvas.getContext("2d");
    if (!context) return;
    const c = context;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    const snow = Array.from({length:310},()=>({
      x: Math.random(), y: Math.random(), depth: Math.random()**2, phase: Math.random()*6.28
    }));
    let frame=0, last=0;
    function paint(now:number) {
      const w=canvas.width, h=canvas.height;
      const t=now/1000;
      c.clearRect(0,0,w,h);
      const count=Math.min(snow.length,60+Math.round(w*h/4900));
      for(let i=0;i<count;i++) {
        const {x,y,depth:d,phase}=snow[i];
        const drift = Math.sin(t*.75+phase)*(9+d*19);
        const left=(x*w+t*(7+18*d)+drift+w)%(w+12)-6;
        const top=(y*h+t*(24+69*d)+phase*4)%(h+12)-6;
        const r=.65+2.8*d;
        c.globalAlpha=.42+.29*Math.sin(t*1.6+phase)+.17*d;
        c.fillStyle="#f4ffff";
        c.beginPath(); c.arc(left,top,r,0,Math.PI*2); c.fill();
        if(d>.87){
          c.globalAlpha*=.18;
          c.beginPath(); c.arc(left,top,r*1.9,0,Math.PI*2); c.fill();
        }
      }
    }
    function tick(now:number) {
      if(now-last>=32){ paint(now); last=now; }
      frame=requestAnimationFrame(tick);
    }
    function reset(){
      cancelAnimationFrame(frame);
      if(document.hidden) return;
      canvas.width=canvas.clientWidth;
      canvas.height=canvas.clientHeight;
      paint(0);
      if(!reduced.matches) frame=requestAnimationFrame(tick);
    }
    const observer=new ResizeObserver(reset);
    observer.observe(canvas);
    reduced.addEventListener("change",reset);
    document.addEventListener("visibilitychange",reset);
    return ()=>{
      observer.disconnect();
      cancelAnimationFrame(frame);
      reduced.removeEventListener("change",reset);
      document.removeEventListener("visibilitychange",reset);
    };
  },[]);
  return <canvas ref={ref} className="snowfall"/>;
}

// Needle clusters are reused at different angles along the pine boughs.
function Evergreen() {
  return <svg className="pine" viewBox="0 0 380 165">
    <defs>
      <g id="sprig" strokeLinecap="round">
        <path d="M0 0 Q70 -8 123 0" stroke="#735039" strokeWidth="4"/>
        {Array.from({length:36},(_,i)=>{
          const x=i*3.35, length=33-i*.58;
          return <path key={i} d={`M${x} -2 l${length} ${-length*(.25+(i*13%17)*.069)} M${x} -2 l${length+2} ${length*(.4+(i*17%23)*.043)}`}
            stroke={["#082523","#0d4236","#246754","#093930","#45886c","#155545"][i%6]} strokeWidth={i%4?3.6:1.5}/>;
        })}
      </g>
      <g id="pine-branch" fill="none">
        {Array.from({length:10},(_,i)=><use key={i} href="#sprig" transform={`translate(${i*22} 0) rotate(${(i%2?1:-1)*(40-i*2)}) scale(${1.12-i*.05})`}/>)}
      </g>
      <radialGradient id="berry" cx=".35" cy=".25" r=".8">
        <stop stopColor="#ffdfac"/><stop offset=".25" stopColor="#ff4933"/><stop offset=".63" stopColor="#b31224"/><stop offset="1" stopColor="#4c0918"/>
      </radialGradient>
    </defs>
    <g fill="none">
      <use href="#pine-branch" transform="translate(-12 153) rotate(-25)"/>
      <use href="#pine-branch" transform="translate(0 159) rotate(-54) scale(.76)"/>
      <use href="#pine-branch" transform="translate(11 161) rotate(-5) scale(1.15)"/>
      <use href="#pine-branch" transform="translate(18 155) rotate(10)"/>
    </g>
    {[[42,94,24],[87,140,15],[167,123,22],[212,155,12]].map(([x,y,r])=>
      <g key={x} transform={`translate(${x} ${y})`}>
        <circle r={r} fill="url(#berry)" stroke="#470d18"/>
        <path d={`M${-r} 0 Q0 ${r*.7} ${r} 0`} fill="none" stroke="#ffdb7c" strokeWidth="2"/>
      </g>)}
  </svg>;
}

export function ChristmasScene() {
  return <div aria-hidden="true" className="winter-scene">
    <Snowfall/>
    <svg className="light-string" viewBox="0 0 1000 100" preserveAspectRatio="none">
      <path d="M0 0 Q125 114 250 0 Q375 114 500 0 Q625 114 750 0 Q875 114 1000 0" fill="none" stroke="#271d17" strokeWidth="2" vectorEffect="non-scaling-stroke"/>
    </svg>
    <div className="bulbs">
      {Array.from({length:40},(_,i)=>{
        const u=(i%10+.5)/10;
        return <i key={i} style={{left:(i+.5)*2.5+"%",top:228*u*(1-u)+"%",animationDelay:-i*.79+"s"}}/>;
      })}
      {[12.5,37.5,62.5,87.5].map((left,i)=>
        <span key={i} style={{left:left+"%",animationDelay:-i*1.2+"s"}}>★</span>)}
    </div>
    <Evergreen/>
    <svg className="pine mirror" viewBox="0 0 380 165">
      <use href="#pine-branch" transform="translate(-12 153) rotate(-25)"/>
      <use href="#pine-branch" transform="translate(0 159) rotate(-53) scale(.76)"/>
      <use href="#pine-branch" transform="translate(11 161) rotate(-5) scale(1.15)"/>
      <circle cx="51" cy="112" r="25" fill="url(#berry)"/>
      <circle cx="125" cy="145" r="17" fill="url(#berry)"/>
    </svg>
  </div>;
}

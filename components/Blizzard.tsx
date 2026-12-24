import { memo, useEffect, useRef, type RefObject } from "react";

type Hit = { target: string; time: number };
const tau = Math.PI * 2;
const fract = (n: number) => n - Math.floor(n);

// Draw in CSS pixels. Cache the ice rim and fade the storm over each card's controls.
function storm(canvas: HTMLCanvasElement, hit: RefObject<Hit | null>) {
  const field = canvas.parentElement!;
  const ctx = canvas.getContext("2d")!;
  const rim = document.createElement("canvas");
  const ice = rim.getContext("2d")!;
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  let w = 0, h = 0, scale = 1, frame = 0, last = -100;
  let seed = 932;
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const flakes = Array.from({length: 250}, () => ({
    u: random(), phase: random(), depth: random(), drift: random(), spin: random()*tau,
  }));
  const start = performance.now();
  let impact: {x:number; y:number; time:number} | undefined;
  let seen: Hit | null = null;
  let cards: {x:number; y:number; w:number; h:number}[] = [];

  function crystal(c: CanvasRenderingContext2D, x:number, y:number, r:number, angle:number) {
    c.save();
    c.translate(x,y);
    c.rotate(angle);
    c.scale(r,r);
    c.fillStyle = "#a9f6ff";
    c.beginPath();
    c.moveTo(0,-1.6); c.lineTo(.78,-.16); c.lineTo(.43,.73);
    c.lineTo(-.3,1); c.lineTo(-.86,.08); c.closePath(); c.fill();
    c.fillStyle = "#3688ec";
    c.beginPath(); c.moveTo(0,-1.6); c.lineTo(.78,-.16); c.lineTo(-.3,1); c.lineTo(.14,-.14); c.fill();
    c.fillStyle = "#f3ffff";
    c.beginPath(); c.moveTo(0,-1.6); c.lineTo(-.86,.08); c.lineTo(.14,-.14); c.fill();
    c.restore();
  }

  function resize() {
    w = canvas.clientWidth; h = canvas.clientHeight;
    if (!w || !h) return;
    scale = Math.min(1.22, Math.max(.79, w / 540));
    const ratio = Math.min(1.6, window.devicePixelRatio);
    canvas.width = rim.width = Math.round(w*ratio);
    canvas.height = rim.height = Math.round(h*ratio);
    for (const c of [ctx, ice]) c.setTransform(ratio,0,0,ratio,0,0);
    const bounds = canvas.getBoundingClientRect();
    cards = Array.from(field.querySelectorAll(".battle-slot"), el => {
      const rect = el.getBoundingClientRect();
      return {x:rect.x-bounds.x, y:rect.y-bounds.y, w:rect.width, h:rect.height};
    });
    seed = 1245;
    for (let side=0; side<4; side++) {
      ice.save();
      ice.translate(side===1 || side===2 ? w : 0, side>=2 ? h : 0);
      ice.rotate(side*Math.PI/2);
      const width = side%2 ? h : w;
      const glow = ice.createLinearGradient(0,0,0,85*scale);
      glow.addColorStop(0,"#b9ffffed"); glow.addColorStop(.08,"#36c8ff88");
      glow.addColorStop(.45,"#1467d42b"); glow.addColorStop(1,"#1448c000");
      ice.fillStyle = glow; ice.fillRect(0,0,width,85*scale);
      for (let x=0; x<width; x+=2+random()*5) {
        const corner = Math.max(0,1-Math.min(x,width-x)/(80*scale));
        const size = scale*(2+random()**3*(7+corner*24));
        ice.globalAlpha = .48+random()*.5;
        crystal(ice,x,1,size,Math.PI+(random()-.5)*1.8);
        ice.fillStyle = "#deffff";
        ice.fillRect(x,random()*size*3,1.3,1.3);
      }
      ice.restore();
    }
    draw(performance.now());
  }

  function draw(now:number) {
    if (!w || !h) return;
    const still = motion.matches;
    const t = still ? 6 : (now-start)/1000;
    const gust = Math.sin(t*1.9);
    const surge = Math.max(0,1-t/1.35);
    ctx.clearRect(0,0,w,h);
    ctx.globalAlpha = 1;
    ctx.drawImage(rim,0,0,w,h);
    ctx.globalCompositeOperation = "lighter";
    // Sheared sheets of spindrift between the near and far hail.
    for(let i=0;i<5;i++) {
      const p = fract(t*.19+i*.217);
      ctx.save();
      ctx.translate(w*(1.65-2.3*p), h*(.1+.2*i+.07*gust));
      ctx.rotate(-.22+.09*gust);
      ctx.scale(w*.83,scale*(40+i*7));
      const mist = ctx.createRadialGradient(0,0,0,0,0,1);
      mist.addColorStop(0,"#64dfff42"); mist.addColorStop(1,"#337bff00");
      ctx.fillStyle = mist; ctx.fillRect(-1,-1,2,2);
      ctx.restore();
    }
    const count = Math.min(flakes.length,Math.round(w*h/1900)+60);
    for(let i=0;i<count;i++) {
      const {u,phase,depth:d,drift,spin} = flakes[i];
      const stone = i%3===0;
      const speed = stone ? .8+d*.78 : .09+d*.36;
      const p = fract(phase+speed*(t-.32*surge*surge));
      const x = fract(u-p*(.34+drift*.48)+.052*Math.sin(t*2+spin+p*3))*w;
      const y = p*(h+54)-24;
      const r = scale*(.6+d*d*(stone ? 5.8 : 1.9));
      ctx.globalAlpha = (stone ? .58+.41*d : .32+.58*d)*(.86+.14*Math.sin(spin+t*4));
      if (stone) {
        const len = (17+d*36)*scale*(1+surge);
        const dx = len*(.38+.15*gust);
        const trail = ctx.createLinearGradient(x,y,x+dx,y-len);
        trail.addColorStop(0,"#80eaffd0"); trail.addColorStop(1,"#55afff00");
        ctx.fillStyle = trail;
        ctx.beginPath(); ctx.moveTo(x-r*.56,y); ctx.lineTo(x+dx,y-len); ctx.lineTo(x+r*.56,y); ctx.fill();
        ctx.globalCompositeOperation = "source-over";
        crystal(ctx,x,y,r,t*5+spin);
        ctx.globalCompositeOperation = "lighter";
      } else {
        ctx.fillStyle = "#d2fcff";
        ctx.beginPath(); ctx.arc(x,y,r,0,tau); ctx.fill();
        if (d>.93) {
          ctx.fillRect(x-3*r,y-.45,r*6,.9); ctx.fillRect(x-.45,y-r*4,.9,r*8);
        }
      }
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "destination-out";
    for(const card of cards) {
      const fade = ctx.createLinearGradient(0,card.y,0,card.y+card.h);
      fade.addColorStop(0,"#000b"); fade.addColorStop(.18,"#0002");
      fade.addColorStop(.52,"#0003"); fade.addColorStop(.78,"#000d");
      ctx.fillStyle = fade;
      ctx.fillRect(card.x+3,card.y,card.w-6,card.h);
    }
    ctx.globalCompositeOperation = "source-over";
    if(still) return;
    if(hit.current && hit.current!==seen) {
      seen = hit.current;
      const target = Array.from(field.querySelectorAll<HTMLElement>("[data-fighter]")).find(el=>el.dataset.fighter===seen?.target);
      if(target) {
        const rect = target.getBoundingClientRect(), bounds = canvas.getBoundingClientRect();
        impact = {x:rect.x-bounds.x+rect.width*.5,y:rect.y-bounds.y+rect.height*.34,time:seen.time};
      }
    }
    if(!impact) return;
    const a = (now-impact.time)/630;
    if(a>=1 || a<0) return;
    ctx.save();
    ctx.translate(impact.x,impact.y); ctx.scale(scale,scale);
    ctx.globalAlpha = (1-a)**2;
    const flash = ctx.createRadialGradient(0,0,0,0,0,108);
    flash.addColorStop(0,"white"); flash.addColorStop(.28,"#76f5ffcc"); flash.addColorStop(1,"#287bff00");
    ctx.fillStyle = flash; ctx.fillRect(-108,-108,216,216);
    ctx.strokeStyle = "#ddffff"; ctx.lineWidth = 3*(1-a);
    ctx.beginPath(); ctx.ellipse(0,0,105*Math.sqrt(a),60*Math.sqrt(a),-.25,0,tau); ctx.stroke();
    for (let i=0;i<22;i++) {
      const angle = i*2.4, distance = (18+140*a)*(1+flakes[i].depth);
      crystal(ctx,Math.cos(angle)*distance,Math.sin(angle)*distance*.7+140*a*a-50*a,
        (3+i%7)*(1-a),angle+a*6);
    }
    ctx.restore();
  }

  function animate(now:number) {
    if (now-last>=1000/40) { draw(now); last=now; }
    frame=requestAnimationFrame(animate);
  }
  function resume() {
    cancelAnimationFrame(frame);
    if (document.hidden) return;
    resize();
    if (!motion.matches) frame=requestAnimationFrame(animate);
  }
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  for (const rank of field.querySelectorAll(".battle-rank")) observer.observe(rank);
  motion.addEventListener("change",resume);
  document.addEventListener("visibilitychange",resume);
  resume();
  return () => {
    observer.disconnect();
    cancelAnimationFrame(frame);
    motion.removeEventListener("change",resume);
    document.removeEventListener("visibilitychange",resume);
  };
}

export const Blizzard = memo(function Blizzard({hit}:{hit:RefObject<Hit | null>}) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => storm(ref.current!,hit), [hit]);
  return <canvas ref={ref} aria-hidden="true" className="blizzard-hail"/>;
});

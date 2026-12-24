type Pen = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
const cyan = "#67faff", pink = "#ff72ba", white = "#ecffff";
const clamp = (p: number) => Math.max(0, Math.min(1, p));
const out = (p: number) => 1 - (1 - clamp(p)) ** 3;
const CAST = 1610;
export const ANNIHILATION_FLIGHT = 1190;
export const ANNIHILATION_BURST = 860;

function glow(c: Pen, x: number, y: number, r: number, color: string) {
  const g = c.createRadialGradient(x,y,0,x,y,r);
  g.addColorStop(0,color);
  g.addColorStop(1,color.slice(0,7)+"00");
  c.fillStyle = g;
  c.fillRect(x-r,y-r,2*r,2*r);
}

function ring(c: Pen, r: number, color: string, width: number) {
  c.strokeStyle = color;
  c.lineWidth = width;
  c.beginPath();
  c.arc(0,0,r,0,TAU);
  c.stroke();
}

// A cut-glass compass with six branching arms and a counter-rotating dial.
// Geometry uses a 100-unit radius so the linework scales with card size.
function seal(c: Pen, radius: number, rotation: number, reveal: number) {
  if (radius < 2) return;
  c.save();
  c.scale(radius/100,radius/100);
  c.fillStyle = "#041342bd";
  c.beginPath(); c.arc(0,0,100,0,TAU); c.fill();
  glow(c,0,0,140,"#0d6dff8a");
  c.lineJoin = "round";
  c.rotate(-rotation*.55);
  c.save();
  c.setLineDash([TAU*100*reveal, 630]);
  ring(c,100,"#0897ff90",7);
  ring(c,100,cyan,1.4);
  ring(c,95,"#fcffff",.8);
  ring(c,79,"#719aff",1.4);
  c.restore();
  c.beginPath();
  for (let i=0; i<96; i++) {
    c.rotate(TAU/96);
    if (i%8 === 0) {
      c.moveTo(0,-81); c.lineTo(4,-88); c.lineTo(0,-94); c.lineTo(-4,-88); c.closePath();
      c.moveTo(0,-97); c.lineTo(0,-106);
    } else {
      c.moveTo(0,-92); c.lineTo(0,i%4 ? -89 : -84);
    }
  }
  c.strokeStyle = "#c4ffff"; c.lineWidth = 1.3; c.stroke();
  c.fillStyle = pink; c.fill();
  c.rotate(rotation*1.55);
  c.save();
  c.beginPath();
  for(let i=0;i<6;i++) {
    c.rotate(TAU/6);
    c.moveTo(-3,-18); c.lineTo(-3,-62); c.lineTo(0,-78);
    c.lineTo(3,-62); c.lineTo(3,-18); c.closePath();
    for(const sign of [-1,1]) {
      for(let j=0;j<2;j++) {
        const y = -33-14*j;
        c.moveTo(sign*3,y); c.lineTo(sign*(20-j*5),y-11);
        c.lineTo(sign*(22-j*5),y-20); c.lineTo(sign*3,y-6);
      }
    }
    c.rotate(TAU/12);
    c.moveTo(0,-26); c.lineTo(6,-53); c.lineTo(0,-68); c.lineTo(-6,-53); c.closePath();
    c.rotate(-TAU/12);
  }
  c.fillStyle = "#237fea"; c.fill();
  c.strokeStyle = "#16baff77"; c.lineWidth = 6; c.stroke();
  c.strokeStyle = white; c.lineWidth = 1.35; c.stroke();
  c.restore();
  ring(c,23,cyan,2);
  ring(c,18,pink,1);
  c.rotate(rotation*1.6);
  c.fillStyle = pink;
  c.beginPath();
  c.moveTo(0,-46); c.lineTo(6,0); c.lineTo(0,30); c.lineTo(-6,0); c.closePath();
  c.fill(); c.strokeStyle=white; c.lineWidth=1; c.stroke();
  glow(c,0,0,18,"#ffffff");
  c.restore();
}

export function drawCompass(c: Pen, elapsed: number, size: number) {
  const t = clamp(elapsed/CAST);
  const fade = clamp((1-t)*4);
  const r = size*.6;
  c.save();
  c.globalAlpha = fade;
  glow(c,0,0,r*1.58,"#001039f0");
  const spin = out(t/.76)*4.5+t*.84;
  const open = out(t/.42);
  c.scale(1,.45+.55*open-.26*(1-fade));
  seal(c,r*open*(1+.12*Math.sin(t*TAU*2)*(1-t)),spin,open);
  c.globalCompositeOperation="lighter";
  for(let i=0;i<3;i++) {
    const p = clamp((t-i*.21)*2.1);
    c.globalAlpha = fade*(1-p)*.9;
    ring(c,r*(.3+out(p)*1.14),i===1?pink:cyan,1+3*(1-p));
  }
  for(let i=0;i<54;i++) {
    const p = (t*1.6+i*.273)%1;
    const a = i*2.4+spin*.55+p;
    const d = r*(1.46-.53*p);
    c.globalAlpha = fade*Math.sin(p*Math.PI);
    c.fillStyle=i%4?cyan:pink;
    const x=Math.cos(a)*d, y=Math.sin(a)*d;
    c.fillRect(x-1,y-1,2,2);
    if(i%5===0) {
      c.fillRect(x-5,y,10,1); c.fillRect(x,y-5,1,10);
    }
  }
  c.globalAlpha = fade;
  glow(c,0,0,r*(.3+.85*(1-fade)),white);
  c.restore();
}

export function playCompass(canvas: HTMLCanvasElement | null, actor: string, elapsed: number) {
  if (!canvas || elapsed >= CAST || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const slot = Array.from(canvas.parentElement!.querySelectorAll<HTMLElement>("[data-fighter]"))
    .find(el=>el.dataset.fighter===actor);
  const c = canvas.getContext("2d");
  if (!slot || !c) return;
  const box = canvas.getBoundingClientRect(), card = slot.getBoundingClientRect();
  const ratio = Math.min(2,devicePixelRatio);
  canvas.width = Math.ceil(box.width*ratio);
  canvas.height = Math.ceil(box.height*ratio);
  const start = performance.now()-elapsed;
  let frame = 0;
  const clear = () => c.clearRect(0,0,canvas.width,canvas.height);
  const tick = (now:number) => {
    clear();
    if (now-start>=CAST || !canvas.isConnected || document.hidden) return;
    c.save();
    c.scale(ratio,ratio);
    c.translate(card.x-box.x+card.width/2,card.y-box.y+card.height*.46);
    drawCompass(c,now-start,Math.min(card.width,card.height*.72,240));
    c.restore();
    frame=requestAnimationFrame(tick);
  };
  frame=requestAnimationFrame(tick);
  return () => {cancelAnimationFrame(frame); clear();};
}

// Local +X points at the target. Zero is the exact damage frame.
export function drawAnnihilation(c: Pen, elapsed: number, distance: number, size: number, critical: boolean) {
  const t = clamp(1+elapsed/ANNIHILATION_FLIGHT);
  const charge = out(t/.58);
  const travel = clamp((t-.57)/.43);
  const p = clamp(elapsed/ANNIHILATION_BURST);
  const x = distance*travel**1.7;
  const r = size*(critical ? .56 : .47);
  c.save();
  if (travel<1) {
    c.save();
    c.globalAlpha=clamp((1-travel)*2);
    c.scale(1-.74*travel,1);
    seal(c,r*charge,6*charge+t*2,charge);
    c.restore();
  }
  c.globalCompositeOperation="lighter";
  if (p<.36) {
    c.globalAlpha=charge*(1-p/.36);
    const width = r*(.12+.39*travel);
    const streak = c.createLinearGradient(0,-width,0,width);
    ["#124aff00","#246cffa8","#59eeff","#ffffff","#59eeff","#246cffa8","#124aff00"]
      .forEach((color,i)=>streak.addColorStop(i/6,color));
    c.fillStyle=streak; c.fillRect(0,-width,x,width*2);
    for (let j=0;travel>0 && j<4;j++) {
      c.beginPath();
      for (let i=0;i<=48;i++) {
        const u=i/48;
        const y=Math.sin(u*travel*13-t*18+j*TAU/4)*r*(.22+.25*Math.sin(u*Math.PI));
        c.lineTo(x*u,y);
      }
      c.strokeStyle=j%2?pink:cyan; c.lineWidth=1.7; c.stroke();
    }
    // Splinters of compressed air peel off behind the leading wave.
    for (let i=0;i<32 && travel>0;i++) {
      const u = (i*.319+travel*1.7)%1;
      const side = i%2 ? -1 : 1;
      const y = side*r*(.4+.47*((i*.73)%1))*(1-.45*u);
      c.fillStyle = i%3 ? "#96faffbb" : "#ff80bfa1";
      c.beginPath(); c.moveTo(u*x,y);
      c.lineTo(u*x-x*.18,y*1.36);
      c.lineTo(u*x-3,y+side*2); c.fill();
    }
    for (let i=0;i<5;i++) {
      const q = travel-i*.19;
      if(q<=0) continue;
      c.save();
      c.translate(distance*(i*.19)**1.7,0); c.scale(.26,1);
      ring(c,r*(.42+.74*q),i%2?pink:cyan,3*(1-q)+.6);
      c.restore();
    }
    glow(c,x,0,r*(.16+.82*charge), "#358cff");
    glow(c,x,0,r*(.04+.61*t),white);
  }
  if(elapsed>=0) {
    c.translate(distance,0);
    c.globalAlpha=1-out(p);
    glow(c,0,0,2*r,critical?"#ff6bae":"#128bff");
    glow(c,0,0,1.25*r,white);
    for (let i=0;i<3;i++) {
      const q=clamp((p-i*.085)*1.3);
      c.globalAlpha=(1-q)**2;
      ring(c,r*(.08+1.65*out(q)),i===1?pink:cyan,1+6*(1-q)**3);
    }
    for(let i=0;i<48;i++) {
      const spread=(i*.271)%1;
      c.save();
      c.rotate(i*2.4);
      const front=r*(.23+out(p)*(.72+spread*1.8));
      const tail=front-r*(1-p)*(.45+spread);
      c.globalAlpha=clamp((1-p)*1.4);
      c.fillStyle=i%5===0?pink:i%2?cyan:white;
      c.beginPath(); c.moveTo(tail,0); c.lineTo(front-r*.15,-1-spread*2);
      c.lineTo(front,0); c.lineTo(front-r*.21,2); c.fill();
      c.restore();
    }
    c.globalCompositeOperation="source-over";
    c.globalAlpha=.84*Math.sin(Math.PI*Math.sqrt(p));
    seal(c,r*(.38+.85*out(p)),p*1.15,1);
  }
  c.restore();
}

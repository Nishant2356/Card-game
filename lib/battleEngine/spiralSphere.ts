// The shared strike canvas puts the caster at (0, 0) and the target on +X.
export const SPIRAL_FLIGHT = 1180;
export const SPIRAL_BURST = 820;
type Pen = CanvasRenderingContext2D;
const tau = Math.PI * 2;
const clamp = (x: number) => Math.max(0, Math.min(1, x));
const out = (x: number) => 1 - (1 - clamp(x)) ** 3;

function aura(c: Pen, r: number) {
  const glow = c.createRadialGradient(0,0,0,0,0,r);
  glow.addColorStop(0, "#ffffff");
  glow.addColorStop(.22, "#a8ffff");
  glow.addColorStop(.46, "#00bdffab");
  glow.addColorStop(1, "#006aff00");
  c.fillStyle = glow;
  c.fillRect(-r,-r,2*r,2*r);
}

// A tapered current that curls from the outer edge back toward the eye.
function curl(c: Pen, r: number, w: number, color: string) {
  c.beginPath();
  c.moveTo(r,0);
  c.bezierCurveTo(r,r*.86,-r*.47,r*.94,-r*.46,r*.08);
  c.bezierCurveTo(-r*.27,r*.76-w,r-w,r*.79-w,r,0);
  c.fillStyle = color;
  c.fill();
}

function sphere(c: Pen, radius: number, spin: number) {
  if (radius < 1) return;
  c.save();
  c.scale(radius/40,radius/40);
  aura(c,98);
  const body = c.createRadialGradient(-3,-4,0,0,0,40);
  body.addColorStop(0,"#ffffff");
  body.addColorStop(.17,"#5af8ff");
  body.addColorStop(.42,"#1285ee");
  body.addColorStop(.77,"#092a97");
  body.addColorStop(.94,"#039eff");
  body.addColorStop(1,"#dfffff");
  c.beginPath();
  c.arc(0,0,40,0,tau);
  c.fillStyle = body;
  c.fill();
  c.save();
  c.clip();
  c.rotate(spin);
  c.globalCompositeOperation = "lighter";
  for(let i=0;i<16;i++){
    c.rotate(2.4);
    curl(c,16+i*2.45,3+(i%4),i%3 ? "#1b90e9a8" : "#a8ffffdc");
  }
  // Project tilted great circles across the sphere in two opposing directions.
  for(let i=0;i<13;i++){
    c.rotate(1.31);
    const phase = spin*(i%2 ? -.62 : .43)+i;
    c.beginPath();
    c.ellipse(0,0,39,5+28*Math.abs(Math.sin(phase)),0,phase,phase+3.9);
    c.strokeStyle = i%3 ? "#53e6ffad" : "#d4ffff";
    c.lineWidth = i%4 ? .9 : 1.9;
    c.stroke();
  }
  c.restore();
  c.rotate(-spin*.58);
  for(let i=0;i<5;i++){
    c.rotate(tau/5);
    curl(c,56+3*Math.cos(spin+i),3,"#bcffffcf");
  }
  aura(c,18);
  c.restore();
}

function gather(c: Pen, ms: number, spin: number) {
  c.save();
  const opacity = c.globalAlpha*out(ms/220);
  c.rotate(spin*.32);
  for(let i=0;i<42;i++){
    const age = (ms/630+i*.38197)%1;
    const r = 24+83*(1-age)**2;
    c.rotate(1.7);
    c.globalAlpha = Math.sin(age*Math.PI)*opacity;
    c.beginPath();
    c.arc(0,0,r,age,age+.06+age*.44);
    c.lineWidth = i%4 ? 1.2 : 2.7;
    c.strokeStyle = i%3 ? "#48dfff" : "#efffff";
    c.stroke();
  }
  c.restore();
}

function wake(c: Pen, x: number, phase: number) {
  if (x < 2) return;
  const tail = c.createLinearGradient(0,0,x,0);
  tail.addColorStop(0,"#1d66ff00");
  tail.addColorStop(.55,"#216bff99");
  tail.addColorStop(1,"#cfffff");
  c.fillStyle = tail;
  c.beginPath();
  c.moveTo(0,0);
  c.lineTo(x,-29);
  c.lineTo(x,29);
  c.fill();
  c.globalCompositeOperation = "lighter";
  for(let i=0;i<6;i++){
    c.beginPath();
    for(let j=0;j<=44;j++){
      const f = j/44;
      const a = f*13-phase+i*tau/6;
      const r = (8+26*f)*Math.min(1,f*5);
      c.lineTo(f*x+r*.39*Math.cos(a),r*Math.sin(a));
    }
    c.lineWidth = i%2 ? 1.5 : 3.5;
    c.strokeStyle = tail;
    c.stroke();
  }
  c.globalCompositeOperation = "source-over";
}

function vortex(c: Pen, t: number, spin: number) {
  const radius = 34+95*out(t*1.19);
  c.save();
  c.globalAlpha = (1-t)**1.5;
  aura(c,radius*1.15);
  c.rotate(spin*.3);
  for(let i=0;i<12;i++){
    c.rotate(tau/12);
    curl(c,radius*(i%2 ? 1.16 : .87),22*(1-t),i%2 ? "#70ebff" : "#eaffff");
  }
  c.beginPath();
  c.arc(0,0,radius*.8,0,tau);
  c.strokeStyle = "#ceffff";
  c.lineWidth = 4*(1-t);
  c.stroke();
  for(let i=0;i<48;i++){
    c.rotate(2.4);
    const f = clamp(t*(1+i%4*.25));
    const reach = (48+i*47%122)*out(f);
    c.globalAlpha = 1-f;
    c.fillStyle = i%3 ? "#79eaff" : "#ffffff";
    c.fillRect(reach,0,-(2+19*(1-f)**2),i%4 ? 1.5 : 3);
  }
  c.restore();
  sphere(c,40*(1-out(t*2.4)),spin);
  c.globalAlpha = 1-clamp(t*3.5);
  aura(c,113);
}

export function drawSpiral(c: Pen, elapsed: number, distance: number, size: number, critical: boolean) {
  c.save();
  const unit = size/160*(critical ? 1.14 : 1);
  c.scale(unit,unit);
  const ms = elapsed+SPIRAL_FLIGHT;
  const phase = ms*.011;
  const spin = phase*(.5+.00047*ms);
  const launch = clamp(1+elapsed/450);
  const x = distance/unit*launch**1.7;
  if (elapsed < 0) {
    c.globalAlpha = 1-clamp(launch*2);
    if (launch < .5) gather(c,ms,spin);
    c.globalAlpha = 1;
    wake(c,x,phase);
    c.translate(x,0);
    const charge = out(ms/750);
    const squeeze = 1-.16*Math.exp(-(((ms-720)/85)**2));
    sphere(c,charge*(36+4*launch)*squeeze,spin);
  } else {
    const t = clamp(elapsed/SPIRAL_BURST);
    c.globalAlpha = 1-clamp(t*4);
    wake(c,x,phase);
    c.globalAlpha = 1;
    c.translate(x,0);
    vortex(c,t,spin);
  }
  c.restore();
}

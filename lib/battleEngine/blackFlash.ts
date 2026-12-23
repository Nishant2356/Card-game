// Time zero is contact. The shared canvas points +X at the resolved target.
export const FLASH_FLIGHT = 1040;
export const FLASH_BURST = 880;
type Pen = CanvasRenderingContext2D;
const tau = Math.PI * 2;
const clamp = (t: number) => Math.max(0, Math.min(1,t));
const out = (t: number) => 1-(1-clamp(t))**3;
const ink = "#09050d";

function glow(c: Pen, radius: number) {
  const g = c.createRadialGradient(0,0,0,0,0,radius);
  g.addColorStop(0,"#fff2cf");
  g.addColorStop(.21,"#ff273a");
  g.addColorStop(.58,"#ee001977");
  g.addColorStop(1,"#bb001000");
  c.fillStyle = g;
  c.fillRect(-radius,-radius,radius*2,radius*2);
}

// Tapered fork with a black core. Sample a few poses per second instead
// of generating new noise on every frame, including during network catch-up.
function bolt(c: Pen, length: number, seed: number, pose: number) {
  const bend = Math.sin(seed*37+pose*8)*.12;
  const y = .13+bend;
  const path = new Path2D();
  path.moveTo(0,-.045);
  path.lineTo(.34,y-.07);
  path.lineTo(.27,y-.23);
  path.lineTo(.64,-.02);
  path.lineTo(.61,-.13);
  path.lineTo(1,bend);
  path.lineTo(.68,-.06);
  path.lineTo(.76,.067);
  path.lineTo(.41,y-.09);
  path.lineTo(.51,y+.04);
  path.lineTo(0,.05);
  path.moveTo(.34,y);
  path.lineTo(.52,y+.17);
  path.lineTo(.59,y+.12);
  path.lineTo(.84,y+.28);
  path.lineTo(.6,y+.17);
  path.lineTo(.51,y+.22);
  path.lineTo(.28,y);
  c.save();
  c.scale(length,length);
  c.lineJoin = "round";
  c.strokeStyle = "#ff0a20";
  c.lineWidth = .052;
  c.stroke(path);
  c.strokeStyle = "#ff9e88";
  c.lineWidth = .014;
  c.stroke(path);
  c.fillStyle = ink;
  c.fill(path);
  c.restore();
}

function fist(c: Pen) {
  c.save();
  c.lineJoin = "round";
  const hand = new Path2D("M-93 -21 L-59 -24 L-28 -39 L-7 -38 L-2 -31 L-4 -19 L1 -11 L0 1 L-5 6 L-4 17 L-12 24 L-15 32 L-29 37 L-52 35 L-72 23 L-101 17Z");
  c.strokeStyle = "#fa001d";
  c.lineWidth = 7;
  c.stroke(hand);
  c.strokeStyle = "#ffb198";
  c.lineWidth = 2.5;
  c.stroke(hand);
  c.fillStyle = ink;
  c.fill(hand);
  c.fillStyle = "#f21b32";
  c.fill(new Path2D("M-61 -19 L-27 -35 L-9 -34 L-28 -30Z M-7 -20 L-36 -20 L-17 -15Z M-3 1 L-34 -4 L-17 3Z M-8 15 L-25 12 L-16 17Z M-60 27 L-42 11 L-36 -9 L-24 -13 L-31 -4 L-33 13Z M-43 30 L-28 11 L-34 27Z M-91 -17 L-60 -20 L-86 -12Z"));
  c.restore();
}

function windup(c: Pen, ms: number, distance: number) {
  const pull = out(ms/640);
  const rush = clamp((ms-730)/310)**2.25;
  const x = (62-35*pull)*(1-rush)+distance*rush;
  c.save();
  c.globalAlpha = out(ms/230)*(1-out((ms-FLASH_FLIGHT-75)/150));
  c.translate(x,0);
  c.rotate(-.22*(1-rush));
  const scale = .68+.12*pull+.2*rush;
  c.scale(scale,scale);
  c.translate(-38,0);
  glow(c,100);
  for(let i=0;i<7;i++){
    c.save();
    c.rotate(i*tau/7+pull*.7);
    bolt(c,(49+i%3*14)*(1-rush*.55),i,Math.floor(ms/110));
    c.restore();
  }
  c.translate(38,0);
  const length = 100+distance*rush;
  for(let i=0;i<22;i++){
    const side = i%2 ? 1 : -1;
    const h = side*(9+(i*17)%39);
    const tail = length*(.5+(i*13%47)/100);
    c.fillStyle = [ink,"#ff112b","#ff9d80",ink][i%4];
    c.beginPath();
    c.moveTo(-23,h*.71);
    c.lineTo(-tail,h);
    c.lineTo(-63,h*.88+side*(i%3 ? 2 : 9));
    c.fill();
  }
  fist(c);
  c.restore();
}

function rupture(c: Pen, elapsed: number, critical: boolean) {
  // Hold the first pose briefly, then let the lightning break into ink flecks.
  const t = clamp((elapsed-68)/(FLASH_BURST-68));
  const size = critical ? 148 : 117;
  const reach = size*(.68+.32*out(t*3));
  c.save();
  c.globalAlpha = 1-clamp(t*1.6);
  glow(c,reach*1.5);
  c.strokeStyle = "#ff3442";
  c.lineWidth = 6*(1-t);
  c.beginPath();
  c.arc(0,0,reach*(.38+.64*out(t*2)),0,tau);
  c.stroke();
  for(let i=0;i<(critical ? 12 : 9);i++){
    c.save();
    c.rotate(i*tau/(critical ? 12 : 9)+Math.sin(i*8)*.14+.15);
    c.translate(reach*t*t,0);
    c.globalAlpha = 1-clamp(t*(1.45+i%3*.24));
    bolt(c,reach*(.67+(i*37%60)/100),i,Math.floor(t*8));
    c.restore();
  }
  for(let i=0;i<60;i++){
    c.rotate(2.4);
    const f = clamp(t*(1+i%4*.19));
    const r = reach*(.38+(i*23%71)/95)*(.7+out(f));
    const w = (i%3 ? 2 : 7)*(1-f);
    c.globalAlpha = 1-f;
    c.fillStyle = ["#ff1032",ink,"#fff1ce",ink,"#ff5544"][i%5];
    c.beginPath();
    c.moveTo(r,0);
    c.lineTo(r*(.32+.64*out(f)),w);
    c.lineTo(r*.86,-w*.38);
    c.fill();
  }
  c.restore();
  c.save();
  c.rotate(-.35);
  c.globalAlpha = 1-clamp(t*4);
  c.fillStyle = "#fff8e9";
  c.beginPath();
  for(let i=0;i<16;i++){
    const r = i%2 ? 6 : i%4 ? 30 : i%8 ? 112 : 59;
    c.lineTo(Math.cos(i*tau/16)*r,Math.sin(i*tau/16)*r);
  }
  c.fill();
  c.restore();
}

export function drawBlackFlash(c: Pen, elapsed: number, distance: number, size: number, critical: boolean) {
  c.save();
  const unit = size/164;
  c.scale(unit,unit);
  if (elapsed<225) windup(c,elapsed+FLASH_FLIGHT,distance/unit);
  if (elapsed>=0) {
    c.translate(distance/unit,0);
    rupture(c,elapsed,critical);
  }
  c.restore();
}

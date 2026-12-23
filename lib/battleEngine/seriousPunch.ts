// The knuckles sit at local x=0. Time zero is the authoritative damage frame.
export const SERIOUS_FLIGHT = 1120;
export const SERIOUS_BURST = 820;
type Pen = CanvasRenderingContext2D;
const tau = 2 * Math.PI;
const clamp = (n: number) => Math.max(0, Math.min(1,n));
const out = (t: number) => 1-(1-clamp(t))**3;

function glove(c: Pen) {
  c.save();
  c.lineJoin = "round";
  const red = c.createLinearGradient(0,-45,0,45);
  ["#ffaf72","#ff352b","#bc1026","#650c24","#200a1d"].forEach((color,i)=>red.addColorStop(i/4,color));
  function paint(d: string, fill: string | CanvasGradient, width = 0) {
    const path = new Path2D(d);
    c.fillStyle = fill;
    c.fill(path);
    if (width) {
      c.strokeStyle = "#210c18";
      c.lineWidth = width;
      c.stroke(path);
    }
  }
  // Cuff, back of the hand and the curled fingers facing the viewer.
  paint("M-114 -27 L-59 -24 L-61 31 L-113 33 Q-102 8 -114 -27Z",red,3);
  paint("M-107 -22 L-70 -18 L-99 -14Z M-101 -9 L-72 -12 L-96 -5Z","#ff9981");
  paint("M-110 24 L-71 12 L-92 23 L-65 18 L-66 32 L-113 33Z","#480918");
  paint("M-76 -23 L-54 -38 L-21 -44 Q-4 -45 -3 -32 L-1 12 L-12 34 L-33 43 L-63 34 L-77 25Z",red,3);
  paint("M-73 -20 L-46 -36 L-17 -39 L-34 -30 L-60 -26Z","#ffb88a");
  paint("M-75 14 L-54 4 L-60 17 L-34 11 L-55 27Z","#5a1022");
  for (let i=3; i>=0; i--) {
    c.save();
    c.translate(-[3,0,3,10][i],-32+i*18);
    c.rotate(i*.058-.08);
    const finger = c.createLinearGradient(0,-12,0,11);
    finger.addColorStop(0,"#ff6a45");
    finger.addColorStop(.44,"#e31c28");
    finger.addColorStop(1,"#710521");
    paint("M-24 -10 Q-4 -15 0 -6 L0 4 Q-2 11 -15 10 L-28 9 L-35 3 L-32 -6Z",finger,2.3);
    paint("M-17 -8 L-7 -9 L-3 -5 L-10 -6Z","#ffb399");
    paint("M-30 -3 L-22 6 L-32 1Z","#60091b");
    c.restore();
  }
  paint("M-72 23 Q-66 12 -52 11 L-37 -8 Q-28 -16 -21 -7 L-21 6 L-34 28 L-55 36Z",red,2.6);
  paint("M-58 19 L-37 -6 L-30 -8 L-40 9Z","#ff6a4c");
  paint("M-28 -1 L-29 10 L-40 21Z","#540d20");
  c.restore();
}

function pressure(c: Pen, x: number, radius: number, width: number, phase: number) {
  c.save();
  c.translate(x,0);
  c.scale(.32,1);
  for (let i=0;i<3;i++) {
    const a = phase+i*tau/3;
    c.beginPath();
    c.arc(0,0,radius,a,a+1.96);
    c.arc(0,0,Math.max(0,radius-width),a+1.96,a,true);
    c.fillStyle = i===0 ? "#ffdeae" : "#fff";
    c.fill();
  }
  c.restore();
}

function impact(c: Pen, t: number, critical: boolean) {
  c.save();
  const reach = out(t*1.35);
  const size = critical ? 132 : 104;
  const glow = c.createRadialGradient(0,0,0,0,0,size);
  glow.addColorStop(0,"#fffffa");
  glow.addColorStop(.3,"#ffeda1");
  glow.addColorStop(.61,"#ff4b18b0");
  glow.addColorStop(1,"#ff140000");
  c.globalAlpha = 1-clamp(t*3.2);
  c.fillStyle = glow;
  c.fillRect(-size,-size,size*2,size*2);
  c.globalAlpha = (1-t)**2;
  c.strokeStyle = "#fffde7";
  c.lineWidth = 8*(1-t);
  c.beginPath();
  c.arc(0,0,12+size*reach,0,tau);
  c.stroke();
  pressure(c,reach*42,size*1.58*reach,14*(1-t),t*4);
  pressure(c,reach*76,size*reach,5*(1-t),-t*5);
  // Broken ink rays stretch out from the expanding compression front.
  for(let i=0;i<54;i++){
    c.rotate(2.4);
    const f = clamp(t*(1+i%5*.19));
    const tip = (24+size*out(f))*(.58+i*37%97/90);
    const base = tip*(.08+.85*out(f*.7));
    const width = (i%3 ? 2.2 : 11)*(1-f);
    c.globalAlpha = 1-f;
    c.fillStyle = ["#fff","#ffb12d","#ff3621","#190c17"][i%4];
    c.beginPath();
    c.moveTo(tip,0);
    c.lineTo(base,-width);
    c.lineTo(base*.56,0);
    c.lineTo(base*1.03,width*.48);
    c.fill();
  }
  c.restore();
}

export function drawSeriousPunch(c: Pen, elapsed: number, distance: number, size: number, critical: boolean) {
  c.save();
  const unit = size/164*(critical ? 1.1 : 1);
  c.scale(unit,unit);
  const target = distance/unit;
  const wind = clamp(1+elapsed/SERIOUS_FLIGHT);
  const pull = out(wind*1.55);
  const rush = clamp(1+elapsed/340)**2.2;
  const pos = (72-39*pull)*(1-rush)+target*rush;
  if(elapsed < 270) {
    const fade = 1-out((elapsed-84)/186);
    c.globalAlpha = fade*out(wind*3);
    const trail = c.createLinearGradient(0,0,pos,0);
    trail.addColorStop(0,"#ff1b1300");
    trail.addColorStop(.7,"#f11922");
    trail.addColorStop(1,"#fff8c5");
    c.fillStyle = trail;
    c.beginPath();
    c.moveTo(0,-12);
    c.lineTo(pos-28*rush,-12-14*rush);
    c.lineTo(pos-28*rush,12+14*rush);
    c.lineTo(0,12);
    c.fill();
    for(let i=0;i<44;i++){
      const side = i%2 ? 1 : -1;
      const phase = (wind*2.2+i*.38197)%1;
      const y = side*(24+i*13%54);
      const x = pos-phase*(98+pos*.85);
      const streak = (1-phase)*(26+pos*.38);
      c.fillStyle = ["#ff4130","#fff4d8","#ffbd45","#ff4333"][i%4];
      c.beginPath();
      c.moveTo(x-streak,y);
      c.lineTo(x,y*.77);
      c.lineTo(x-streak,y+(i%5 ? 1.2 : 4)*side);
      c.fill();
    }
    pressure(c,pos-43,85-39*pull+34*rush,3+5*rush,wind*5);
    if (rush>.25) pressure(c,pos*.32,60*rush,5,-wind*6);
    c.save();
    c.translate(pos,0);
    c.rotate((1-rush)*(-.29+pull*.15));
    const scale = (.58+.18*pull+.24*rush)*out(wind*4);
    c.scale(scale,scale);
    glove(c);
    c.restore();
  }
  c.globalAlpha = 1;
  if(elapsed>=0){
    c.translate(target,0);
    impact(c,clamp(elapsed/SERIOUS_BURST),critical);
  }
  c.restore();
}

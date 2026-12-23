// Coordinates follow the shot: the caster is at zero and the target is on +X.
export const ARROW_FLIGHT = 1200;
export const ARROW_BURST = 880;
type Pen = CanvasRenderingContext2D;
const tau = Math.PI * 2;
const clamp = (n: number) => Math.max(0, Math.min(1,n));
const ease = (n: number) => 1 - (1-clamp(n))**3;
const heat = ["#ff2b0a", "#ff7414", "#ffd046", "#fffbd0"];

function glow(c: Pen, x: number, r: number) {
  const g = c.createRadialGradient(x,0,0,x,0,r);
  g.addColorStop(0,"#fff8b6");
  g.addColorStop(.14,"#ffbc32f2");
  g.addColorStop(.38,"#ff480ba6");
  g.addColorStop(1,"#fa160000");
  c.fillStyle = g;
  c.fillRect(x-r,-r,2*r,2*r);
}

// A tapered, curling tongue of flame. Varying the bend over time keeps the
// base attached to the shaft while the tip peels away into the wake.
function flame(c: Pen, x: number, y: number, length: number, width: number, bend: number, color: string) {
  c.fillStyle = color;
  c.beginPath();
  c.moveTo(x,y);
  c.bezierCurveTo(x+length*.24,y-width,x+length*.55,y+bend+width*.4,x+length,y+bend);
  c.bezierCurveTo(x+length*.56,y+bend+width,x+length*.47,y+width,x,y);
  c.fill();
}

function bow(c: Pen, draw: number, snap: number, phase: number) {
  const nock = -12-49*draw+105*snap;
  c.save();
  c.globalAlpha *= 1-snap;
  glow(c,nock,46);
  for (const side of [-1,1]) {
    c.save();
    c.scale(1,side);
    const tip = 4 - 19*draw;
    c.beginPath();
    c.moveTo(nock,0);
    c.lineTo(tip,72);
    c.strokeStyle = "#ffda78";
    c.lineWidth = 1.3;
    c.stroke();
    for (let i=0;i<9;i++) {
      const f = i/9;
      flame(c,26-38*f*f,68*f,-18-16*Math.sin(i*7+phase),7,12+6*Math.sin(phase+i),"#ff4814c9");
    }
    c.beginPath();
    c.moveTo(25,0);
    c.bezierCurveTo(34,39,tip+7,51,tip,72);
    c.quadraticCurveTo(tip+1,59,tip+17,44);
    for(const [i,w] of [12,7,3,1].entries()) {
      c.strokeStyle = heat[i];
      c.lineWidth = w;
      c.stroke();
    }
    c.restore();
  }
  c.restore();
}

function arrow(c: Pen, tip: number, phase: number, travel: number) {
  c.save();
  c.translate(tip,0);
  const length = Math.max(128,tip);
  const paint = c.createLinearGradient(-length,0,0,0);
  paint.addColorStop(0,"#ff110000");
  paint.addColorStop(.6,"#ff380cee");
  paint.addColorStop(1,"#ffe551");
  c.fillStyle = paint;
  c.fillRect(-length,-6,length-8,12);
  for (let i=0;i<26;i++) {
    const sign = i%2 ? 1 : -1;
    const f = (i*.38197+phase*.045)%1;
    const curl = Math.sin(i*13+phase);
    const w = (1-f)*(13+travel*13);
    flame(c,-12-f*(length-30),sign*w*.46,-(30+travel*65)*(1-f*.5),
      w,sign*w*(.7+curl*.8),i%3 ? "#ff420bda" : "#ffb327");
  }
  for (let i=0; i<24 && travel>0; i++) {
    const age = (i*.328 + phase*.09)%1;
    const side = i%2 ? 1 : -1;
    const y = side*(9+age*(18+(i*13)%34));
    c.fillStyle = heat[i%4];
    c.fillRect(-age*length,y,-travel*(5+14*age),1.7);
  }
  glow(c,-18,48);
  c.fillStyle = "#fffacb";
  c.fillRect(-123,-1.8,107,3.6);
  for(const side of [-1,1]) {
    c.save();
    c.scale(1,side);
    // Barbed facets, cutouts and split fletching stay crisp through the glow.
    for (const [shape,color] of [
      ["M0 0 L-48 23 L-35 7 L-67 13 L-40 0Z","#ff510a"],
      ["M0 0 L-42 16 L-30 5 L-56 8 L-37 0Z","#ffde45"],
      ["M0 0 L-37 10 L-21 2 L-75 0Z","#ffffe2"],
      ["M-90 1 L-116 13 L-127 13 L-111 1Z","#ffcb4b"],
      ["M-103 1 L-129 8 L-118 1Z","#fff9bd"],
    ]) {
      c.fillStyle = color;
      c.fill(new Path2D(shape));
    }
    c.restore();
  }
  c.restore();
}

function detonate(c: Pen, t: number) {
  const radius = 95*ease(t*1.45);
  c.globalAlpha = 1-clamp(t*1.7);
  glow(c,0,155);
  c.globalCompositeOperation = "lighter";
  for(let i=0;i<2;i++){
    c.beginPath();
    c.ellipse(0,0,radius*(i ? .36 : .95),radius*(i ? 1.65 : 1),0,0,tau);
    c.lineWidth = (1-t)*(i ? 3 : 6);
    c.strokeStyle = i ? "#ffe995" : "#ff5722";
    c.stroke();
  }
  c.save();
  for (let i=0;i<32;i++) {
    c.rotate(2.4);
    const f = (i*.618)%1;
    const age = clamp(t*(1.35+f));
    c.globalAlpha = (1-age)**1.4;
    const reach = (radius+12)*(.55+f);
    const base = reach*age*.7;
    const bend = Math.sin(i*11+t*8)*reach*.23;
    flame(c,base,0,reach-base,24*(1-age),bend,"#ff3509");
    flame(c,base,0,(reach-base)*.75,10*(1-age),bend*.65,"#ffb51a");
  }
  c.restore();
  c.globalAlpha = 1-clamp(t*4);
  glow(c,0,90);
  c.globalCompositeOperation = "source-over";
  for (let i=0;i<58;i++) {
    const a = i*2.4;
    const life = clamp(t*(1+(i%5)*.22));
    const reach = (48+(i*47)%126)*ease(life);
    c.globalAlpha = 1-life;
    c.save();
    c.translate(Math.cos(a)*reach,Math.sin(a)*reach);
    c.rotate(a+Math.sin(t*8+i)*.32);
    c.fillStyle = heat[i%4];
    c.fillRect(0,-1,-(3+17*(1-life)**3),i%3 ? 1.7 : 3);
    c.restore();
  }
}

export function drawFireArrow(c: Pen, elapsed: number, distance: number, size: number, critical: boolean) {
  const unit = size/160*(critical ? 1.12 : 1);
  const target = distance/unit;
  const ms = elapsed+ARROW_FLIGHT;
  const phase = ms*.014;
  const pull = clamp(ms/730);
  const release = clamp((ms-780)/420);
  const travel = release**1.65;
  const tip = 111-49*pull;
  c.save();
  c.scale(unit,unit);
  if(elapsed<0){
    c.globalAlpha = ease(ms/370);
    bow(c,pull,ease(release*3),phase);
    c.save();
    c.globalAlpha *= 1-release;
    for(let i=0;i<36;i++) {
      const f = (ms/690+i*.618)%1;
      const a = i*1.731+f*1.16;
      const r = 106*(1-f);
      c.fillStyle = heat[i%4];
      c.fillRect(Math.cos(a)*r-45*pull,Math.sin(a)*r,2+f*3,1.5);
    }
    c.restore();
    c.globalAlpha *= ease((ms-120)/400);
    arrow(c,tip+(target-tip)*travel,phase,travel);
  } else {
    if (elapsed<170) {
      c.globalAlpha = 1-elapsed/170;
      arrow(c,target,phase,1);
    }
    c.translate(target,0);
    detonate(c,clamp(elapsed/ARROW_BURST));
  }
  c.restore();
}

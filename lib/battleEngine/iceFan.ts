// +X follows the line between the cards. The cutting edge reaches the
// defender at elapsed = 0, including on diagonal and reverse shots.
export const FAN_FLIGHT = 1200;
export const FAN_BURST = 860;
type Pen = CanvasRenderingContext2D;
const tau = Math.PI * 2;
const clamp = (n: number) => Math.min(1, Math.max(0,n));
const ease = (n: number) => 1-(1-clamp(n))**3;
function smooth(n: number) {
  const t = clamp(n);
  return t*t*(3-2*t);
}

function glow(c: Pen, x: number, r: number) {
  const g = c.createRadialGradient(x,0,0,x,0,r);
  g.addColorStop(0,"#efffff");
  g.addColorStop(.22,"#5bffffbb");
  g.addColorStop(.56,"#1784ff55");
  g.addColorStop(1,"#183dff00");
  c.fillStyle = g;
  c.fillRect(x-r,-r,2*r,2*r);
}

function glint(c: Pen, x: number, y: number, r: number) {
  c.beginPath();
  c.moveTo(x-r,y);
  c.quadraticCurveTo(x,y,x,y-r*1.6);
  c.quadraticCurveTo(x,y,x+r,y);
  c.quadraticCurveTo(x,y,x,y+r*1.6);
  c.quadraticCurveTo(x,y,x-r,y);
  c.fillStyle = "#fff";
  c.fill();
}

function fan(c: Pen, open: number, clock: number) {
  const spread = .055+open*1.08;
  const step = spread/7;
  const panel = c.createLinearGradient(38,0,62,0);
  ["#121e54","#3976b6","#65f6ff","#163884"].forEach((v,i)=>panel.addColorStop(i/3,v));
  const ice = c.createLinearGradient(0,0,102,0);
  ["#170e37","#143676","#009fe8","#baffff","#fff"].forEach((v,i)=>ice.addColorStop([0,.38,.71,.94,1][i],v));
  c.save();
  c.rotate(-spread);
  for (let i=0;i<14;i++) {
    c.save();
    c.rotate(step*.5);
    const w = 94*Math.tan(step*.5);
    const tip = 100+(i%2 ? 4 : 0);
    c.fillStyle = ice;
    c.beginPath();
    c.moveTo(0,0);
    c.lineTo(94,-w);
    c.lineTo(tip,0);
    c.lineTo(94,w);
    c.fill();
    c.fillStyle = i%2 ? "#30329680" : "#10336e77";
    c.beginPath();
    c.moveTo(22,0);
    c.lineTo(94,w);
    c.lineTo(tip,0);
    c.fill();
    c.fillStyle = "#edffff";
    c.beginPath();
    c.moveTo(70,0);
    c.lineTo(92,-w*.55);
    c.lineTo(tip,0);
    c.lineTo(92,-w*.22);
    c.fill();
    c.fillStyle = panel;
    c.beginPath();
    c.moveTo(38,-w*.42);
    c.lineTo(62,0);
    c.lineTo(38,w*.42);
    c.fill();
    c.fillStyle = "#fff6b8";
    c.fillRect(66,-1.4,2.8,2.8);
    c.restore();
    c.rotate(step);
  }
  c.rotate(-2*spread);
  for (const [radius,width,color] of [[39,4,"#081c44"],[41,1.5,"#ffd478"],[63,1,"#e0ffff"],[72,1.3,"#c6fffb"]] as const) {
    c.beginPath();
    c.arc(0,0,radius,0,2*spread);
    c.strokeStyle=color;
    c.lineWidth=width;
    c.stroke();
  }
  for(let i=0;i<=14;i++) {
    const guard = i===0 || i===14;
    c.fillStyle = guard ? "#ffcb6c" : "#08243e";
    c.fillRect(-6,guard ? -2 : -.85,guard ? 102 : 48,guard ? 4 : 1.7);
    c.fillStyle = guard ? "#3e2851" : "#b9ffff";
    c.fillRect(3,-.6,guard ? 88 : 34,1.2);
    glint(c,94,0,open*5*Math.max(0,Math.sin(clock*.009-i*.71))**4);
    c.rotate(step);
  }
  c.restore();
  for (const [r,color] of [[8,"#0e1735"],[6,"#ffc96b"],[4,"#016ba6"],[2,"white"]] as const) {
    c.fillStyle=color;
    c.beginPath();
    c.arc(0,0,r,0,tau);
    c.fill();
  }
}

// Tapered crescents sweep across the card in a single direction.
function cut(c: Pen, elapsed: number, shattered: boolean) {
  const t = smooth((elapsed+155)/345);
  c.save();
  c.rotate(.36);
  c.globalCompositeOperation = "lighter";
  c.globalAlpha = 1-smooth((elapsed-50)/350);
  for(let i=0;i<3;i++) {
    const length = i===0 ? 142 : 109;
    const shift = (i===1 ? -18 : i===2 ? 16 : 0);
    const reach = clamp(t*1.22-i*.09);
    const w = (i===0 ? 15 : 4)*(shattered ? 1.45 : 1);
    c.beginPath();
    for(let j=0;j<=48;j++){
      const u = (j<=24 ? j : 48-j)/24*reach;
      const bend = 1-(2*u-1)**2;
      const taper = smooth((reach-u)*7);
      const x = shift-58+58*bend+(j>24 ? -1 : 1)*w*bend*taper;
      c.lineTo(x,length*(2*u-1));
    }
    c.fillStyle = i===0 ? "#88efff" : "#388bff";
    c.fill();
  }
  c.restore();
}

function shatter(c: Pen, t: number, enhanced: boolean) {
  c.save();
  c.globalAlpha = 1-smooth(t*2.5);
  glow(c,0,enhanced ? 142 : 94);
  if (enhanced) {
    for(let i=0;i<9;i++) {
      c.rotate(2.4);
      c.beginPath();
      c.moveTo(0,0);
      c.lineTo(32,9);
      c.lineTo(48,-1);
      c.lineTo(81+i*4,14);
      c.strokeStyle="#dfffff";
      c.lineWidth=1.7;
      c.stroke();
    }
  }
  for(let i=0;i<(enhanced ? 56 : 28);i++){
    const f = clamp(t*(1+i%6*.14));
    const a = i*2.4;
    const d = ease(f)*(44+(i*47%97))*(enhanced ? 1.19 : 1);
    const r = (i%3 ? 5 : 16)*(1-f)*(enhanced ? 1.4 : 1);
    c.save();
    c.globalAlpha = 1-f*f;
    c.translate(Math.cos(a)*d,Math.sin(a)*d);
    c.rotate(a+Math.sin(i*37)*f*4);
    c.fillStyle="#63d4ff";
    c.beginPath();
    c.moveTo(r,0);
    c.lineTo(-r,r*.42);
    c.lineTo(-r*.23,-r*.5);
    c.fill();
    c.fillStyle="#fff";
    c.beginPath();
    c.moveTo(r,0);
    c.lineTo(-r*.23,-r*.5);
    c.lineTo(-r*.45,0);
    c.fill();
    if (i%4===0) glint(c,0,0,7*(1-f));
    c.restore();
  }
  c.restore();
}

export function drawIceFan(c: Pen, elapsed: number, distance: number, size: number, critical: boolean, shattered: boolean) {
  c.save();
  const unit = size/160*(critical ? 1.1 : 1);
  c.scale(unit,unit);
  const target = distance/unit;
  const ms = elapsed+FAN_FLIGHT;
  const open = ease((ms-80)/550);
  const flight = smooth((ms-600)/600);
  const sweep = smooth((elapsed+300)/520);
  const angle = -.38 - .9*flight + 1.84*sweep;
  const x = (target-98)*flight - 32*(1-flight) + 18*smooth(elapsed/230);
  const y = -36*Math.sin(Math.PI*flight) + 58*smooth(elapsed/210);
  if (elapsed < 250) {
    c.save();
    c.globalAlpha = ease(ms/190)*(1-smooth((elapsed-25)/225));
    c.translate(x,y);
    c.rotate(angle);
    c.scale(.64+.36*open,.64+.36*open);
    glow(c,51,106);
    for (let i=0;i<18;i++) {
      const a = i*2.4+ms*.002;
      const r = 45+(i*13)%44;
      glint(c,48+Math.cos(a)*r,Math.sin(a)*r,3*(.5+.5*Math.sin(ms*.009+i)));
    }
    fan(c,open,ms);
    c.restore();
  }
  c.translate(target,0);
  if (elapsed > -155 && elapsed < 400) cut(c,elapsed,shattered);
  if (elapsed >= 0) shatter(c,clamp(elapsed/FAN_BURST),shattered);
  c.restore();
}

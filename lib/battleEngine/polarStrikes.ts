// Local +X points from the caster to the actual hit slot. Zero is impact.
export const POLAR_FLIGHT = 1200;
export const POLAR_BURST = 900;
type Pen = CanvasRenderingContext2D;
const tau = Math.PI * 2;
const clamp = (x: number) => Math.max(0, Math.min(1, x));
const out = (x: number) => 1-(1-clamp(x))**3;
const smooth = (x: number) => clamp(x)**2*(3-2*clamp(x));

function aura(c: Pen, radius: number, color: string) {
  const g = c.createRadialGradient(0,0,0,0,0,radius);
  g.addColorStop(0,"#ffffff");
  g.addColorStop(.21,color);
  g.addColorStop(.52,color+"83");
  g.addColorStop(1,color+"00");
  c.fillStyle=g;
  c.fillRect(-radius,-radius,2*radius,2*radius);
}

function flare(c: Pen, length: number, width: number) {
  c.fillStyle = "#fff";
  c.beginPath();
  c.moveTo(0,-length);
  c.bezierCurveTo(width,0,0,-width,length*.58,0);
  c.bezierCurveTo(0,width,width,0,0,length);
  c.bezierCurveTo(-width,0,0,width,-length*.58,0);
  c.bezierCurveTo(0,-width,-width,0,0,-length);
  c.fill();
}

// Rings cross behind and in front of the dark center, like a tilted disk.
function disk(c: Pen, phase: number, front: boolean) {
  c.save();
  c.rotate(1.18+.28*Math.sin(phase*.39));
  c.scale(1,.26);
  const start = front ? 0 : Math.PI;
  for(let i=0;i<12;i++){
    c.beginPath();
    const offset = .5+.5*Math.sin(phase*1.75+i*2.4);
    c.arc(0,0,31+i*3,start+offset*.52,start+Math.PI-offset*.37);
    c.lineWidth = i%3===0 ? 3 : 1.4;
    c.strokeStyle = ["#d4ffff","#1a90ff","#6eedff","#094df6"][i%4];
    c.stroke();
  }
  c.restore();
}

function singularity(c: Pen, scale: number, phase: number) {
  if(scale<.015) return;
  c.save();
  c.scale(scale,scale);
  aura(c,98,"#0656ff");
  disk(c,phase,false);
  const g = c.createRadialGradient(0,0,0,0,0,34);
  g.addColorStop(0,"#01051b");
  g.addColorStop(.54,"#04104b");
  g.addColorStop(.68,"#056aff");
  g.addColorStop(.8,"#e8ffff");
  g.addColorStop(.88,"#48ecff");
  g.addColorStop(1,"#0618a4");
  c.fillStyle = g;
  c.beginPath();
  c.arc(0,0,34,0,tau);
  c.fill();
  for(let i=0;i<9;i++){
    c.beginPath();
    const start = phase*(i%2 ? 1 : -.6)+i*2.4;
    c.arc(0,0,25+i*1.8,start,start+1.25);
    c.strokeStyle = i%3 ? "#56dcff" : "#fff";
    c.lineWidth = i%2 ? 2.4 : 1;
    c.stroke();
  }
  disk(c,phase,true);
  c.restore();
}

function gravity(c: Pen, phase: number, radius: number) {
  c.save();
  c.rotate(phase*.35);
  for(let i=0;i<35;i++){
    c.rotate(2.4);
    const age = (phase*.19+i*.307)%1;
    const r = radius*(1-age*.86);
    c.save();
    c.rotate(age*1.6);
    c.globalAlpha *= Math.sin(age*Math.PI);
    c.beginPath();
    c.moveTo(r,0);
    c.quadraticCurveTo(r*1.1,-r*.24,r*.95,-r*.57);
    c.quadraticCurveTo(r*1.07-3,-r*.31,r,0);
    c.fillStyle = i%2 ? "#298cff" : "#9dfaff";
    c.fill();
    c.translate(r,0);
    c.rotate(i+phase);
    const w = i%4 ? 2 : 5;
    c.fillStyle = i%4 ? "#eaffff" : "#082e9e";
    c.fillRect(-w,-w,w*2,w*1.5);
    c.fillStyle = "#70daff";
    c.fillRect(-w,-w,w*2,1.4);
    c.restore();
  }
  c.restore();
}

export function drawBlue(c: Pen, elapsed: number, distance: number, size: number, critical: boolean) {
  c.save();
  const unit = size/170*(critical ? 1.14 : 1);
  c.scale(unit,unit);
  const ms = elapsed+POLAR_FLIGHT;
  const phase = ms*.009;
  const travel = smooth((ms-570)/630);
  const collapse = smooth((elapsed-85)/390);
  const target = distance/unit;
  const x = target*travel;
  const y = Math.sin(travel*Math.PI)*24;
  if(travel>0 && travel<1){
    c.save();
    c.globalAlpha = Math.sin(Math.PI*travel);
    for(let i=0;i<6;i++){
      c.beginPath();
      c.moveTo(0,0);
      c.quadraticCurveTo(x*.6,65-i*16,x,y);
      c.strokeStyle = i%2 ? "#2f66ff" : "#96faff";
      c.lineWidth = i%2 ? 4 : 1;
      c.stroke();
    }
    c.restore();
  }
  c.translate(x,y);
  c.globalAlpha = out(ms/240);
  gravity(c,phase,(90+61*travel)*(1-collapse));
  singularity(c,out(ms/480)*(.85+.38*travel)*(1-collapse),phase);
  // The event horizon pinches into a thin blue-white line and vanishes.
  if(elapsed>0){
    const t = elapsed/POLAR_BURST;
    c.globalAlpha = 1-smooth(t/.55);
    c.strokeStyle = "#7fefff";
    c.lineWidth = 2.5;
    c.beginPath();
    c.arc(0,0,139*(1-smooth(t/.58)),0,tau);
    c.stroke();
    c.globalAlpha = smooth((t-.24)/.22)*(1-smooth((t-.46)/.54));
    aura(c,62,"#008dff");
    flare(c,128,2);
  }
  c.restore();
}

function flareCore(c: Pen, scale: number, phase: number) {
  if(scale<.015) return;
  c.save();
  c.scale(scale,scale);
  aura(c,105,"#ff002d");
  c.rotate(phase*.29);
  for(let i=0;i<14;i++){
    c.rotate(tau/14);
    const len = 39+18*Math.sin(phase*1.3+i*37);
    c.beginPath();
    c.moveTo(14,-5);
    c.lineTo(len,1);
    c.lineTo(32,5);
    c.lineTo(43,12);
    c.lineTo(12,4);
    c.fillStyle = i%2 ? "#ff4751" : "#ff0722";
    c.fill();
  }
  const g = c.createRadialGradient(0,0,0,0,0,27);
  g.addColorStop(0,"#fff");
  g.addColorStop(.38,"#fff9c9");
  g.addColorStop(.55,"#ff6847");
  g.addColorStop(.83,"#eb0020");
  g.addColorStop(1,"#ffb78e");
  c.fillStyle = g;
  c.beginPath();
  c.arc(0,0,27,0,tau);
  c.fill();
  for (let i=0;i<3;i++){
    const start = i*tau/3-phase*.84;
    c.beginPath();
    c.arc(0,0,31+i*3,start,start+1.38);
    c.strokeStyle = "#ffceb8";
    c.lineWidth = 1.3;
    c.stroke();
  }
  flare(c,68,2.5);
  c.restore();
}

function repel(c: Pen, t: number) {
  c.save();
  c.globalAlpha = 1-smooth(t*2);
  aura(c,148,"#ff1736");
  for(let i=0;i<3;i++){
    const f = clamp(t*1.6-i*.14);
    if(!f) continue;
    c.globalAlpha = (1-f)**1.5;
    c.lineWidth = (i===1 ? 5 : 12)*(1-f);
    c.strokeStyle = ["#ff0027","#ffede1","#ff5038"][i];
    c.beginPath();
    const r = out(f)*132;
    c.ellipse(0,0,r*(i===1 ? .42 : 1),r*(i===1 ? 1.43 : 1),-.18,0,tau);
    c.stroke();
  }
  for(let i=0;i<56;i++){
    c.rotate(2.4);
    const f = clamp(t*(1+i%6*.21));
    const tip = (87+i*47%108)*out(f);
    const w = (i%3===0 ? 8 : 2)*(1-f);
    c.globalAlpha = 1-f;
    c.fillStyle = ["#ff1547","#ff884d","#fff4d8","#db001d"][i%4];
    c.beginPath();
    c.moveTo(tip,0);
    c.lineTo(tip*.7,-w);
    c.lineTo(tip*(.15+.74*f),w*.4);
    c.fill();
  }
  c.restore();
  flareCore(c,1.45*(1-out(t*2.6)),t*10);
}

export function drawRed(c: Pen, elapsed: number, distance: number, size: number, critical: boolean) {
  c.save();
  const unit = size/170*(critical ? 1.14 : 1);
  c.scale(unit,unit);
  const ms = elapsed+POLAR_FLIGHT;
  const phase = ms*.012;
  const launch = clamp(1+elapsed/360);
  const x = distance/unit*launch**1.7;
  if(x>0 && elapsed<230){
    const trail = c.createLinearGradient(0,0,x,0);
    trail.addColorStop(0,"#f0003100");
    trail.addColorStop(.6,"#ff163f");
    trail.addColorStop(1,"#fff3c4");
    c.globalAlpha = 1-clamp(elapsed/230);
    c.fillStyle = trail;
    for(let i=-5;i<=5;i++){
      c.beginPath();
      c.moveTo(0,i*4);
      c.lineTo(x,i*7);
      c.lineTo(x,i*7+5);
      c.fill();
    }
  }
  c.translate(x,0);
  c.globalAlpha = 1;
  if(elapsed<0){
    const charge = out(ms/640);
    const squeeze = 1-.56*smooth((ms-555)/285);
    flareCore(c,charge*squeeze+launch,phase);
    if(ms<840){
      c.globalAlpha = smooth((ms-540)/240)*(1-launch);
      flare(c,132,1.2);
    }
  } else {
    repel(c,elapsed/POLAR_BURST);
  }
  c.restore();
}

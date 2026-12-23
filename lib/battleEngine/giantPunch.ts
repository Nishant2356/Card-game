// Local +X runs from attacker to defender. The leading knuckles reach the
// target at elapsed=0, regardless of screen orientation or network catch-up.
export const PUNCH_FLIGHT = 1150;
export const PUNCH_BURST = 650;
type Pen = CanvasRenderingContext2D;
const turn = Math.PI * 2;
const clamp = (t: number) => Math.min(1, Math.max(0, t));
const ease = (t: number) => 1 - (1 - clamp(t)) ** 3;

function ring(c: Pen, x: number, radius: number, ratio: number, width: number, color: string) {
  c.beginPath();
  c.ellipse(x, 0, radius * ratio, radius, 0, 0, turn);
  c.lineWidth = width;
  c.strokeStyle = color;
  c.stroke();
}

// Palm view with individually curled fingers and an overlapping thumb.
function fist(c: Pen) {
  c.save();
  c.rotate(Math.PI / 2);
  c.lineJoin = "round";
  const shell = c.createLinearGradient(-57, -40, 43, 38);
  ["#ffb43c","#c62d20","#4e1023","#130e20","#771526"].forEach((v,i)=>shell.addColorStop(i/4,v));
  const plate = c.createLinearGradient(0,-55,0,9);
  ["#fffcd4","#ff9d37","#d3271b","#520e21","#180c1a"].forEach((v,i)=>plate.addColorStop(i/4,v));
  function shape(d: string, color: string | CanvasGradient, stroke = "#210a18", width = 2.2) {
    const path = new Path2D(d);
    c.fillStyle = color;
    c.fill(path);
    if (width) {
      c.strokeStyle = stroke;
      c.lineWidth = width;
      c.stroke(path);
    }
  }
  shape("M-30 66 L-34 42 Q-57 28 -56 4 L-52 -29 L-30 -42 L22 -49 L53 -22 L51 14 L32 45 L30 66Z",shell,"#ffbf4c",3);
  shape("M-48 7 Q-40 38 -14 44 L22 41 L40 13 L-19 15Z","#240e1d");
  shape("M-32 47 Q0 57 32 46 L31 56 Q0 66 -31 55Z","#fb8429");
  for(let i=0;i<4;i++){
    c.save();
    c.translate(-40+i*26, [11,0,3,9][i]);
    c.rotate((i-1.5)*.072);
    shape("M-13 -38 Q-14 -51 -6 -53 L5 -54 Q13 -53 14 -43 L14 -12 L10 1 Q6 6 -6 4 L-13 -6Z",plate);
    shape("M-11 -37 L-8 -48 L4 -51 L10 -47 L1 -46Z","#fff5b1","",0);
    shape("M-11 -21 L-2 -26 L11 -23 L2 -21 L-9 -16Z","#370b19","",0);
    shape("M-11 -14 Q-4 -21 10 -16 L7 -6 L-6 -3Z",shell);
    c.restore();
  }
  shape("M49 -9 Q39 -21 26 -17 L-9 -12 Q-23 -10 -20 2 Q-18 12 0 13 L14 12 Q-2 22 4 35 L21 42 Q47 34 52 13Z",shell);
  shape("M-16 -6 L-1 -10 L6 -6 L3 4 L-11 5Z","#e85127");
  shape("M7 -10 L30 -15 L41 -11 L24 -10 L12 -4Z","#ffcf64","",0);
  shape("M47 1 L43 19 L23 36 L37 16Z","#ff6724","",0);
  c.restore();
}

function electricity(c: Pen, time: number, radius: number) {
  c.save();
  c.rotate(time * .001);
  for(let i=0;i<7;i++){
    c.rotate(turn/7);
    const bend = Math.sin(i*37 + Math.floor(time/70)*2);
    c.beginPath();
    c.moveTo(radius*.64,0);
    c.lineTo(radius*.94,radius*.18*bend);
    c.lineTo(radius*.88,radius*.36*bend);
    c.lineTo(radius*1.25,radius*.24*bend);
    c.lineTo(radius*1.51,radius*.56*bend);
    c.strokeStyle = "#ff3424"; c.lineWidth = 4; c.stroke();
    c.strokeStyle = "#fff4a5"; c.lineWidth = 1.3; c.stroke();
  }
  c.restore();
}

export function drawPunch(c: Pen, elapsed: number, distance: number, size: number, critical: boolean) {
  const wind = ease((elapsed+PUNCH_FLIGHT)/640);
  const launch = clamp(1+elapsed/540);
  const travel = launch ** 2.15;
  const release = ease((elapsed-90)/290);
  const scale = size / 115 * (critical ? 1.13 : 1) * wind * (.48 + .52 * launch);
  const head = distance*travel + scale*54*(1-travel) - release*size*.16;
  const center = head - scale*54;
  c.save();
  if (scale > 0 && release < 1) {
    c.globalAlpha = wind*(1-release);
    const r = scale*58;
    const heat = c.createRadialGradient(center,0,0,center,0,r*1.85);
    heat.addColorStop(0,"#fff5af"); heat.addColorStop(.45,"#ff4a10db"); heat.addColorStop(1,"#ff180000");
    c.fillStyle = heat;
    c.fillRect(center-2*r,-2*r,4*r,4*r);
    if (center > 0) {
      const trail = c.createLinearGradient(0,0,center,0);
      trail.addColorStop(0,"#ff341000"); trail.addColorStop(.58,"#ff4617"); trail.addColorStop(1,"#ffed85");
      c.fillStyle = trail;
      for(let i=-9;i<=9;i++){
        const y = r*i/10;
        c.beginPath();
        c.moveTo(center,y);
        c.lineTo(center*((i*i)%7)/12,y*.45);
        c.lineTo(center,y+r*(i%2 ? .035 : .17));
        c.fill();
      }
      for (let i=1;i<=3;i++) ring(c,center*i/4,r*(.35+.2*i),.23,2,"#ffeab6b8");
    }
    c.save();
    c.translate(center,0);
    electricity(c,elapsed,r);
    c.scale(scale,scale);
    c.rotate(-.38*(1-launch));
    fist(c);
    c.restore();
  }
  if (elapsed >= 0) {
    c.translate(distance,0);
    const t = clamp(elapsed/PUNCH_BURST);
    const expansion = ease(t);
    c.globalAlpha = (1-t)**2;
    const flash = c.createRadialGradient(0,0,0,0,0,size*.96);
    flash.addColorStop(0,"white"); flash.addColorStop(.2,"#fff4b4"); flash.addColorStop(.47,"#ff702b"); flash.addColorStop(1,"#ff281000");
    c.fillStyle = flash;
    c.fillRect(-size,-size,size*2,size*2);
    ring(c,0,size*(.08+expansion*.85),1,8*(1-t),"#fffcd8");
    ring(c,0,size*(.1+expansion),.65,3*(1-t),"#ffbb44");
    c.globalAlpha = 1-t;
    for(let i=0;i<42;i++){
      c.rotate(2.4);
      const reach = size*(.5+(i*.37)%1);
      const tip = reach*expansion;
      const width = size*(i%3 ? .012 : .048)*(1-t);
      c.fillStyle = ["#ff4522","#fffadf","#ffb52f"][i%3];
      c.beginPath();
      c.moveTo(tip,0);
      c.lineTo(tip*.74,-width);
      c.lineTo(tip*(.1+.85*t),width);
      c.fill();
    }
  }
  c.restore();
}

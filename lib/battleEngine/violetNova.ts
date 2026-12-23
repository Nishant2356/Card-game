// The canvas origin is the attacker. Local +X points to the actual hit slot.
export const NOVA_FLIGHT = 1200;
export const NOVA_BURST = 760;
type Pen = CanvasRenderingContext2D;
const tau = Math.PI * 2;
const clamp = (v: number) => Math.min(1, Math.max(0, v));
function smooth(v: number) {
  const t = clamp(v);
  return t*t*(3-2*t);
}

function light(c: Pen, radius: number, color: string) {
  const g = c.createRadialGradient(0,0,0,0,0,radius);
  g.addColorStop(0, "#ffffff");
  g.addColorStop(.16, color);
  g.addColorStop(.44, color+"73");
  g.addColorStop(1, color+"00");
  c.fillStyle = g;
  c.fillRect(-radius,-radius,2*radius,2*radius);
}

function orbit(c: Pen, radius: number, tilt: number, phase: number, color: string, width: number) {
  c.save();
  c.rotate(tilt);
  c.strokeStyle = color;
  c.lineWidth = width;
  c.beginPath();
  c.ellipse(0,0,radius,radius*.32,0,phase,phase+4.9);
  c.stroke();
  c.restore();
}

// Broken, rotating arcs give the plasma a continuously changing silhouette.
function core(c: Pen, radius: number, phase: number, color: string, rim: string) {
  if (radius < .5) return;
  c.save();
  c.scale(radius,radius);
  light(c, 2.85, color);
  const iris = c.createRadialGradient(-.14,-.12,0,0,0,1);
  iris.addColorStop(0, "#ffffff");
  iris.addColorStop(.29, rim);
  iris.addColorStop(.66, color);
  iris.addColorStop(.94, "#230b54");
  iris.addColorStop(1, rim);
  c.fillStyle = iris;
  c.beginPath();
  c.arc(0,0,1,0,tau);
  c.fill();
  c.globalCompositeOperation = "lighter";
  for (let i=0;i<12;i++) {
    const start = i*2.4 + phase*(i%2 ? 1 : -1);
    c.beginPath();
    c.arc(0,0,.39+i*.065,start,start+.65+(i%4)*.36);
    c.strokeStyle = i%3 ? color : rim;
    c.lineWidth = i%4 ? .025 : .064;
    c.stroke();
  }
  for (let i=0;i<3;i++) {
    orbit(c,1.32+i*.16,i*2.1+phase*.33,phase+i,rim,.026);
  }
  c.restore();
}

function flare(c: Pen, size: number) {
  c.fillStyle = "#fffaff";
  c.beginPath();
  c.moveTo(0,-size);
  c.quadraticCurveTo(.025*size,0,.43*size,0);
  c.quadraticCurveTo(.025*size,0,0,size);
  c.quadraticCurveTo(-.025*size,0,-.43*size,0);
  c.quadraticCurveTo(-.025*size,0,0,-size);
  c.fill();
}

function wake(c: Pen, length: number, r: number, phase: number) {
  if (length < 1) return;
  const beam = c.createLinearGradient(0,0,length,0);
  beam.addColorStop(0,"#5a00fa00");
  beam.addColorStop(.48,"#7920ff88");
  beam.addColorStop(.9,"#fa95ff");
  beam.addColorStop(1,"#ffffff");
  c.fillStyle = beam;
  c.beginPath();
  c.moveTo(0,0);
  c.lineTo(length,-r*.76);
  c.lineTo(length,r*.76);
  c.fill();
  c.globalCompositeOperation = "lighter";
  for(let i=0;i<8;i++) {
    const bend = Math.cos(phase+i*2.4)*r;
    c.beginPath();
    c.moveTo(0,0);
    c.bezierCurveTo(.42*length,bend*1.8,.7*length,-bend*1.5,length,bend*.8);
    c.strokeStyle = i%2 ? "#ea427ec4" : "#3482ffce";
    c.lineWidth = i%3 ? 1.4 : 3;
    c.stroke();
  }
  c.globalCompositeOperation = "source-over";
}

function collapse(c: Pen, t: number, critical: boolean) {
  const expand = 1-(1-t)**3;
  const r = (critical ? 111 : 92)*expand;
  c.globalAlpha = 1-smooth((t-.35)/.65);
  light(c, 126, "#8924ff");
  c.globalCompositeOperation = "lighter";
  for (let i=0;i<46;i++) {
    c.rotate(2.4);
    const tip = r*(.65+(i*.37)%1);
    const w = (i%4 ? 1.2 : 5)*(1-t);
    c.fillStyle = ["#e68aff","#573cff","#fff1ff","#cd267d"][i%4];
    c.beginPath();
    c.moveTo(tip,0);
    c.lineTo(tip*(.38+.59*t),-w);
    c.lineTo(tip*.84,w);
    c.fill();
  }
  for (let i=0;i<3;i++) {
    orbit(c,r*(1+i*.18),i*2.1+t,t*4,"#dcaaff",3*(1-t));
  }
  c.globalCompositeOperation = "source-over";
  const eclipse = 39*smooth(t*6)*(1-smooth((t-.24)/.54));
  c.beginPath();
  c.arc(0,0,eclipse,0,tau);
  c.fillStyle = "#180533";
  c.fill();
  c.strokeStyle = "#fff1ff";
  c.lineWidth = 2.5;
  c.stroke();
  orbit(c,eclipse*1.65,-.38,t*7,"#fd8bff",2);
  c.globalAlpha = 1-smooth(t*3.8);
  light(c,94,"#ed9cff");
  flare(c,145);
}

export function drawNova(c: Pen, elapsed: number, distance: number, size: number, critical: boolean) {
  c.save();
  // Use card-relative units so a diagonal shot keeps the same size as a straight one.
  const unit = size/160;
  c.scale(unit,unit);
  const length = distance/unit;
  const ms = elapsed + NOVA_FLIGHT;
  const phase = ms*.009;
  const fusion = smooth((ms-315)/355);
  const release = clamp((ms-770)/(NOVA_FLIGHT-770));
  const head = length*release**1.85;
  const r = (critical ? 41 : 35)*(.75+.25*release);
  if (elapsed < 0) {
    c.globalAlpha = smooth(ms/145);
    if (release < .4) {
      c.save();
      c.globalAlpha *= 1-smooth(release/.4);
      c.globalCompositeOperation = "lighter";
      for (let i=0; i<30; i++) {
        const f = (i*.38197 + ms/720)%1;
        const radius = 106-90*f;
        c.rotate(2.4);
        c.beginPath();
        c.arc(0,0,radius,phase*.23,phase*.23+.2*f);
        c.strokeStyle = i%2 ? "#709cff" : "#ff68ae";
        c.lineWidth = 1.8*Math.sin(Math.PI*f);
        c.stroke();
      }
      c.restore();
    }
    if (fusion < 1) {
      for (const side of [-1,1]) {
        c.save();
        c.rotate(-.64+fusion*1.36+ms*.001);
        c.translate(0,side*(1-fusion)*49);
        core(c, (11+7*smooth(ms/360))*(1-fusion*.38),side*phase,
          side<0 ? "#006aff" : "#ff154f",side<0 ? "#9bfaff" : "#ffb2be");
        c.restore();
      }
    }
    if (fusion > .5) {
      wake(c,head,r,phase);
      c.translate(head,0);
      core(c,r*smooth((fusion-.5)*2),phase,"#9a22ff","#ffceff");
      c.globalAlpha = 1-smooth(Math.abs(ms-665)/136);
      flare(c,106);
    }
  } else {
    c.globalAlpha = 1-smooth(elapsed/255);
    wake(c,length,r,phase);
    c.translate(length,0);
    collapse(c,clamp(elapsed/NOVA_BURST),critical);
  }
  c.restore();
}

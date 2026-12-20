// Layered canvas scenes. Bake the detailed scenery once per viewport size.
type Brush = CanvasRenderingContext2D;
const tau = Math.PI * 2;
const { sin, cos, pow } = Math;

function randomSource() {
  let state = 739;
  return () => (state = state * 16807 % 2147483647) / 2147483647;
}

function disk(c: Brush, x: number, y: number, r: number, color: string | CanvasGradient) {
  c.fillStyle = color;
  c.beginPath();
  c.arc(x, y, r, 0, tau);
  c.fill();
}

function light(c: Brush, x: number, y: number, r: number, color: string) {
  const g = c.createRadialGradient(x,y,0,x,y,r);
  g.addColorStop(0, color);
  g.addColorStop(1, "transparent");
  disk(c, x, y, r, g);
}

function line(c: Brush, x: number,y: number, u: number,v: number, width: number, color: string) {
  c.strokeStyle = color;
  c.lineWidth = width;
  c.beginPath();
  c.moveTo(x,y);
  c.lineTo(u,v);
  c.stroke();
}

// Scene coordinates are centred on the arena, with 1000 units on its shorter axis.
function cosmos(c: Brush, w: number, h: number) {
  const rand = randomSource();
  c.fillStyle = "#040418";
  c.fillRect(-w,-h,2*w,2*h);
  c.globalCompositeOperation = "lighter";
  for (let i = 0; i < 540; i++) {
    const x = (rand() - .5) * w;
    const y = -x * .42 + (rand() + rand() - 1) * h * .55;
    light(c, x, y, 20 + 215 * rand(), i % 3 ? "#25197719" : "#0064ac24");
  }
  for (let i = 0; i < 2400; i++) {
    const x = (rand() - .5) * w, y = (rand() - .5) * h;
    const r = .28 + pow(rand(), 8) * 2.3;
    disk(c,x,y,r, i % 4 ? "#a5caff99" : "#efccff");
    if (r > 2.3) {
      light(c,x,y,21,"#689dffbb");
      line(c,x-7,y,x+7,y,1,"#e4fbff");
      line(c,x,y-11,x,y+11,1,"#e4fbff");
    }
  }
  light(c,0,0,530,"#0862ff");
  c.rotate(-.3);
  // Hot, nearly edge-on accretion disk with a lensed arc over the shadow.
  for (let i = 0; i < 480; i++) {
    const r = 164 + pow(rand(), 2) * 610;
    const a = rand() * tau;
    c.beginPath();
    c.ellipse(0,0,r,r*.16,0,a,a+rand()*2);
    c.lineWidth = .45 + rand() * 2;
    c.strokeStyle = i%3 ? "#64dcff43" : "#b85aff64";
    c.stroke();
  }
  for (let i = 0; i < 170; i++) {
    const r = 164 + pow(rand(), 2) * 120;
    const a = rand() * tau;
    c.beginPath();
    c.arc(0,0,r,a,a+rand()*2);
    c.lineWidth = rand()*3+.5;
    c.strokeStyle = i%3 ? "#75bfff71" : "#ca70ff55";
    c.stroke();
  }
  c.globalCompositeOperation = "source-over";
  disk(c,0,0,167,"#e0fdff");
  disk(c,0,0,162,"#01010c");
  light(c,0,110,128,"#4d00bd77");
  c.scale(1,.145);
  light(c,0,96,535,"#2f74ff");
  light(c,0,96,350,"#f4ffff");
  c.scale(1,1/.145);
  for (let i = 0; i < 65; i++) {
    const r = 174 + pow(rand(), 2) * 550;
    c.beginPath();
    c.ellipse(0,0,r,r*.125,0,0,Math.PI);
    c.lineWidth = .5 + rand()*2;
    c.strokeStyle = "#ceffff84";
    c.stroke();
  }
}

function gate(c: Brush, scale: number, offset: number) {
  c.save();
  c.translate(offset,250-250*scale);
  c.scale(scale,scale);
  const black = "#10030c";
  for (const sign of [-1,1]) {
    const x = sign*158;
    line(c,x,-152,x*1.14,255,34,black);
    line(c,x-sign*12,-142,x*1.14-sign*12,250,4,"#9c1620");
    line(c,x*1.14,196,x*1.14,255,49,black);
    line(c,x*1.14,210,x*1.14,215,53,"#69101a");
  }
  line(c,-225,-74,225,-74,26,black);
  line(c,0,-153,0,-75,43,black);
  c.fillStyle = black;
  c.beginPath();
  c.moveTo(-290,-204);
  c.quadraticCurveTo(0,-140,290,-204);
  c.lineTo(253,-148);
  c.quadraticCurveTo(0,-119,-253,-148);
  c.fill();
  c.strokeStyle = "#ff8557";
  c.lineWidth = 4;
  c.beginPath();
  c.moveTo(-293,-205);
  c.quadraticCurveTo(0,-140,293,-205);
  c.stroke();
  c.beginPath();
  c.moveTo(-156,-63);
  c.quadraticCurveTo(0,33,156,-63);
  c.strokeStyle = black;
  c.lineWidth = 7;
  c.stroke();
  for (let i=-3;i<=3;i++) {
    const x = i*39, y = -16 - x*x*.002;
    line(c,x,y,x-7,y+22,8,black);
    line(c,x-7,y+20,x+3,y+26,8,black);
    line(c,x+2,y+24,x-4,y+42,8,black);
  }
  c.restore();
}

function shrine(c: Brush, w: number, h: number) {
  const rand = randomSource();
  c.fillStyle = "#160312";
  c.fillRect(-w,-h,w*2,h*2);
  light(c,0,-64,860,"#ff082c");
  light(c,0,-92,360,"#ff9745");
  disk(c,0,-93,225,"#ffbd78");
  disk(c,0,-93,218,"#ff5027");
  light(c,0,-93,212,"#ffb462");
  for (let i=0;i<2000;i++) {
    const x = (rand()-.5)*w, y = rand()*h*.68-h*.5;
    line(c,x,y,x+rand()*130,y-rand()*6,rand()*5+.3,"#30001420");
  }
  for (let layer=0;layer<3;layer++) {
    const ink = ["#9e1126","#54091a","#240312"][layer];
    for (let x=-w/2;x<w/2;x+=5) {
      const y = 118 + layer*60 - Math.abs(x)*.39 + sin(x*.018+layer)*30 - rand()*44;
      line(c,x,y,x,250,6,ink);
      if (rand()<.18) {
        const top = y-rand()*142;
        line(c,x,top,x,y+80,4,ink);
        for(let j=0;j<16;j++) line(c,x,top+j*7,x+(rand()-.5)*j*5,top+j*8+9,6,ink);
      }
    }
  }
  for (const sign of [-1,1]) gate(c,.73,sign*427);
  gate(c,.42,0);
  gate(c,1,0);
  c.fillStyle = "#140313";
  c.fillRect(-w/2,250,w,h);
  for(let i=0;i<1450;i++) {
    const y=rand()*(h/2-250), x=(rand()+rand()-1)*(124+y*.86);
    line(c,x,250+y,x+rand()*65,250+y,.5+rand()*3, i%5 ? "#be0b245e" : "#ff632c98");
  }
  for (const sign of [-1,1]) {
    const x = sign*303;
    line(c,x,250,x,84,17,"#140313");
    line(c,x-30,140,x+30,140,12,"#140313");
    line(c,x-38,78,x+38,78,15,"#140313");
    light(c,x,108,109,"#ff340b");
    c.fillStyle="#fff2ad";
    c.fillRect(x-15,90,30,38);
  }
}

// Cached scenery is drawn behind the cards. Only sparse trails pass over them.
function voidMotion(c: Brush, t: number, front: boolean, burst: number) {
  const rand = randomSource();
  c.globalCompositeOperation = "lighter";
  c.rotate(-.30);
  if (!front) {
    for (let i=0;i<52;i++) {
      const a = rand()*tau+t*(rand()+.4)*(i%3?1:-1);
      const r = 172+rand()*230;
      const y = i%2 ? r : r*.16;
      c.beginPath();
      c.ellipse(0,0,r,y,0,a,a+rand()*.92);
      c.lineWidth = .8 + rand()*2;
      c.strokeStyle = i%2 ? "#ae79ff92" : "#97ffffd9";
      c.stroke();
    }
    for (const a of [t*.68,t*.68+Math.PI]) {
      light(c,cos(a)*170,sin(a)*170,75,"#51beffde");
    }
  }
  for(let i=0;i<(front?72:310);i++) {
    const depth = (rand()+t*(.06+rand()*.15))%1;
    const a = rand()*tau+t*.05;
    const r = 178+depth*depth*1200;
    const x=cos(a)*r,y=sin(a)*r;
    const streak = .016 + .06*depth + burst*.32;
    c.globalAlpha = sin(depth*Math.PI)*(front?.36:.9);
    line(c,x,y,x*(1+streak),y*(1+streak),.6+depth*2,i%3?"#96eeff":"#d4afff");
  }
}

function shrineMotion(c: Brush, t: number, front: boolean, burst: number) {
  const rand = randomSource();
  c.globalCompositeOperation="lighter";
  if (!front) {
    for(const sign of [-1,1]) light(c,303*sign,108,95+sin(t*6+sign)*13,"#ff6137a0");
    for(let i=0;i<90;i++) {
      const y = rand()*560;
      const x = (rand()-.5)*(280+y)+sin(t*2+y)*22;
      line(c,x,252+y,x+rand()*82,252+y,rand()*3+.4,"#ff6c586a");
    }
  }
  for(let i=0;i<(front?64:260);i++) {
    const k = (rand()+t*(.045+rand()*.13))%1;
    const x=(rand()-.5)*2050+sin(k*10+i)*62;
    const y=950-1900*k;
    const size=rand()*3+1;
    c.globalAlpha=sin(k*Math.PI)*(front?.64:1);
    line(c,x,y,x+size*1.2,y-size*2,size,"#ffb660");
    if (size>3) light(c,x,y,16,"#ff1f0e99");
  }
  for(let i=0;i<6;i++) {
    const phase=(t*.35+i*.19)%1;
    if(phase>.13 && !burst) continue;
    const y=sin(i*11+Math.floor(t*.35+i*.19)*13)*480;
    const slope=(i%2?1:-1)*(.22+.16*i);
    c.globalAlpha=Math.max(burst*.8,1-phase/.13)*(front?.44:1);
    for (const [width,color] of [[23,"#ff153422"],[8,"#ff153465"],[1.8,"#ffd9cc"]] as const) {
      line(c,-1200,y-1200*slope,1200,y+1200*slope,width,color);
    }
  }
}

export const scenes = {
  infinite_void: { paint: cosmos, animate: voidMotion },
  malevolent_shrine: { paint: shrine, animate: shrineMotion },
};

export function renderDomain(back: HTMLCanvasElement, front: HTMLCanvasElement,
  name: keyof typeof scenes, started?: number) {
  const scene = scenes[name];
  const bg = back.getContext("2d"), fg = front.getContext("2d");
  const plate = document.createElement("canvas");
  const art = plate.getContext("2d");
  if (!bg || !fg || !art) return;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  let scale=1, w=0, h=0, frame=0, last=-Infinity;
  function draw(now: number) {
    if (!bg || !fg || !w || !h) return;
    const age = started === undefined || reduced.matches ? 10 : (now-started)/1000;
    const t = reduced.matches ? 0 : now/1000;
    const burst = Math.max(0,1-age/.78);
    bg.save();
    bg.translate(w/2,h/2);
    const zoom=1+burst*burst*.4;
    bg.scale(zoom,zoom);
    bg.drawImage(plate,-w/2,-h/2);
    bg.scale(scale,scale);
    scene.animate(bg,t,false,burst);
    bg.restore();
    fg.clearRect(0,0,w,h);
    fg.save();
    if (age<1.08) {
      fg.globalAlpha = Math.min(1,age*7,(1.08-age)*2.7);
      fg.drawImage(back,0,0);
    }
    fg.translate(w/2,h/2);
    fg.scale(scale,scale);
    scene.animate(fg,t,true,burst);
    fg.restore();
  }
  function resize() {
    if (!art) return;
    const ratio = Math.min(window.devicePixelRatio || 1,1.6);
    w=Math.round(back.clientWidth*ratio);
    h=Math.round(back.clientHeight*ratio);
    if (!w || !h) return;
    scale=Math.min(w,h)/1000;
    for (const canvas of [front,back,plate]) {
      canvas.width=w;
      canvas.height=h;
    }
    art.save();
    art.translate(w/2,h/2);
    art.scale(scale,scale);
    scene.paint(art,w/scale,h/scale);
    art.restore();
    draw(performance.now());
  }
  function tick(now: number) {
    if (now-last>=1000/30-1) {
      last=now;
      draw(now);
    }
    frame=requestAnimationFrame(tick);
  }
  function resume() {
    cancelAnimationFrame(frame);
    if(document.hidden) return;
    draw(performance.now());
    if(!reduced.matches) frame=requestAnimationFrame(tick);
  }
  const observer = new ResizeObserver(resize);
  observer.observe(back);
  document.addEventListener("visibilitychange",resume);
  reduced.addEventListener("change",resume);
  resume();
  return () => {
    cancelAnimationFrame(frame);
    observer.disconnect();
    document.removeEventListener("visibilitychange",resume);
    reduced.removeEventListener("change",resume);
  };
}

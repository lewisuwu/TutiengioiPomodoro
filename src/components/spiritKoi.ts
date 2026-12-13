// Local coordinates point toward the nose. Cache enamel and scale work once per palette.
type Ctx = CanvasRenderingContext2D;
const skins: HTMLCanvasElement[] = [];
const palettes = [
  ["#682014", "#fa7127", "#ffcf56", "#fff9d6"],
  ["#092957", "#087ca4", "#50e6df", "#ebffff"],
];

function skin(id: number) {
  if (skins[id]) return skins[id];
  const canvas = document.createElement("canvas");
  canvas.width = 432;
  canvas.height = 192;
  const g = canvas.getContext("2d")!;
  g.setTransform(4, 0, 0, 4, 224, 96);
  const colors = palettes[id];
  const outline = new Path2D("M-50 0 Q-30 -4 -11 -14 C13 -23 43 -12 44 0 C43 12 13 23 -11 14 Q-30 4 -50 0Z");
  const enamel = g.createLinearGradient(0,-17,0,17);
  [0,1,2,3,2,1,0].forEach((n,i) => enamel.addColorStop(i/6,colors[n]));
  g.fillStyle = enamel;
  g.fill(outline);
  g.strokeStyle = colors[3];
  g.lineWidth = 1.1;
  g.stroke(outline);
  g.clip(outline);
  g.lineWidth = 0.85;
  for (let row = -4; row <= 4; row++) {
    for (let x = -44 + Math.abs(row % 2)*3; x < 17; x+=6) {
      g.beginPath();
      g.arc(x,row*4.2,4.1,2.12,4.16);
      g.strokeStyle = colors[0]+"99";
      g.stroke();
      g.translate(1,0);
      g.strokeStyle = "#fffde0de";
      g.stroke();
      g.translate(-1,0);
    }
  }
  for (const side of [-1,1]) {
    g.save();
    g.scale(1,side);
    g.strokeStyle = colors[0];
    g.lineWidth = 1.3;
    g.stroke(new Path2D("M22 0 Q10 10 23 16 M25 0 Q14 9 26 15"));
    g.fillStyle = colors[0];
    g.fill(new Path2D("M38 7 Q30 2 23 9 Q30 15 38 7"));
    for (const [r,c] of [[3.5,"#ffe89d"],[2.5,"#071122"],[1,"#fff"]] as const) {
      g.beginPath();
      g.arc(r === 1 ? 32 : 31,8,r,0,Math.PI*2);
      g.fillStyle = c;
      g.fill();
    }
    g.restore();
  }
  g.fillStyle = colors[1];
  g.fill(new Path2D("M25 0L31 -4L37 0L31 4Z"));
  skins[id] = canvas;
  return canvas;
}

function fin(g: Ctx, colors: string[], length: number, bend: number) {
  const wash = g.createLinearGradient(0,0,-length,0);
  wash.addColorStop(0,colors[1]);
  wash.addColorStop(0.52,colors[2]+"de");
  wash.addColorStop(1,colors[3]+"45");
  g.beginPath();
  g.moveTo(0,-3);
  g.bezierCurveTo(-length*.4,-4,-length*.42,bend+16,-length,bend);
  g.bezierCurveTo(-length*.58,bend+32,-length*.27,22,0,3);
  g.fillStyle = wash;
  g.fill();
  g.strokeStyle = colors[3];
  g.lineWidth = 1;
  g.stroke();
  g.beginPath();
  for (let i=0; i<4; i++) {
    g.moveTo(0,0);
    g.bezierCurveTo(-length*.32,4*i,-length*.54,bend+12+3*i,-length*(.91-.07*i),bend+5*i);
  }
  g.lineWidth = .55;
  g.stroke();
}

export function drawSpiritKoi(g: Ctx, w: number, h: number, t: number, calm: boolean) {
  const age = t - .38;
  if (age <= 0 || age >= 5) return;
  const progress = calm ? .48 : age / 5;
  const scale = Math.min(1.58, w/470, h/400);
  for (let id=0; id<2; id++) {
    const side = id ? 1 : -1;
    const colors = palettes[id];
    const phase = calm ? 0 : age*5.4 + id;
    const wave = Math.sin(phase);
    const angle = progress * Math.PI * 1.45;
    const x = w*(.5 + side*(.19 + .145*Math.sin(angle)));
    const y = h*(.86 - .63*progress) + wave*scale*4;
    const heading = Math.atan2(-.63*h, side*.145*w*Math.PI*1.45*Math.cos(angle));
    g.save();
    g.globalAlpha = Math.min(1,age*3,(5-age)*1.6);
    g.translate(x,y);
    g.rotate(heading + .065*wave);
    g.scale(scale,scale);
    const glow = g.createRadialGradient(0,0,4,0,0,80);
    glow.addColorStop(0,colors[1]+"ac");
    glow.addColorStop(1,colors[1]+"00");
    g.fillStyle = glow;
    g.fillRect(-80,-80,160,160);
    g.save();
    g.translate(-43,0);
    g.rotate(.32*Math.sin(phase-.8));
    for (const direction of [-1,1]) {
      g.save();
      g.scale(1,direction);
      fin(g,colors,62,21+direction*wave*11);
      g.strokeStyle = colors[2];
      g.beginPath();
      g.moveTo(-32,17);
      g.bezierCurveTo(-80,50,-88,-20,-130,20+wave*14);
      g.stroke();
      g.restore();
    }
    g.restore();
    for (const direction of [-1,1]) {
      g.save();
      g.scale(1,direction);
      g.translate(13,12);
      g.rotate(-.35+.15*wave);
      fin(g,colors,32,12);
      g.restore();
    }
    g.drawImage(skin(id),-56,-24,108,48);
    g.lineWidth = 1.1;
    g.strokeStyle = colors[3];
    for (const s of [-1,1]) {
      g.beginPath();
      g.moveTo(41,s*4);
      g.bezierCurveTo(58,s*15,19,s*19,6,s*(31+wave*4));
      g.stroke();
    }
    g.restore();
  }
}

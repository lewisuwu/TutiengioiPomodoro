// Small reusable vector ornaments. Dimensions below are local drawing units.
type Brush = CanvasRenderingContext2D;
const tau = Math.PI * 2;
const gold = "#ffe7a3";
const white = "#fff9df";
const { sin, cos } = Math;
const cache = new Map<string, HTMLCanvasElement>();
const clamp = (x: number) => Math.max(0, Math.min(1, x));
function rise(x: number) {
  const p = clamp(x);
  return p * p * (3 - 2 * p);
}

// Keep at most six ornaments, including when the user previews all ten stages.
function stamp(key: string, w: number, h: number, paint: (g: Brush) => void) {
  let sheet = cache.get(key);
  if (!sheet) {
    sheet = document.createElement("canvas");
    sheet.width = 2 * w;
    sheet.height = 2 * h;
    const g = sheet.getContext("2d")!;
    g.setTransform(2, 0, 0, 2, w, h);
    paint(g);
    if (cache.size >= 6) cache.delete(cache.keys().next().value!);
  } else cache.delete(key);
  cache.set(key, sheet);
  return sheet;
}

function path(
  g: Brush,
  d: string,
  fill: string | CanvasGradient,
  edge = gold,
  weight = 1,
) {
  const p = new Path2D(d);
  g.fillStyle = fill;
  g.fill(p);
  g.lineWidth = weight;
  g.strokeStyle = edge;
  g.stroke(p);
}

function disc(
  g: Brush,
  x: number,
  y: number,
  r: number,
  fill: string | CanvasGradient,
  edge = "transparent",
  weight = 1,
) {
  g.beginPath();
  g.arc(x, y, r, 0, tau);
  g.fillStyle = fill;
  g.fill();
  if (edge !== "transparent") {
    g.strokeStyle = edge;
    g.lineWidth = weight;
    g.stroke();
  }
}

function gradient(g: Brush, span: number, ...colors: string[]) {
  const wash = g.createLinearGradient(-span, 0, span, 0);
  colors.forEach((color, i) =>
    wash.addColorStop(i / (colors.length - 1), color),
  );
  return wash;
}

function star(g: Brush, x: number, y: number, r: number, color: string) {
  g.save();
  g.translate(x, y);
  g.scale(r, r);
  g.fillStyle = color;
  g.beginPath();
  g.moveTo(0, -1.6);
  g.quadraticCurveTo(0.07, -0.12, 1, 0);
  g.quadraticCurveTo(0.07, 0.12, 0, 1.6);
  g.quadraticCurveTo(-0.07, 0.12, -1, 0);
  g.quadraticCurveTo(-0.07, -0.12, 0, -1.6);
  g.fill();
  g.restore();
}

function bamboo(g: Brush, w: number, h: number, t: number) {
  const grove = stamp("grove", 208, 400, (c) => {
    c.translate(-85, 200);
    for (let i = 0; i < 6; i++) {
      c.rotate(0.024);
      path(
        c,
        "M-6 0 L-5 -63 Q0 -68 5 -63 L6 0Z",
        gradient(c, 6, "#042731", "#257964", "#062a34"),
        "#77e1bb",
      );
      c.translate(0, -64);
      path(c, "M-7 0Q0 -4 7 0", "transparent", gold, 2);
      if (i === 5) break;
      c.save();
      c.rotate(i % 2 ? -0.18 : 0.18);
      path(c, "M0 0 Q48 -56 132 -39", "transparent", "#bff9d5", 1.6);
      for (let k = 0; k < 7; k++) {
        c.save();
        const u = (k + 1) / 8;
        c.translate(96 * u + 36 * u * u, -112 * u + 73 * u * u);
        c.rotate(k % 2 ? 0.35 + u * 0.6 : -1.1 + u * 0.6);
        path(
          c,
          "M0 0Q37 -16 72 4Q38 2 0 0",
          k % 2 ? "#0c664e" : "#06473f",
          "#70e7bb",
          0.85,
        );
        c.restore();
      }
      c.restore();
    }
  });
  for (const s of [-1, 1]) {
    g.save();
    g.translate(s * w * 0.48, h * 0.5);
    const size = Math.min(h / 560, w / 890);
    g.scale(-s * size, size);
    g.rotate(0.04 * sin(t * 1.7 + s));
    g.drawImage(grove, -19, -400, 208, 400);
    g.restore();
    // Qi streams follow the valley in depth.
    for (let j = 0; j < 3; j++) {
      const a = t * 1.4 + j * 1.2 + s;
      g.beginPath();
      g.moveTo(s * w * 0.5, h * 0.29);
      g.bezierCurveTo(
        s * w * 0.22,
        h * (0.32 + 0.11 * sin(a)),
        s * w * 0.4,
        -h * 0.19,
        s * w * 0.02,
        h * 0.04 * cos(a),
      );
      g.lineWidth = j === 0 ? 2.5 : 1;
      g.strokeStyle = j === 0 ? "#91ffe0bc" : "#fff7bd88";
      g.stroke();
    }
  }
}

// One etched petal, articulated about its base. The fire crown uses a longer flame tip.
function petal(fire: boolean) {
  return stamp(fire ? "fire" : "jade", 100, 190, (c) => {
    c.translate(0, 91);
    const enamel = gradient(
      c,
      44,
      ...(fire
        ? ["#83142e", "#ff4c18", "#ffca54", "#891e25"]
        : ["#10416c", "#47d2d3", "#fffadc", "#2384ac"]),
    );
    path(
      c,
      fire
        ? "M0 0C-89 -71 16 -100 -16 -180C52 -105 -7 -96 38 -106Q58 -46 0 0"
        : "M0 0C-81 -61 -23 -127 0 -180C23 -127 81 -61 0 0",
      enamel,
      white,
      1.8,
    );
    for (let i = -3; i <= 3; i++) {
      c.beginPath();
      c.moveTo(0, -4);
      c.quadraticCurveTo(22 * i, -86, fire ? -8 : 0, -153 + Math.abs(i) * 13);
      c.strokeStyle = "#fff9bfaa";
      c.stroke();
    }
    path(
      c,
      "M0 -26Q-20 -52 0 -81Q20 -52 0 -26",
      fire ? "#c03626" : "#0e7e99",
      gold,
      2,
    );
    star(c, 0, -52, 8, white);
  });
}

function lotus(g: Brush, t: number) {
  g.translate(0, 177);
  for (let i = 0; i < 3; i++) {
    const u = (i / 3 + t * 0.44) % 1;
    g.globalAlpha = 1 - u;
    g.beginPath();
    g.ellipse(0, 14, 100 + u * 260, 19 + u * 44, 0, 0, tau);
    g.strokeStyle = "#b0fffa";
    g.lineWidth = 2;
    g.stroke();
  }
  const sprite = petal(false);
  for (let layer = 0; layer < 2; layer++) {
    const p = rise((t - layer * 0.26) / 1.28);
    g.globalAlpha = p * 0.94;
    for (let i = -4; i <= 4; i++) {
      g.save();
      g.translate(i * 10, layer * 15);
      g.rotate(i * (0.08 + 0.32 * p) + 0.035 * sin(t * 2 + i));
      const size = (layer ? 0.6 : 1) * (0.46 + 0.54 * p);
      g.scale(size, size);
      g.drawImage(sprite, -50, -186, 100, 190);
      g.restore();
    }
  }
}

function corona(g: Brush, t: number) {
  const sprite = petal(true);
  const p = rise(t / 1.3);
  g.rotate(t * 0.26);
  for (let i = 0; i < 18; i++) {
    g.rotate(tau / 18);
    g.save();
    g.translate(0, -p * 115);
    g.rotate(0.32 + 0.1 * sin(t * 3 + i));
    const size =
      (i % 2 ? 1 : 0.73) * (0.26 + 0.74 * p) * (1 + 0.06 * sin(i * 2 + t * 4));
    g.scale(size, size);
    g.drawImage(sprite, -50, -186, 100, 190);
    g.restore();
  }
  disc(g, 0, 0, 134 * p, "#79152e", gold, 3);
  g.globalAlpha *= p;
  const sun = g.createRadialGradient(-20, -25, 0, 0, 0, 128);
  sun.addColorStop(0, "#fff6b0");
  sun.addColorStop(0.46, "#ffb334");
  sun.addColorStop(0.83, "#bf341c");
  sun.addColorStop(1, "#ffda6c");
  disc(g, 0, 0, 127 * p, sun, white);
  for (let j = 0; j < 9; j++) {
    g.rotate(tau / 9);
    path(g, "M0 -122 Q-19 -105 0 -83 Q19 -105 0 -122", "transparent", gold);
  }
}

function frost(g: Brush, t: number) {
  const shard = stamp("ice", 68, 222, (c) => {
    path(
      c,
      "M0 -108L32 -20L0 108L-32 -20Z",
      gradient(c, 32, "#c6ebff", "#17346c", "#55ddff"),
      "#d0fcff",
      2,
    );
    path(c, "M0 -108V108L-16 -12Z", "#a7fbff9c", white);
    path(c, "M-32 -20L0 0L32 -20L0 52Z", "#459af488", "#aafaff");
    star(c, 0, 0, 9, white);
  });
  for (let s = -1; s <= 1; s += 2) {
    for (let i = 0; i < 7; i++) {
      const p = rise((t - 1.28 - 0.06 * i) / 0.65);
      if (!p) continue;
      g.save();
      g.translate(0, 138);
      g.rotate(s * (0.28 + i * 0.2) * p);
      g.translate(0, -p * (195 - i * 5));
      g.scale(0.93, p * (1.56 - 0.11 * i));
      g.drawImage(shard, -34, -111, 68, 222);
      g.restore();
    }
  }
}

function taiji(g: Brush, t: number) {
  const seal = stamp("seal", 620, 620, (c) => {
    for (const radius of [233, 240, 278, 283])
      disc(c, 0, 0, radius, "transparent", gold, 1.6);
    for (let i = 0; i < 64; i++) {
      c.rotate(tau / 64);
      if (i % 8 === 0) {
        path(c, "M0 -302L15 -271L0 -245L-15 -271Z", "#402957", gold, 2);
        star(c, 0, -271, 9, white);
      } else {
        path(c, "M-8 -273H7V-247H-5V-263H2V-254", "transparent", gold, 2);
      }
    }
  });
  const r = 310 * rise(t / 1.1);
  g.rotate(-t * 0.18);
  g.drawImage(seal, -r, -r, 2 * r, 2 * r);
}

function prism(g: Brush, t: number) {
  const tones = ["#ffd465", "#46f9ac", "#51caff", "#ff6848", "#d98aff"];
  const p = rise((t - 0.38) / 1.15);
  if (!p) return;
  g.rotate(-Math.PI * 0.5 + Math.max(0, t - 0.62) * 0.52);
  for (let i = 0; i < 5; i++) {
    const color = tones[i];
    const next = tones[(i + 1) % 5];
    const glaze = g.createLinearGradient(70, 0, 255, 135);
    glaze.addColorStop(0, "#0f112266");
    glaze.addColorStop(0.78, color + "88");
    glaze.addColorStop(1, next + "cf");
    g.save();
    g.scale(p, p);
    path(g, "M0 0L275 0L85 262Z", glaze, color, 2);
    path(g, "M275 0L248 180L85 262L166 120Z", color + "55", white, 1.2);
    path(g, "M275 0L-222 162L85 262Z", "transparent", color, 1.6);
    const orbit = 1 + 0.09 * sin(t * 2 + i);
    g.scale(orbit, orbit);
    path(g, "M255 137L285 183L246 215L220 178Z", color, white, 2);
    path(g, "M255 137L246 215L220 178Z", "#00053755", white);
    path(g, "M255 137L258 184L246 215L237 177Z", "#ffffff80", white);
    star(g, 255, 137, 8, white);
    g.restore();
    g.rotate(tau / 5);
  }
}

function eclipse(g: Brush, t: number) {
  const p = rise(t / 1.55);
  const offset = 165 * (1 - p);
  const disk = stamp("sun", 456, 456, (c) => {
    for (let i = 0; i < 64; i++) {
      c.rotate(tau / 64);
      path(
        c,
        i % 4 ? "M-4 -134L0 -178L4 -134Z" : "M-9 -134L0 -218L9 -134Z",
        "#ffca5d",
        white,
      );
    }
    disc(c, 0, 0, 142, "#ffab38", white, 4);
    disc(c, 0, 0, 129, "#ff7e3c", gold, 2);
  });
  g.save();
  g.translate(-offset, 0);
  g.rotate(t * 0.18);
  g.drawImage(disk, -228, -228, 456, 456);
  g.restore();
  const moonX = offset + 16 * cos(t * 0.87);
  disc(
    g,
    moonX,
    0,
    132,
    gradient(g, 140, "#246da8", "#10123a", "#071529"),
    "#96eaff",
    3,
  );
  disc(g, moonX, 0, 122, "transparent", "#9deeff99", 1.5);
  star(g, moonX + 132 * cos(t * 1.3), 132 * sin(t * 1.3), 16, white);
  const sky = stamp("lunar", 244, 244, (c) => {
    // Thin lunar crescents and sidereal arcs around the eclipse.
    for (let i = 0; i < 62; i++) {
      const r = 111 * Math.sqrt((i + 0.5) / 62);
      disc(c, cos(i * 2.4) * r, sin(i * 2.4) * r, i % 5 ? 1 : 2, "#d8f1ffbe");
    }
    for (let i = 0; i < 12; i++) {
      c.rotate(tau / 12);
      path(c, "M-18 -112 Q0 -79 18 -112 Q0 -87 -18 -112", "#c4ebff", gold);
      star(c, 0, -82, 4, white);
    }
    for (const r of [56, 62, 118]) disc(c, 0, 0, r, "transparent", "#96eaffb9");
    path(
      c,
      "M0 -51L10 -11L51 0L10 11L0 51L-10 11L-51 0L-10 -11Z",
      "#3277c7",
      gold,
      2,
    );
    disc(c, 0, 0, 13, "#fffcea", gold);
  });
  g.save();
  g.translate(moonX, 0);
  g.rotate(-t * 0.24);
  g.drawImage(sky, -122, -122, 244, 244);
  g.restore();
}

const dipper = [
  [-286, 34],
  [-216, -33],
  [-147, -20],
  [-72, 33],
  [35, 21],
  [24, 128],
  [-60, 125],
  [-72, 33],
];
function constellation(g: Brush, t: number) {
  const n = rise(t / 2) * 7;
  g.rotate(-0.22 + 0.08 * sin(t));
  g.translate(40, -32);
  for (let i = 0; i <= n; i++) {
    const [x, y] = dipper[i];
    if (i < 7) {
      const [a, b] = dipper[i + 1];
      const p = clamp(n - i);
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + (a - x) * p, y + (b - y) * p);
      g.lineWidth = 2;
      g.strokeStyle = gold;
      g.stroke();
    }
    const size = 11 + 4 * cos(t * 3 + i);
    disc(g, x, y, size + 5, "#12183ed9", gold);
    star(g, x, y, size, white);
  }
}

function skyRift(g: Brush, t: number) {
  const p = rise((t - 1.62) / 0.86);
  if (!p) return;
  g.rotate(0.44);
  g.scale(p, 1);
  const glow = gradient(
    g,
    125,
    "#6017bf00",
    "#ffbb60ab",
    "#fffede",
    "#ffcf62ab",
    "#6017bf00",
  );
  path(
    g,
    "M0 -620L-45 -233L-14 -260L-112 -44L-70 -58L-124 160L-64 98L0 620L42 184L97 210L70 5L110 46L24 -289L44 -243Z",
    glow,
    "#fff1ab",
    2.8,
  );
  for (let i = 0; i < 6; i++) {
    g.rotate(tau / 6);
    const r = 172 + 48 * sin(t * 2 + i);
    g.fillStyle = gold;
    g.fillRect(-1, 104, 2, r);
    star(g, 0, r + 104, 9, white);
  }
}

// All art uses a common 720-unit stage, with extra breathing room on portrait screens.
export function drawRealmArt(
  g: Brush,
  realm: number,
  w: number,
  h: number,
  t: number,
) {
  g.save();
  const unit = Math.min(w, h) / 720;
  g.translate(w / 2, h * (w < h ? 0.51 : 0.52));
  g.scale(unit, unit);
  g.globalAlpha = rise(t / 0.52);
  switch (realm) {
    case 1:
      bamboo(g, w / unit, h / unit, t);
      break;
    case 2:
      lotus(g, t);
      break;
    case 3:
      corona(g, t);
      break;
    case 4:
      frost(g, t);
      break;
    case 5:
      taiji(g, t);
      break;
    case 6:
      prism(g, t);
      break;
    case 7:
      eclipse(g, t);
      break;
    case 8:
      constellation(g, t);
      break;
    case 9:
      skyRift(g, t);
      break;
    case 10:
      heavenGate(g, t, w / unit, h / unit);
      break;
  }
  g.restore();
}

// Doors pivot about the outer columns. The engraved metalwork is rasterized once.
function heavenGate(g: Brush, t: number, w: number, h: number) {
  const gate = stamp("gate", 572, 478, (c) => {
    for (const side of [-1, 1]) {
      c.save();
      c.scale(side, 1);
      c.translate(166, 0);
      const bronze = gradient(
        c,
        24,
        "#643231",
        "#c58847",
        "#ffedab",
        "#c47a3b",
        "#4f2330",
      );
      c.fillStyle = bronze;
      c.fillRect(-21, -118, 42, 320);
      for (let j = 0; j < 9; j++) {
        path(c, "M-20 0Q8 -8 21 -32V-21Q7 0 -20 8Z", "#703524ab", gold);
        c.translate(0, 18);
      }
      for (const y of [-256, -231, -27, -5, 19, 39]) {
        c.save();
        c.translate(0, y);
        path(c, "M-32 -8H32L28 8H-28Z", bronze, gold, 1.5);
        c.restore();
      }
      c.restore();
    }
    for (let tier = 0; tier < 2; tier++) {
      c.save();
      c.translate(0, -102 - tier * 52);
      const k = tier ? 0.74 : 1;
      c.scale(k, k);
      path(c, "M-208 -2H208L186 29H-186Z", "#542e31", gold, 3);
      for (let i = -9; i <= 9; i++)
        path(c, `M${i * 20} 3l7 9 -7 8 -7 -8Z`, "#37aba1", gold);
      path(
        c,
        "M-277 -58Q-202 1 -39 -72H39Q202 1 277 -58Q237 34 0 0Q-238 34 -277 -58Z",
        gradient(c, 277, "#023036", "#1b7373", "#0a303a", "#207270", "#073037"),
        gold,
        3,
      );
      for (let i = -15; i <= 15; i++) {
        const x = i * 16;
        const y = -62 + 48 * sin(Math.abs(i) * 0.155);
        c.beginPath();
        c.moveTo(x * 0.79, y);
        c.quadraticCurveTo(
          x * 0.93,
          y + 20,
          x,
          -1 + 10 * sin(Math.abs(i) * 0.26),
        );
        c.strokeStyle = "#ffe4a996";
        c.lineWidth = 1.6;
        c.stroke();
      }
      path(c, "M-274 -56Q-219 18 0 -8Q219 18 274 -56", "transparent", white, 3);
      c.restore();
    }
    disc(c, 0, -106, 34, "#2b1a34", gold, 4);
    disc(c, 0, -106, 28, "#265050", gold, 1.5);
    star(c, 0, -106, 17, white);
  });
  const door = stamp("door", 148, 290, (c) => {
    path(
      c,
      "M-73 -144H73V144H-73Z",
      gradient(c, 74, "#421932", "#832e31", "#4d1931"),
      gold,
      2,
    );
    c.strokeStyle = gold;
    c.strokeRect(-65, -134, 130, 268);
    for (let y = -114; y <= 114; y += 38) {
      for (let x = -48; x <= 48; x += 24) disc(c, x, y, 3.5, "#de943a", white);
    }
    for (const y of [-86, 86]) {
      c.save();
      c.translate(0, y);
      path(c, "M0 -40L40 0L0 40L-40 0Z", "#40273d", gold, 2);
      path(c, "M0 -30L30 0L0 30L-30 0Z", "#22535b", gold);
      star(c, 0, 0, 13, white);
      c.restore();
    }
    disc(c, 53, 0, 15, "#af6433", gold, 3);
  });
  const open = rise((t - 0.52) / 1.55);
  const approach = 0.77 + 0.23 * rise(t / 2.65);
  g.scale(approach, approach);
  const pool = g.createLinearGradient(0, -90, 0, 200);
  pool.addColorStop(0, "#fffbe9");
  pool.addColorStop(0.53, "#ffce7e");
  pool.addColorStop(1, "#fb97a7");
  g.fillStyle = pool;
  g.fillRect(-148, -90, 296, 290);
  if (open > 0) {
    const clouds = stamp("clouds", 290, 284, (c) => {
      for (let i = 0; i < 3; i++) {
        c.save();
        c.translate(0, 68 + i * 33);
        for (const s of [-1, 1]) {
          c.save();
          c.scale(s, 1);
          path(
            c,
            "M148 -60 Q108 -72 92 -38Q40 -55 41 -22Q-4 -14 0 9L148 12Z",
            i === 1 ? "#ffd18a" : "#fff1c4",
            white,
            2,
          );
          path(
            c,
            "M148 -50 C82 -56 119 12 136 -21 C144 -39 105 -30 129 -20 M112 -20C34 -40 85 19 93 -8Q84 -21 80 -6",
            "transparent",
            "#db945e",
            1.5,
          );
          c.restore();
        }
        c.restore();
      }
    });
    g.drawImage(clouds, -145, 46 + 10 * sin(t * 1.5) - 142, 290, 284);
    star(g, 0, 16, 12 + sin(t * 4) * 4, white);
  }
  for (let s = -1; s <= 1; s += 2) {
    g.save();
    g.scale(s, 1);
    g.translate(148, 55);
    g.transform(cos(open * 1.48), -0.19 * open, 0, 1, 0, 0);
    g.drawImage(door, -148, -145, 148, 290);
    g.restore();
  }
  g.drawImage(gate, -286, -239, 572, 478);
  const stair = gradient(
    g,
    280,
    "#71435c",
    "#ffd887",
    "#fff4cd",
    "#ffcb7d",
    "#633b60",
  );
  for (let j = 0; j < 12; j++) {
    const p = rise((t - 0.24 - 0.105 * j) / 0.46);
    const span = (193 + 11 * j) * p;
    const y = 201 + (9 * j + j * j * 0.8) * Math.max(1, h / 890);
    g.fillStyle = stair;
    g.fillRect(-span, y, span * 2, 6 * p);
    g.fillStyle = white;
    g.fillRect(-span, y, span * 2, 1.8 * p);
  }
  for (const s of [-1, 1]) {
    for (let i = 0; i < 5; i++) {
      const phase = (i * 0.213 + t * 0.112 + (s + 1) * 0.08) % 1;
      const x = s * (w * (0.31 + 0.13 * sin(i * 43)) + 12 * cos(t + i));
      const y = h * (0.5 - phase * 0.94);
      g.save();
      g.translate(x, y);
      g.globalAlpha = 0.94 * sin(Math.PI * phase) * rise(t / 0.88);
      const size = 0.63 + 0.3 * cos(i * 2);
      g.scale(size, size);
      g.rotate(0.11 * sin(t * 2 + s * i));
      path(
        g,
        "M-11 -19Q-27 -1 -11 18H11Q27 -1 11 -19Z",
        gradient(g, 18, "#9b1423", "#ff9d3d", "#fff6a8", "#ec6b31", "#981526"),
        gold,
        1.6,
      );
      g.fillStyle = gold;
      g.fillRect(-10, 18, 20, 4);
      g.fillRect(-10, -22, 20, 4);
      g.fillRect(-1, 22, 2, 21);
      g.restore();
    }
  }
}

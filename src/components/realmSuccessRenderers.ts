import { drawRealmArt } from "./realmArt";
import { getRealmBreakthroughTheme } from "@/lib/realmBreakthroughThemes";
import {
  drawFlappingMythicBird,
  drawMythicRealmDragon,
  drawRealmBackdropCinema,
} from "./mythicCreaturesRenderer";
import {
  createSkySwordArmada,
  drawOrnateSword,
  drawWanJianSkyPortalAndRain,
  type OrnateSwordStyle,
  type SkySwordRainItem,
} from "./ornateSwordForge";

export interface VfxVec2 {
  x: number;
  y: number;
}

export interface VfxCrackVein {
  points: VfxVec2[];
  branches: VfxVec2[][];
  width: number;
}

export interface VfxGlassShard {
  x: number;
  y: number;
  vx: number;
  vy: number;
  gravity: number;
  rot: number;
  vrot: number;
  tiltX: number;
  tiltY: number;
  vtiltX: number;
  vtiltY: number;
  pts: VfxVec2[];
  life: number;
  maxLife: number;
  tint: string;
  edgeColor: string;
  specular: number;
}

export interface VfxShatterSystem {
  veins: VfxCrackVein[];
  rings: VfxVec2[][];
  shards: VfxGlassShard[];
}

export interface RealmStar {
  arm: number;
  dist: number;
  angle: number;
  speed: number;
  size: number;
  phase: number;
  colorIdx: number;
}

export interface RealmLeafPetal {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  rot: number;
  vrot: number;
  swayPhase: number;
  swayFreq: number;
  tilt: number;
  vtilt: number;
  colorA: string;
  colorB: string;
}

export interface RealmMeteor {
  phase: number;
  period: number;
  startX: number;
  startY: number;
  angle: number;
  len: number;
  speed: number;
}

export interface RealmSceneState {
  majorIndex: number;
  subStage: number; // 0 = Sơ Kỳ, 1 = Trung Kỳ, 2 = Hậu Kỳ, 3 = Đại Viên Mãn / Đại Cảnh Giới
  grandeur: number; // escalates with majorIndex & subStage
  subSeed: number;
  stars: RealmStar[];
  petals: RealmLeafPetal[];
  meteors: RealmMeteor[];
  skySwords: SkySwordRainItem[];
  burstFired: boolean;
  secondBurstFired: boolean;
}

export interface RealmRenderCallbacks {
  drawFourPointStar: (
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    r: number,
    rot: number,
    color: string,
    alpha: number
  ) => void;
  spawnMote: (
    x: number,
    y: number,
    vx: number,
    vy: number,
    color: string,
    size: number,
    maxLife: number,
    isStar: boolean
  ) => void;
  spawnBolt: (
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    color: string,
    width: number
  ) => void;
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function easeOutCubic(x: number): number {
  const c = clamp01(x);
  return 1 - Math.pow(1 - c, 3);
}

function easeOutQuint(x: number): number {
  const c = clamp01(x);
  return 1 - Math.pow(1 - c, 5);
}

function easeInOutCubic(x: number): number {
  const c = clamp01(x);
  return c < 0.5 ? 4 * c * c * c : 1 - Math.pow(-2 * c + 2, 3) / 2;
}

export function computeRealmSubStage(majorIndex: number, realmLevel: number): number {
  if (majorIndex <= 1) {
    if (realmLevel >= 12) return 3;
    if (realmLevel >= 8) return 2;
    if (realmLevel >= 4) return 1;
    return 0;
  }
  if (majorIndex >= 10) return 3;
  // Realms 2..9 each have 4 sub-stages (Sơ Kỳ, Trung Kỳ, Hậu Kỳ, Đại Viên Mãn)
  const local = Math.max(0, (realmLevel - 14) % 4);
  return Math.min(3, local);
}

export function createRealmSceneState(
  majorIndex: number,
  targetRealmLevel: number,
  width: number,
  height: number
): RealmSceneState {
  const clampedMajor = Math.max(1, Math.min(10, Math.round(majorIndex || 1)));
  const subStage = computeRealmSubStage(clampedMajor, targetRealmLevel || 1);
  const grandeur = 0.78 + clampedMajor * 0.055 + subStage * 0.065;
  const subSeed = ((targetRealmLevel || 1) * 1.6180339) % 1;

  const stars: RealmStar[] = [];
  for (let i = 0; i < (clampedMajor === 8 ? 48 : 0); i++) {
    stars.push({
      arm: i % 4,
      dist: 0.08 + Math.pow(Math.random(), 0.78) * 0.92,
      angle: Math.random() * Math.PI * 2,
      speed: 0.14 + Math.random() * 0.28,
      size: 1.1 + Math.random() * 2.8,
      phase: Math.random() * Math.PI * 2,
      colorIdx: i % 4,
    });
  }

  const petals: RealmLeafPetal[] = [];
  const petalPalettes: Record<number, [string, string, string, string]> = {
    1: ["#a7f3d0", "#34d399", "#cffafe", "#10b981"],
    2: ["#ecfeff", "#67e8f9", "#fef08a", "#5eead4"],
    3: ["#fef08a", "#f97316", "#fed7aa", "#ef4444"],
    4: ["#e0f2fe", "#38bdf8", "#ede9fe", "#a78bfa"],
    5: ["#f3e8ff", "#c084fc", "#fef08a", "#e9d5ff"],
    6: ["#a7f3d0", "#38bdf8", "#f472b6", "#fde047"],
    7: ["#fed7aa", "#fb923c", "#bae6fd", "#38bdf8"],
    8: ["#e0e7ff", "#818cf8", "#fef9c3", "#f0abfc"],
    9: ["#e9d5ff", "#c084fc", "#bae6fd", "#fef08a"],
    10: ["#ffe4ec", "#f7c978", "#ffc4d6", "#f472b6"],
  };
  const pal = petalPalettes[clampedMajor] || petalPalettes[10];
  const count = width < 650 ? 12 : 22;
  for (let i = 0; i < count; i++) {
    const upward = clampedMajor === 3 || clampedMajor === 2 || clampedMajor === 6;
    petals.push({
      x: Math.random() * width,
      y: upward ? height + Math.random() * height * 0.6 : -Math.random() * height * 0.85,
      vx: (Math.random() - 0.35) * 42,
      vy: upward ? -(44 + Math.random() * 72) : 36 + Math.random() * 58,
      size: 7.5 + Math.random() * 8.5,
      rot: Math.random() * Math.PI * 2,
      vrot: (Math.random() - 0.5) * 2.6,
      swayPhase: Math.random() * Math.PI * 2,
      swayFreq: 1.5 + Math.random() * 1.9,
      tilt: Math.random() * Math.PI * 2,
      vtilt: 2.1 + Math.random() * 2.5,
      colorA: i % 2 === 0 ? pal[0] : pal[2],
      colorB: i % 2 === 0 ? pal[1] : pal[3],
    });
  }

  const meteors: RealmMeteor[] = [];
  for (let i = 0; i < (clampedMajor === 8 ? 8 : 0); i++) {
    meteors.push({
      phase: i * 0.48,
      period: 2.0 + (i % 4) * 0.55,
      startX: (0.12 + ((i * 0.17) % 0.88)) * width,
      startY: -40 - (i % 3) * 60,
      angle: Math.PI * (0.64 + (i % 3) * 0.045),
      len: 120 + (i % 4) * 48,
      speed: 760 + (i % 3) * 190,
    });
  }

  // Pre-seed Sky Sword Armadas for Sword-focused realms (4, 8, 9)
  let skySwords: SkySwordRainItem[] = [];
  if (clampedMajor === 4) {
    skySwords = createSkySwordArmada(width < 650 ? 10 : 18, ["azure_immortal", "imperial_gold", "azure_immortal", "violet_thunder"]);

  }

  return {
    majorIndex: clampedMajor,
    subStage,
    grandeur,
    subSeed,
    stars,
    petals,
    meteors,
    skySwords,
    burstFired: false,
    secondBurstFired: false,
  };
}

function drawDualShockwaves(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  maxR: number,
  dtImpact: number,
  colorA: string,
  colorB: string
) {
  if (dtImpact < 0 || dtImpact > 1.55) return;
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  for (let i = 0; i < 2; i++) {
    const p = clamp01((dtImpact - i * 0.12) / 1.18);
    if (p <= 0 || p >= 1) continue;
    const r = maxR * easeOutCubic(p);
    const a = (1 - p) * (i === 0 ? 0.84 : 0.64);
    ctx.strokeStyle = i === 0 ? colorA : colorB;
    ctx.globalAlpha = a;
    ctx.lineWidth = (1 - p) * (i === 0 ? 11 : 6);
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

function drawDaoSealRing(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  rot: number,
  colorA: string,
  colorB: string,
  alpha: number,
  segments = 12
) {
  if (alpha <= 0.02 || radius < 4) return;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rot);
  ctx.globalCompositeOperation = "lighter";
  ctx.globalAlpha = alpha;

  ctx.strokeStyle = colorA;
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = colorB;
  ctx.lineWidth = 1.15;
  ctx.setLineDash([6, 8]);
  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.88, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  for (let i = 0; i < segments; i++) {
    ctx.rotate((Math.PI * 2) / segments);
    ctx.strokeStyle = i % 2 === 0 ? colorA : colorB;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(0, -radius * 0.88);
    ctx.lineTo(0, -radius * 1.05);
    ctx.stroke();
    ctx.fillStyle = colorA;
    ctx.beginPath();
    ctx.moveTo(0, -radius * 0.99);
    ctx.lineTo(3.4, -radius * 0.94);
    ctx.lineTo(0, -radius * 0.89);
    ctx.lineTo(-3.4, -radius * 0.94);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

/** Draw luminous floating Golden Dao Talismans (Phù Lục) rising into the sky */
function drawRisingDaoTalismans(
  ctx: CanvasRenderingContext2D,
  midX: number,
  width: number,
  height: number,
  t: number,
  fade: number
) {
  if (fade <= 0.02) return;
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  const count = 14;
  for (let i = 0; i < count; i++) {
    const cyc = (t * 0.28 + i * 0.0714) % 1;
    const x = midX + Math.sin(i * 2.1 + t * 0.9) * Math.min(width * 0.36, 360);
    const y = height * 0.86 - cyc * height * 0.78;
    const a = Math.sin(cyc * Math.PI) * 0.78 * fade;
    const tilt = Math.sin(t * 2.2 + i * 1.4) * 0.22;
    const w = 18;
    const h = 44;

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(tilt);
    ctx.globalAlpha = a;

    // Glowing golden parchment strip
    const tg = ctx.createLinearGradient(0, -h * 0.5, 0, h * 0.5);
    tg.addColorStop(0, "rgba(254, 240, 138, 0.75)");
    tg.addColorStop(0.5, "rgba(251, 191, 36, 0.42)");
    tg.addColorStop(1, "rgba(103, 232, 249, 0.55)");
    ctx.fillStyle = tg;
    ctx.strokeStyle = "rgba(255, 250, 210, 0.92)";
    ctx.lineWidth = 1.2;
    ctx.fillRect(-w * 0.5, -h * 0.5, w, h);
    ctx.strokeRect(-w * 0.5, -h * 0.5, w, h);

    // Carved calligraphic crimson-gold zigzag talisman glyph
    ctx.strokeStyle = "rgba(255, 255, 255, 0.9)";
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(0, -h * 0.36);
    ctx.lineTo(-4, -h * 0.14);
    ctx.lineTo(4, 0);
    ctx.lineTo(-4, h * 0.16);
    ctx.lineTo(0, h * 0.34);
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}

/** Draw 8 crisp geometric Bagua Trigrams (Bát Quái) around a Dao circle */
function drawBaguaTrigramRing(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  rot: number,
  color: string,
  alpha: number
) {
  if (alpha <= 0.02 || radius < 16) return;
  // 8 trigrams: 3 bars each (1 = solid yang, 0 = broken yin)
  const trigrams = [
    [1, 1, 1],
    [0, 1, 1],
    [1, 0, 1],
    [0, 0, 1],
    [1, 1, 0],
    [0, 1, 0],
    [1, 0, 0],
    [0, 0, 0],
  ];
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rot);
  ctx.globalCompositeOperation = "lighter";
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = color;
  ctx.lineWidth = 2.6;
  ctx.lineCap = "round";

  const barW = Math.max(16, radius * 0.14);
  for (let i = 0; i < 8; i++) {
    ctx.save();
    ctx.rotate((i / 8) * Math.PI * 2);
    const bars = trigrams[i];
    for (let b = 0; b < 3; b++) {
      const by = -radius - b * 6.5;
      ctx.beginPath();
      if (bars[b] === 1) {
        ctx.moveTo(-barW * 0.5, by);
        ctx.lineTo(barW * 0.5, by);
      } else {
        ctx.moveTo(-barW * 0.5, by);
        ctx.lineTo(-barW * 0.12, by);
        ctx.moveTo(barW * 0.12, by);
        ctx.lineTo(barW * 0.5, by);
      }
      ctx.stroke();
    }
    ctx.restore();
  }
  ctx.restore();
}

function updateAndDrawPetals(
  ctx: CanvasRenderingContext2D,
  petals: RealmLeafPetal[],
  width: number,
  height: number,
  dt: number,
  t: number,
  fade: number,
  shape: "leaf" | "petal" | "feather" | "ember"
) {
  if (fade <= 0.02) return;
  ctx.save();
  for (const p of petals) {
    p.x += (p.vx + Math.sin(t * p.swayFreq + p.swayPhase) * 32) * dt;
    p.y += p.vy * dt;
    p.rot += p.vrot * dt;
    p.tilt += p.vtilt * dt;

    if (p.vy > 0 && p.y > height + 36) {
      p.y = -28;
      p.x = Math.random() * width;
    } else if (p.vy < 0 && p.y < -36) {
      p.y = height + 28;
      p.x = Math.random() * width;
    }
    if (p.x > width + 42) p.x = -28;
    if (p.x < -42) p.x = width + 28;

    const scaleY = 0.32 + 0.68 * Math.abs(Math.cos(p.tilt));
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rot);
    ctx.scale(1, scaleY);
    ctx.globalAlpha = 0.9 * fade;
    if (shape === "ember" || shape === "feather") {
      ctx.globalCompositeOperation = "lighter";
    }

    const grad = ctx.createLinearGradient(-p.size, -p.size, p.size, p.size);
    grad.addColorStop(0, p.colorA);
    grad.addColorStop(1, p.colorB);
    ctx.fillStyle = grad;

    ctx.beginPath();
    if (shape === "leaf") {
      ctx.moveTo(0, -p.size * 1.45);
      ctx.quadraticCurveTo(p.size * 0.72, -p.size * 0.2, 0, p.size * 1.2);
      ctx.quadraticCurveTo(-p.size * 0.72, -p.size * 0.2, 0, -p.size * 1.45);
    } else if (shape === "feather") {
      ctx.moveTo(0, -p.size * 1.9);
      ctx.bezierCurveTo(p.size * 0.75, -p.size * 0.8, p.size * 0.55, p.size * 0.85, 0, p.size * 1.45);
      ctx.bezierCurveTo(-p.size * 0.55, p.size * 0.85, -p.size * 0.75, -p.size * 0.8, 0, -p.size * 1.9);
    } else if (shape === "ember") {
      ctx.moveTo(0, -p.size * 0.95);
      ctx.lineTo(p.size * 0.45, 0);
      ctx.lineTo(0, p.size * 0.95);
      ctx.lineTo(-p.size * 0.45, 0);
    } else {
      ctx.moveTo(0, -p.size);
      ctx.bezierCurveTo(p.size * 0.92, -p.size * 0.55, p.size * 0.78, p.size * 0.65, 0, p.size * 0.98);
      ctx.bezierCurveTo(-p.size * 0.78, p.size * 0.65, -p.size * 0.92, -p.size * 0.55, 0, -p.size);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();
}

function updateAndDrawShards(
  ctx: CanvasRenderingContext2D,
  shatter: VfxShatterSystem | null,
  dt: number,
  dtImpact: number,
  crackColor: string,
  crackAlphaMult = 0.78
) {
  if (!shatter || dtImpact < 0 || dtImpact >= 1.25) return;

  const crackAlpha = Math.max(0, 1 - dtImpact / 1.25) * crackAlphaMult;
  if (crackAlpha > 0.01) {
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.lineCap = "round";
    const reveal = easeOutCubic(dtImpact / 0.16);
    for (const vein of shatter.veins) {
      ctx.strokeStyle = crackColor;
      ctx.globalAlpha = crackAlpha;
      ctx.lineWidth = vein.width * 1.55;
      ctx.beginPath();
      const maxPts = Math.max(2, Math.floor(vein.points.length * reveal));
      ctx.moveTo(vein.points[0].x, vein.points[0].y);
      for (let i = 1; i < maxPts; i++) ctx.lineTo(vein.points[i].x, vein.points[i].y);
      ctx.stroke();
    }
    ctx.restore();
  }

  for (let i = 0; i < shatter.shards.length; i += 4) {
    const s = shatter.shards[i];
    s.life += dt;
    if (s.life >= s.maxLife) continue;
    s.vy += s.gravity * dt;
    s.vx *= 1 - dt * 0.28;
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    s.rot += s.vrot * dt;
    s.tiltX += s.vtiltX * dt;
    s.tiltY += s.vtiltY * dt;

    const fade = 1 - clamp01((s.life - s.maxLife * 0.6) / (s.maxLife * 0.4));
    const sx = 0.24 + 0.76 * Math.abs(Math.cos(s.tiltX));
    const sy = 0.24 + 0.76 * Math.abs(Math.cos(s.tiltY));

    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.rotate(s.rot);
    ctx.scale(sx * .38, sy * .38);
    ctx.globalAlpha = fade * clamp01(1.25 - dtImpact) * .74;

    ctx.beginPath();
    ctx.moveTo(s.pts[0].x, s.pts[0].y);
    for (let i = 1; i < s.pts.length; i++) ctx.lineTo(s.pts[i].x, s.pts[i].y);
    ctx.closePath();

    ctx.fillStyle = s.tint;
    ctx.fill();
    ctx.strokeStyle = s.edgeColor;
    ctx.lineWidth = 1.3;
    ctx.stroke();

    const glint = Math.pow(Math.max(0, Math.sin(s.tiltX + s.tiltY)), 4) * s.specular;
    if (glint > 0.12) {
      ctx.globalCompositeOperation = "lighter";
      ctx.fillStyle = `rgba(255, 255, 255, ${(glint * 0.68).toFixed(3)})`;
      ctx.fill();
    }
    ctx.restore();
  }
}

function drawHeavenlySunbeams(
  ctx: CanvasRenderingContext2D,
  originX: number,
  originY: number,
  height: number,
  t: number,
  colorTop: string,
  colorMid: string,
  alpha: number,
  beamCount = 7
) {
  if (alpha <= 0.02) return;
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  for (let b = 0; b < beamCount; b++) {
    const u = b / Math.max(1, beamCount - 1) - 0.5;
    const ang = u * 1.45 + Math.sin(t * 0.55 + b * 1.1) * 0.04;
    const pulse = 0.7 + 0.3 * Math.sin(t * 1.8 + b * 1.4);
    ctx.save();
    ctx.translate(originX, originY);
    ctx.rotate(ang);
    const bg = ctx.createLinearGradient(0, 0, 0, height * 1.25);
    bg.addColorStop(0, colorTop);
    bg.addColorStop(0.55, colorMid);
    bg.addColorStop(1, "rgba(255, 255, 255, 0)");
    ctx.globalAlpha = alpha * pulse;
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.moveTo(-16, 0);
    ctx.lineTo(16, 0);
    ctx.lineTo(86, height * 1.25);
    ctx.lineTo(-86, height * 1.25);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();
}

const ANCIENT_DAO_GLYPHS = ["道", "玄", "天", "靈", "破", "劫", "劍", "龍", "鳳", "仙", "乾", "坤"];

/** Draw a 3D foreshortened ancient Xianxia Dao Formation rotating beneath/behind the climax */
function drawPerspectiveDaoFormation(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  t: number,
  colorA: string,
  colorB: string,
  tierCount: number,
  alpha: number
) {
  if (alpha <= 0.02 || radius < 18) return;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(1.42, 0.44);
  ctx.globalCompositeOperation = "lighter";

  // Soft radiant floor halo
  const floorGlow = ctx.createRadialGradient(0, 0, radius * 0.08, 0, 0, radius * 1.28);
  floorGlow.addColorStop(0, "rgba(255, 252, 232, 0.34)");
  floorGlow.addColorStop(0.45, colorA);
  floorGlow.addColorStop(1, "rgba(0, 0, 0, 0)");
  ctx.globalAlpha = alpha * 0.32;
  ctx.fillStyle = floorGlow;
  ctx.beginPath();
  ctx.arc(0, 0, radius * 1.28, 0, Math.PI * 2);
  ctx.fill();

  for (let tier = 0; tier < tierCount; tier++) {
    const r = radius * (0.58 + tier * 0.24);
    const dir = tier % 2 === 0 ? 1 : -1;
    ctx.save();
    ctx.rotate(t * (0.34 - tier * 0.06) * dir);
    ctx.globalAlpha = alpha * (0.78 - tier * 0.14);
    ctx.strokeStyle = tier % 2 === 0 ? colorA : colorB;
    ctx.lineWidth = tier === 0 ? 2.2 : 1.5;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();

    // Dashed inner seal track
    ctx.setLineDash([8, 10]);
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.89, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    // Inscribed glowing ancient calligraphy runes along outer ring
    if (tier === tierCount - 1) {
      const runeCount = 12;
      ctx.font = `700 ${Math.max(14, Math.round(r * 0.085))}px serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = colorB;
      for (let i = 0; i < runeCount; i++) {
        ctx.save();
        ctx.rotate((i / runeCount) * Math.PI * 2);
        ctx.fillText(ANCIENT_DAO_GLYPHS[i % ANCIENT_DAO_GLYPHS.length], 0, -r * 0.945);
        ctx.restore();
      }
    }
    ctx.restore();
  }
  ctx.restore();
}

/** Draw volumetric parallax cloud veil drifting in depth */
function drawParallaxMist(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  t: number,
  tintHex: string,
  alpha: number
) {
  if (alpha <= 0.02) return;
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  for (let i = 0; i < 4; i++) {
    const dir = i % 2 === 0 ? 1 : -1;
    const cx = width * (0.15 + i * 0.24) + Math.sin(t * (0.28 + i * 0.06)) * width * 0.08 * dir;
    const cy = height * (0.78 + (i % 2) * 0.11);
    const rx = width * (0.26 + (i % 3) * 0.06);
    const ry = height * 0.13;
    const grad = ctx.createRadialGradient(cx, cy, rx * 0.05, cx, cy, rx);
    grad.addColorStop(0, tintHex);
    grad.addColorStop(1, "rgba(0,0,0,0)");
    ctx.globalAlpha = alpha * 0.16;
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/** Sub-stage distinct flourishing aura (Sơ Kỳ -> Trung Kỳ -> Hậu Kỳ -> Đại Viên Mãn) */
function drawSubStageFlourish(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  midX: number,
  stageY: number,
  t: number,
  state: RealmSceneState,
  accentHex: string,
  secondaryHex: string
) {
  const minDim = Math.min(width, height);
  const enter = easeOutQuint(clamp01(t / 0.9));
  const tiers = Math.min(3, 1 + Math.floor((state.subStage + (state.majorIndex >= 6 ? 1 : 0)) * 0.75));

  // 1. Perspective Ancient Dao Formation below center stage
  drawPerspectiveDaoFormation(
    ctx,
    midX,
    height * 0.78,
    minDim * (0.31 + state.majorIndex * 0.012 + state.subStage * 0.022) * enter,
    t,
    accentHex,
    secondaryHex,
    tiers,
    0.72 * enter
  );

  // 2. Trung Kỳ+ (subStage >= 1): Orbiting elemental Dao pearls
  if (state.subStage >= 1) {
    const orbCount = 3 + state.subStage * 2;
    const rx = minDim * (0.33 + state.subStage * 0.03) * enter;
    const ry = rx * 0.34;
    ctx.save();
    ctx.translate(midX, stageY * 1.04);
    ctx.globalCompositeOperation = "lighter";
    for (let i = 0; i < orbCount; i++) {
      const a = (i / orbCount) * Math.PI * 2 + t * 1.1;
      const ox = Math.cos(a) * rx;
      const oy = Math.sin(a) * ry;
      const rad = 11 + state.subStage * 2.5;
      const g = ctx.createRadialGradient(ox, oy, 1, ox, oy, rad);
      g.addColorStop(0, "#ffffff");
      g.addColorStop(0.35, i % 2 === 0 ? accentHex : secondaryHex);
      g.addColorStop(1, "rgba(0,0,0,0)");
      ctx.globalAlpha = 0.74 * enter;
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(ox, oy, rad, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // 3. Hậu Kỳ & Đại Viên Mãn (subStage >= 2): Rising sky-piercing light pillars & volumetric sunbeams
  if (state.subStage >= 2 || state.majorIndex >= 8) {
    drawHeavenlySunbeams(
      ctx,
      midX,
      -36,
      height,
      t,
      "rgba(255, 252, 226, 0.24)",
      accentHex,
      0.26 * enter * (state.subStage === 3 ? 1.35 : 0.9),
      state.subStage === 3 ? 9 : 5
    );
  }

  // 4. Đại Viên Mãn (subStage === 3): Sovereign outer celestial crest ring
  if (state.subStage >= 3) {
    drawDaoSealRing(
      ctx,
      midX,
      stageY,
      minDim * 0.44 * enter,
      -t * 0.22,
      "#fef08a",
      accentHex,
      0.42 * enter,
      16
    );
  }
}

/**
 * MASTER 60FPS CINEMA RENDERER FOR ALL 10 REALM BREAKTHROUGH SUCCESS STAGES!
 * Features seamless WebGL Wing-Warped Phoenixes/Cranes, WebGL Articulated Dragons,
 * High-Res Forged Ornate Immortal Swords (5 styles), 3D Perspective Dao Formations,
 * Sub-Stage Escalation, & Depth Parallax Cinematography!
 */
export function renderRealmSuccessStage(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  dpr: number,
  midX: number,
  midY: number,
  t: number,
  dt: number,
  state: RealmSceneState,
  shatter: VfxShatterSystem | null,
  cb: RealmRenderCallbacks
) {
  const major = state.majorIndex;
  const theme = getRealmBreakthroughTheme(major);
  const minDim = Math.min(width, height);
  const diag = Math.hypot(width, height);
  const stageY = midY * (width < height ? 1.02 : 1.04);
  const subAngleOffset = state.subSeed * Math.PI * 2;

  const zoomMode: "in" | "out" | "panUp" =
    major === 1 || major === 2 || major === 10
      ? "panUp"
      : major === 3 || major === 6 || major === 9
        ? "out"
        : "in";

  drawRealmBackdropCinema(ctx, major, width, height, t, zoomMode, theme.bgMidRgba);
  drawParallaxMist(ctx, width, height, t, theme.accentHex, easeOutCubic(t / 0.8));
  drawSubStageFlourish(ctx, width, height, midX, stageY, t, state, theme.accentHex, theme.secondaryHex);
  drawRealmArt(ctx, major, width, height, t);

  // =========================================================================
  // REALM 1: LUYỆN KHÍ KỲ — THANH LONG TỤ LINH & TRÚC NGỌC
  // =========================================================================
  if (major === 1) {
    const enterP = easeOutQuint(t / 1.1);
    // Articulated Emerald-Cyan AZURE DRAGON (Thanh Long) soaring gracefully!
    const dragonAlpha = clamp01(t / 0.55);
    const orbitHead = t * 0.88 - 0.48;
    const dragonBodyH = Math.max(54, Math.min(118, minDim * 0.145));
    const dragonPos = drawMythicRealmDragon(ctx, {
      width,
      height,
      dpr,
      t,
      bodyHeightPx: dragonBodyH,
      palette: "emerald",
      alpha: dragonAlpha,
      phaseOffset: 0.4,
      waveAmp: dragonBodyH * 0.26,
      waveFreq: 5.2,
      samplePath: (u) => {
        const s = orbitHead - u * 2.15;
        return {
          x: midX + Math.sin(s) * width * 0.36,
          y: stageY + Math.sin(s * 2) * height * 0.112 - Math.cos(s) * height * 0.06,
          scale: (0.88 + 0.18 * Math.cos(s)) * (0.5 + 0.5 * enterP),
        };
      },
    });

    if (dragonPos && Math.random() < dt * 34) {
      cb.spawnMote(dragonPos.headX, dragonPos.headY, (Math.random() - 0.5) * 65, -(30 + Math.random() * 80), Math.random() < 0.5 ? "#6ee7b7" : "#a5f3fc", 2.8 + Math.random() * 3.8, 0.95, true);
    }
    if (t >= 0.45) {
      if (!state.burstFired) {
        state.burstFired = true;
        for (let k = 0; k < 42; k++) {
          const ang = (k / 42) * Math.PI * 2;
          const spd = 110 + Math.random() * 340;
          cb.spawnMote(midX, stageY, Math.cos(ang) * spd, Math.sin(ang) * spd, k % 2 === 0 ? "#6ee7b7" : "#67e8f9", 3 + Math.random() * 3.5, 1.1, true);
        }
      }
      drawDualShockwaves(ctx, midX, stageY, diag * 0.54, t - 0.45, "#6ee7b7", "#67e8f9");
    }
    updateAndDrawPetals(ctx, state.petals, width, height, dt, t, enterP, "leaf");
  }

  // =========================================================================
  // REALM 2: TRÚC CƠ KỲ — BẠCH HẠC NGỌC ĐÀI & KIM PHÙ TRIỀU THIÊN
  // =========================================================================
  else if (major === 2) {
    const enterP = easeOutQuint(t / 1.0);

    // Floating Glowing Golden Dao Talismans (Phù Lục) rising from the Jade Altar!
    drawRisingDaoTalismans(ctx, midX, width, height, t, enterP);

    // Keep the centre clear on portrait displays.
    const wingFlock = [
      { radX: width * 0.36, radY: height * 0.2, spd: 0.72, ph: 0.2, size: minDim * 0.22 },
      { radX: width * 0.41, radY: height * 0.25, spd: 0.64, ph: 1.9, size: minDim * 0.19 },
      { radX: width * 0.32, radY: height * 0.18, spd: -0.68, ph: 3.4, size: minDim * 0.21 },
      { radX: width * 0.39, radY: height * 0.23, spd: -0.58, ph: 5.0, size: minDim * 0.18 },
    ];
    for (let i = 0; i < (width < 650 ? 0 : 2); i++) {
      const cr = wingFlock[i];
      const a = t * cr.spd + cr.ph + subAngleOffset;
      const cx = midX + Math.cos(a) * cr.radX;
      const cy = stageY * 0.88 + Math.sin(a) * cr.radY;
      const heading = Math.atan2(Math.cos(a) * cr.radY * cr.spd, -Math.sin(a) * cr.radX * cr.spd) + Math.PI * 0.5;
      drawFlappingMythicBird(ctx, {
        kind: "crane-jade",
        x: cx,
        y: cy,
        wingspanPx: cr.size * (0.85 + 0.15 * Math.sin(a)),
        angleRad: .35 * Math.sin(heading),
        t,
        flapSpeed: 5.2,
        flapPhaseOffset: i * 1.4,
        flapAmp: 0.9,
        alpha: 0.9 * enterP,
        glowColor: "rgba(103, 232, 249, 0.38)",
        trailColorA: "rgba(94, 234, 212, 0.55)",
        trailColorB: "rgba(254, 240, 138, 0.65)",
      });
    }

    // HERO Seamless WebGL-Warped White Immortal Crane soaring across the center!
    const heroP = easeOutQuint(t / 1.8);
    drawFlappingMythicBird(ctx, {
      kind: "crane-jade",
      x: midX + Math.sin(t * 1.15) * width * 0.08,
      y: height * 0.74 - heroP * height * 0.29 + Math.sin(t * 2.1) * 14,
      wingspanPx: Math.min(width * 0.64, minDim * 0.65) * (0.45 + 0.55 * heroP),
      angleRad: Math.cos(t * 1.15) * 0.14,
      t,
      flapSpeed: 4.4,
      flapAmp: t < 2.2 ? 0.95 : 0.62,
      alpha: clamp01(t / 0.45),
      glowColor: "rgba(165, 243, 252, 0.52)",
      trailColorA: "rgba(56, 189, 248, 0.62)",
      trailColorB: "rgba(254, 249, 195, 0.75)",
    });

    if (t >= 0.42) {
      if (!state.burstFired) {
        state.burstFired = true;
        for (let k = 0; k < 44; k++) {
          const ang = Math.random() * Math.PI * 2;
          const spd = 100 + Math.random() * 320;
          cb.spawnMote(midX, stageY, Math.cos(ang) * spd, Math.sin(ang) * spd - 60, k % 2 === 0 ? "#67e8f9" : "#fde68a", 3 + Math.random() * 4, 1.15, true);
        }
      }
      drawDualShockwaves(ctx, midX, stageY, diag * 0.54, t - 0.42, "#67e8f9", "#fde68a");
    }
    updateAndDrawPetals(ctx, state.petals, width, height, dt, t, enterP, "feather");
  }

  // =========================================================================
  // REALM 3: KẾT ĐAN KỲ — PHƯỢNG HOÀNG NIẾT BÀN
  // =========================================================================
  else if (major === 3) {
    const igniteT = 0.55;
    const riseP = easeOutQuint(clamp01(t / 1.65));

    // 9 Orbiting Cửu Chuyển Alchemy Fire Orbs
    ctx.save();
    ctx.translate(midX, stageY);
    ctx.globalCompositeOperation = "lighter";
    const orbRx = minDim * 0.42 * riseP;
    const orbRy = orbRx * 0.36;
    for (let j = 0; j < 9; j++) {
      const a = (j / 9) * Math.PI * 2 + t * 1.45;
      const ox = Math.cos(a) * orbRx;
      const oy = Math.sin(a) * orbRy;
      const og = ctx.createRadialGradient(ox, oy, 1, ox, oy, 18);
      og.addColorStop(0, "#ffffff");
      og.addColorStop(0.35, "#fde047");
      og.addColorStop(0.75, "rgba(249, 115, 22, 0.55)");
      og.addColorStop(1, "rgba(249, 115, 22, 0)");
      ctx.fillStyle = og;
      ctx.beginPath();
      ctx.arc(ox, oy, 18, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // SEAMLESS WEBGL WING-WARPED IMPERIAL FIRE PHOENIX (Zero vertical seams, organic undulating feathers!)
    const spreadScale = 0.34 + 0.66 * easeOutQuint(clamp01(t / 1.45));
    const phoenixX = midX + Math.sin(t * 1.1) * width * 0.055;
    const phoenixY = height * 0.84 - riseP * height * 0.33 + Math.sin(t * 2.2) * 11;
    const wingspan = Math.min(width * 0.72, minDim * 0.73) * spreadScale;

    drawFlappingMythicBird(ctx, {
      kind: "phoenix-fire",
      x: phoenixX,
      y: phoenixY,
      wingspanPx: wingspan,
      angleRad: Math.cos(t * 1.1) * 0.09,
      t,
      flapSpeed: 4.4,
      flapAmp: t < 2.4 ? 1.0 : 0.68,
      alpha: clamp01(t / 0.35),
      glowColor: "rgba(255, 148, 42, 0.58)",
      trailColorA: "rgba(249, 115, 22, 0.72)",
      trailColorB: "rgba(254, 240, 138, 0.85)",
    });

    if (Math.random() < dt * 42) {
      const side = (Math.random() - 0.5) * wingspan * 0.8;
      cb.spawnMote(phoenixX + side, phoenixY + (Math.random() - 0.5) * 40, side * 0.35 + (Math.random() - 0.5) * 70, -(45 + Math.random() * 110), Math.random() < 0.5 ? "#fde047" : "#fb923c", 2.8 + Math.random() * 4.5, 0.9, true);
    }

    if (t >= igniteT) {
      if (!state.burstFired) {
        state.burstFired = true;
        for (let k = 0; k < 56; k++) {
          const ang = Math.random() * Math.PI * 2;
          const spd = 130 + Math.random() * 460;
          cb.spawnMote(midX, stageY, Math.cos(ang) * spd, Math.sin(ang) * spd, k % 2 === 0 ? "#fde047" : "#fb7185", 3.2 + Math.random() * 4.5, 1.1, true);
        }
      }
      drawDualShockwaves(ctx, midX, stageY * 0.92, diag * 0.62, t - igniteT, "#fde047", "#f97316");
    }
    if (t >= 1.85) {
      drawDualShockwaves(ctx, phoenixX, phoenixY, diag * 0.54, t - 1.85, "#fed7aa", "#fbbf24");
    }
    updateAndDrawPetals(ctx, state.petals, width, height, dt, t, riseP, "feather");
  }

  // =========================================================================
  // REALM 4: NGUYÊN ANH KỲ — VẠN KIẾM QUY TÔNG TRÊN BẦU TRỜI (EPIC SKY SWORD ARMADA!)
  // =========================================================================
  else if (major === 4) {
    const masterImpactT = 1.55;
    const arrayP = easeOutQuint(clamp01(t / 1.15));
    const fanR = minDim * 0.36 * arrayP;

    // Sky portal and passing trails
    drawWanJianSkyPortalAndRain(
      ctx,
      width,
      height,
      t,
      state.skySwords,
      "rgba(56, 189, 248, 0.55)",
      "rgba(253, 224, 71, 0.45)",
      "rgba(125, 211, 252, 0.72)",
      "azure_immortal",
      "imperial_gold"
    );

    // 2. Majestic Peacock-Fan Immortal Halo opening behind the center!
    drawDaoSealRing(ctx, midX, stageY * 0.95, fanR * 0.96, t * 0.35, "#7dd3fc", "#fde047", 0.58 * arrayP, 16);
    const fanCount = width < 650 ? 8 : 12;
    for (let i = 0; i < fanCount; i++) {
      const a = (i / fanCount) * Math.PI * 2 + t * 0.34 + subAngleOffset;
      const pulse = Math.sin(t * 3.6 + i * 0.65) * 8;
      const sx = midX + Math.cos(a) * (fanR + pulse);
      const sy = stageY * 0.95 + Math.sin(a) * (fanR + pulse);
      drawOrnateSword(
        ctx,
        i % 3 === 0 ? "imperial_gold" : "azure_immortal",
        sx,
        sy,
        minDim * 0.25 * arrayP,
        a - Math.PI * 0.5,
        0.9 * arrayP,
        "center",
        0.3
      );
    }

    // 3. Act II Climax (0.9s -> 2.8s): COLOSSAL SOVEREIGN MASTER SWORD descending from the Sky Portal!
    if (t >= 0.85 && t < 3.1) {
      const st = t - 0.85;
      const plungeP = easeOutQuint(clamp01(st / 0.7));
      const masterLen = Math.min(height * 0.74, minDim * 0.86);
      const tipY = -masterLen * 0.25 + (stageY * 1.15 + masterLen * 0.25) * plungeP;
      const masterFade = st < 1.35 ? clamp01(st / 0.25) : 1 - clamp01((st - 1.35) / 0.9);

      // Blazing vertical sky-pillar behind Master Sovereign Sword
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      const beamW = 90 * masterFade;
      const bGrad = ctx.createLinearGradient(midX - beamW, 0, midX + beamW, 0);
      bGrad.addColorStop(0, "rgba(56, 189, 248, 0)");
      bGrad.addColorStop(0.35, `rgba(125, 211, 252, ${(0.36 * masterFade).toFixed(3)})`);
      bGrad.addColorStop(0.5, `rgba(255, 255, 255, ${(0.68 * masterFade).toFixed(3)})`);
      bGrad.addColorStop(0.65, `rgba(253, 224, 71, ${(0.34 * masterFade).toFixed(3)})`);
      bGrad.addColorStop(1, "rgba(253, 224, 71, 0)");
      ctx.fillStyle = bGrad;
      ctx.fillRect(midX - beamW, 0, beamW * 2, Math.min(height, tipY + 30));
      ctx.restore();

      drawOrnateSword(ctx, "imperial_gold", midX, Math.min(stageY * 1.15, tipY), masterLen, 0, masterFade, "tip", 0.42);
    }

    // 4. Seamless WebGL-Warped Sapphire Frost Sword Phoenix gliding through the Sword Aura (after Master Impact!)
    if (t >= 1.65) {
      const birdP = easeOutQuint(clamp01((t - 1.65) / 1.35));
      drawFlappingMythicBird(ctx, {
        kind: "phoenix-frost",
        x: midX + Math.sin((t - 1.65) * 1.15) * width * 0.12,
        y: height * 0.72 - birdP * height * 0.24 + Math.cos(t * 2.0) * 10,
        wingspanPx: Math.min(width * 0.66, minDim * 0.8) * (0.4 + 0.6 * birdP),
        angleRad: Math.cos((t - 1.65) * 1.15) * 0.14,
        t,
        flapSpeed: 4.5,
        flapAmp: 0.88,
        alpha: clamp01((t - 1.65) / 0.45),
        glowColor: "rgba(56, 189, 248, 0.54)",
        trailColorA: "rgba(56, 189, 248, 0.72)",
        trailColorB: "rgba(254, 240, 138, 0.82)",
      });
    }

    // Initial activation wave + Master Sword shatter climax!
    if (t >= 0.32) {
      drawDualShockwaves(ctx, midX, height * 0.2, diag * 0.52, t - 0.32, "#7dd3fc", "#fde047");
    }
    if (t >= masterImpactT) {
      if (!state.burstFired) {
        state.burstFired = true;
        for (let k = 0; k < 60; k++) {
          const ang = Math.random() * Math.PI * 2;
          const spd = 150 + Math.random() * 520;
          cb.spawnMote(midX, stageY, Math.cos(ang) * spd, Math.sin(ang) * spd, k % 2 === 0 ? "#7dd3fc" : "#fde047", 3.2 + Math.random() * 4.5, 1.15, true);
        }
      }
      drawDualShockwaves(ctx, midX, stageY, diag * 0.66, t - masterImpactT, "#7dd3fc", "#fde047");
      updateAndDrawShards(ctx, shatter, dt, t - masterImpactT, "rgba(125, 211, 252, 0.88)", 0.76);
    }

    updateAndDrawPetals(ctx, state.petals, width, height, dt, t, arrayP, "ember");
  }

  // =========================================================================
  // REALM 5: HÓA THẦN KỲ — THÁI CỰC SONG LONG & BÁT QUÁI THIÊN ẤN
  // =========================================================================
  else if (major === 5) {
    const unfold = easeOutQuint(t / 1.15);
    const taijiR = minDim * 0.194 * unfold;

    // Ancient Glowing 8-Trigram Bagua Ring orbiting the Taiji Core!
    drawBaguaTrigramRing(ctx, midX, stageY, taijiR * 1.42, t * 0.24, "#fef08a", 0.78 * unfold);

    if (taijiR > 6) {
      ctx.save();
      ctx.translate(midX, stageY);
      ctx.rotate(t * 0.48 + subAngleOffset);
      ctx.globalAlpha = 0.97 * unfold;

      const yangGrad = ctx.createLinearGradient(-taijiR, -taijiR, taijiR, taijiR);
      yangGrad.addColorStop(0, "rgba(255, 252, 232, 0.85)");
      yangGrad.addColorStop(1, "rgba(253, 224, 118, 0.62)");
      ctx.fillStyle = yangGrad;
      ctx.beginPath();
      ctx.arc(0, 0, taijiR, -Math.PI * 0.5, Math.PI * 0.5, false);
      ctx.arc(0, taijiR * 0.5, taijiR * 0.5, Math.PI * 0.5, -Math.PI * 0.5, false);
      ctx.arc(0, -taijiR * 0.5, taijiR * 0.5, Math.PI * 0.5, -Math.PI * 0.5, true);
      ctx.closePath();
      ctx.fill();

      const yinGrad = ctx.createLinearGradient(taijiR, taijiR, -taijiR, -taijiR);
      yinGrad.addColorStop(0, "rgba(42, 16, 78, 0.86)");
      yinGrad.addColorStop(1, "rgba(147, 51, 234, 0.72)");
      ctx.fillStyle = yinGrad;
      ctx.beginPath();
      ctx.arc(0, 0, taijiR, Math.PI * 0.5, -Math.PI * 0.5, false);
      ctx.arc(0, -taijiR * 0.5, taijiR * 0.5, -Math.PI * 0.5, Math.PI * 0.5, false);
      ctx.arc(0, taijiR * 0.5, taijiR * 0.5, -Math.PI * 0.5, Math.PI * 0.5, true);
      ctx.closePath();
      ctx.fill();

      for (const sign of [-1, 1]) {
        ctx.fillStyle = sign < 0 ? "#40185a" : "#fff4be";
        ctx.beginPath();
        ctx.arc(0, sign * taijiR * 0.5, taijiR * 0.147, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.strokeStyle = "rgba(254, 240, 138, 0.9)";
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(0, 0, taijiR, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Twin Articulated Gold & Violet Sovereign Dragons
    const dragonBodyH = Math.max(48, Math.min(98, minDim * 0.125));
    const orbitRx = Math.min(width * 0.36, minDim * 0.44);
    const orbitRy = Math.min(height * 0.26, minDim * 0.32);
    const baseHead = t * 1.15;
    const dAlpha = clamp01(t / 0.5);

    const goldDragon = drawMythicRealmDragon(ctx, {
      width,
      height,
      dpr,
      t,
      bodyHeightPx: dragonBodyH,
      palette: "gold",
      alpha: dAlpha,
      phaseOffset: 0,
      samplePath: (u) => {
        const a = baseHead - u * 2.35;
        return { x: midX + Math.cos(a) * orbitRx, y: stageY + Math.sin(a) * orbitRy, scale: (0.88 + 0.16 * Math.sin(a)) * (0.45 + 0.55 * unfold) };
      },
    });
    const violetDragon = drawMythicRealmDragon(ctx, {
      width,
      height,
      dpr,
      t,
      bodyHeightPx: dragonBodyH,
      palette: "violet",
      alpha: dAlpha,
      phaseOffset: Math.PI,
      samplePath: (u) => {
        const a = baseHead + Math.PI - u * 2.35;
        return { x: midX + Math.cos(a) * orbitRx, y: stageY + Math.sin(a) * orbitRy, scale: (0.88 + 0.16 * Math.sin(a)) * (0.45 + 0.55 * unfold) };
      },
    });

    if (goldDragon && violetDragon && Math.random() < dt * 36) {
      const pick = Math.random() < 0.5 ? goldDragon : violetDragon;
      cb.spawnMote(pick.headX, pick.headY, (Math.random() - 0.5) * 65, (Math.random() - 0.5) * 65, pick === goldDragon ? "#fef08a" : "#e9d5ff", 3 + Math.random() * 3.8, 0.9, true);
    }
    if (t >= 0.4) {
      if (!state.burstFired) {
        state.burstFired = true;
        for (let k = 0; k < 46; k++) {
          const ang = Math.random() * Math.PI * 2;
          const spd = 110 + Math.random() * 360;
          cb.spawnMote(midX, stageY, Math.cos(ang) * spd, Math.sin(ang) * spd, k % 2 === 0 ? "#e9d5ff" : "#fde047", 3 + Math.random() * 4, 1.1, true);
        }
      }
      drawDualShockwaves(ctx, midX, stageY * 0.94, diag * 0.56, t - 0.4, "#d8b4fe", "#fde047");
    }
  }

  // =========================================================================
  // REALM 6: LUYỆN HƯ KỲ — NGŨ HÀNH KIẾM TRẬN & NGŨ SẮC LINH PHƯỢNG PHÁ HƯ!
  // =========================================================================
  else if (major === 6) {
    const riftT = 0.62;
    const elemColors = ["#fde047", "#34d399", "#38bdf8", "#f97316", "#c084fc"];
    const elemSwordStyles: OrnateSwordStyle[] = [
      "imperial_gold",
      "jade_bamboo",
      "azure_immortal",
      "crimson_sun",
      "violet_thunder",
    ];

    // 5 Colossal Ornate Five-Element Immortal Swords surging inward to shatter the Void, then orbiting!
    const convergeP = easeInOutCubic(clamp01(t / riftT));
    const expandP = t >= riftT ? easeOutQuint(clamp01((t - riftT) / 1.15)) : 0;
    const swordDist = t < riftT ? minDim * 0.46 * (1 - convergeP * 0.78) : minDim * (0.1 + 0.3 * expandP);

    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 - Math.PI * 0.5 + (t >= riftT ? (t - riftT) * 0.52 : (convergeP - 1) * 0.6);
      const sx = midX + Math.cos(a) * swordDist;
      const sy = stageY + Math.sin(a) * swordDist;
      // Tips point INWARD while converging to pierce the void, then point OUTWARD in glorious formation!
      const rot = a + Math.PI * (.5 - easeInOutCubic((t - riftT) / .52));
      drawOrnateSword(ctx, elemSwordStyles[i], sx, sy, minDim * 0.2, rot, 0.94, "center", 0.34);
    }

    // Seamless WebGL Wing-Warped FIVE-COLOR CELESTIAL PHOENIX bursting out of the Void Rift!
    if (t >= riftT - 0.08) {
      const burstP = easeOutQuint(clamp01((t - (riftT - 0.08)) / 1.4));
      const px = midX + Math.sin(t * 1.2) * width * 0.06;
      const py = stageY - burstP * height * 0.012 + Math.cos(t * 2.2) * 10;
      const wingW = Math.min(width * 0.67, minDim * 0.69) * (0.3 + 0.7 * burstP);

      drawFlappingMythicBird(ctx, {
        kind: "phoenix-prism",
        x: px,
        y: py,
        wingspanPx: wingW,
        angleRad: Math.cos(t * 1.2) * 0.1,
        t,
        flapSpeed: 4.5,
        flapAmp: t < 2.5 ? 1.0 : 0.68,
        alpha: clamp01((t - (riftT - 0.08)) / 0.35),
        glowColor: "rgba(167, 139, 250, 0.54)",
        trailColorA: "rgba(56, 189, 248, 0.72)",
        trailColorB: "rgba(244, 114, 182, 0.78)",
      });

      if (Math.random() < dt * 40) {
        cb.spawnMote(px + (Math.random() - 0.5) * wingW * 0.75, py + (Math.random() - 0.5) * 45, (Math.random() - 0.5) * 120, -(40 + Math.random() * 110), elemColors[Math.floor(Math.random() * 5)], 3 + Math.random() * 4.5, 0.95, true);
      }
    }

    if (t >= riftT) {
      if (!state.burstFired) {
        state.burstFired = true;
        for (let k = 0; k < 56; k++) {
          const ang = Math.random() * Math.PI * 2;
          const spd = 150 + Math.random() * 480;
          cb.spawnMote(midX, stageY, Math.cos(ang) * spd, Math.sin(ang) * spd, elemColors[k % 5], 3.2 + Math.random() * 4.2, 1.05, true);
        }
      }
      drawDualShockwaves(ctx, midX, stageY * 0.92, diag * 0.62, t - riftT, "#60a5fa", "#f472b6");
      updateAndDrawShards(ctx, shatter, dt, t - riftT, "rgba(147, 197, 253, 0.85)", 0.76);
    }
    updateAndDrawPetals(ctx, state.petals, width, height, dt, t, easeOutCubic(t / 0.8), "feather");
  }

  // =========================================================================
  // REALM 7: HỢP THỂ KỲ — NHẬT NGUYỆT SONG PHƯỢNG & NHẬT THỰC
  // =========================================================================
  else if (major === 7) {
    const convergeT = 1.45;
    const enterP = easeOutQuint(t / 1.25);

    // Bank toward each other at totality without turning the birds upside down.
    const spread = width * (0.31 - 0.104 * Math.exp(-((t - convergeT) ** 2) * 3));
    const sunX = midX - spread;
    const moonX = midX + spread;
    const sway = minDim * .097 * Math.sin((t - convergeT) * 1.56);
    const sunY = stageY - sway;
    const moonY = stageY + sway;
    const sunHeading = .18 + .12 * Math.sin(t * 1.62);
    const moonHeading = -sunHeading;
    const twinWingW = Math.min(width * .34, minDim * .52) * (.55 + .45 * enterP);

    drawFlappingMythicBird(ctx, {
      kind: "phoenix-fire",
      x: sunX,
      y: sunY,
      wingspanPx: twinWingW,
      angleRad: sunHeading,
      t,
      flapSpeed: 4.6,
      flapPhaseOffset: 0,
      flapAmp: 0.95,
      alpha: clamp01(t / 0.4),
      glowColor: "rgba(251, 146, 60, 0.56)",
      trailColorA: "rgba(249, 115, 22, 0.78)",
      trailColorB: "rgba(254, 240, 138, 0.86)",
    });

    drawFlappingMythicBird(ctx, {
      kind: "phoenix-frost",
      x: moonX,
      y: moonY,
      wingspanPx: twinWingW,
      angleRad: moonHeading,
      t,
      flapSpeed: 4.6,
      flapPhaseOffset: Math.PI,
      flapAmp: 0.95,
      alpha: clamp01(t / 0.4),
      glowColor: "rgba(56, 189, 248, 0.56)",
      trailColorA: "rgba(56, 189, 248, 0.78)",
      trailColorB: "rgba(224, 242, 254, 0.86)",
    });

    if (Math.random() < dt * 38) {
      const fire = Math.random() < 0.5;
      cb.spawnMote(fire ? sunX : moonX, fire ? sunY : moonY, (Math.random() - 0.5) * 90, (Math.random() - 0.5) * 90, fire ? "#fde047" : "#7dd3fc", 3 + Math.random() * 4, 1.0, true);
    }
    if (t >= 0.45) {
      drawDualShockwaves(ctx, midX, stageY * 0.88, diag * 0.52, t - 0.45, "#fb923c", "#38bdf8");
    }
    if (t >= convergeT) {
      if (!state.burstFired) {
        state.burstFired = true;
        for (let k = 0; k < 54; k++) {
          const ang = Math.random() * Math.PI * 2;
          const spd = 120 + Math.random() * 420;
          cb.spawnMote(midX, stageY * 0.88, Math.cos(ang) * spd, Math.sin(ang) * spd, k % 2 === 0 ? "#fde047" : "#7dd3fc", 3.2 + Math.random() * 4.2, 1.15, true);
        }
      }
      drawDualShockwaves(ctx, midX, stageY * 0.88, diag * 0.62, t - convergeT, "#fde047", "#7dd3fc");
    }
    updateAndDrawPetals(ctx, state.petals, width, height, dt, t, enterP, "feather");
  }

  // =========================================================================
  // REALM 8: ĐẠI THỪA KỲ — TINH HÀ THẦN LONG & TINH ĐẨU KIẾM HÀ
  // =========================================================================
  else if (major === 8) {
    const expand = easeOutQuint(t / 1.1);
    const starColors = ["#e0e7ff", "#93c5fd", "#fef08a", "#f0abfc"];

    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    for (let i = 0; i < state.stars.length; i++) {
      const st = state.stars[i];
      const armOffset = (st.arm / 4) * Math.PI * 2;
      const swirlA = armOffset + st.dist * 3.1 + t * st.speed + subAngleOffset;
      const sx = midX + Math.cos(swirlA) * st.dist * diag * 0.45 * expand;
      const sy = stageY + Math.sin(swirlA) * st.dist * diag * 0.28 * expand;
      const tw = 0.35 + 0.65 * Math.abs(Math.sin(t * 2.8 + st.phase));
      cb.drawFourPointStar(ctx, sx, sy, st.size * 1.45, t * 0.7 + st.phase, starColors[st.colorIdx], tw * 0.85);
    }

    const wheels = [
      { rx: minDim * 0.36, ry: minDim * 0.14, tilt: 0.3, spd: 0.72, col: "rgba(165, 180, 252, 0.72)" },
      { rx: minDim * 0.32, ry: minDim * 0.13, tilt: -0.44, spd: -0.9, col: "rgba(254, 240, 138, 0.7)" },
      { rx: minDim * 0.23, ry: minDim * 0.23, tilt: 0, spd: 0.46, col: "rgba(125, 211, 252, 0.56)" },
    ];
    for (const wh of wheels) {
      ctx.save();
      ctx.translate(midX, stageY * 0.9);
      ctx.rotate(wh.tilt + (wh.tilt === 0 ? t * wh.spd : 0));
      ctx.strokeStyle = wh.col;
      ctx.lineWidth = 2.1;
      ctx.beginPath();
      ctx.ellipse(0, 0, wh.rx * expand, wh.ry * expand, 0, 0, Math.PI * 2);
      ctx.stroke();
      const nodeA = t * wh.spd * 2.1;
      cb.drawFourPointStar(ctx, Math.cos(nodeA) * wh.rx * expand, Math.sin(nodeA) * wh.ry * expand, 10, t * 2, "#fef08a", 0.96);
      ctx.restore();
    }

    // Diagonal Shooting Meteors + Starlight Sword Comets across the Milky Way!
    for (let i = 0; i < state.meteors.length; i++) {
      const m = state.meteors[i];
      const localT = (t + m.phase) % m.period;
      if (localT > 0.95) continue;
      const dist = localT * m.speed;
      const hx = m.startX + Math.cos(m.angle) * dist;
      const hy = m.startY + Math.sin(m.angle) * dist;
      const tx = hx - Math.cos(m.angle) * m.len;
      const ty = hy - Math.sin(m.angle) * m.len;
      const ma = Math.sin((localT / 0.95) * Math.PI) * 0.9;
      const mg = ctx.createLinearGradient(hx, hy, tx, ty);
      mg.addColorStop(0, `rgba(255, 255, 255, ${ma.toFixed(3)})`);
      mg.addColorStop(0.35, `rgba(165, 180, 252, ${(ma * 0.72).toFixed(3)})`);
      mg.addColorStop(1, "rgba(129, 140, 248, 0)");
      ctx.strokeStyle = mg;
      ctx.lineWidth = 3;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(hx, hy);
      ctx.lineTo(tx, ty);
      ctx.stroke();

      // Every other shooting star is an Ornate Star-River Immortal Sword!
      if (i % 2 === 0) {
        drawOrnateSword(ctx, i % 4 === 0 ? "imperial_gold" : "azure_immortal", hx, hy, minDim * 0.17, m.angle - Math.PI * 0.5, ma * 0.9, "tip", 0.32);
      }
    }
    ctx.restore();

    // Colossal Starlight Astral Dragon (Tinh Hà Thần Long)
    const dragonBodyH = Math.max(58, Math.min(124, minDim * 0.15));
    const headS = t * 0.92 - 0.8;
    const astralDragon = drawMythicRealmDragon(ctx, {
      width,
      height,
      dpr,
      t,
      bodyHeightPx: dragonBodyH,
      palette: "astral",
      alpha: clamp01(t / 0.5),
      phaseOffset: 0.7,
      waveAmp: dragonBodyH * 0.25,
      samplePath: (u) => {
        const s = headS - u * 2.25;
        return {
          x: midX + Math.sin(s) * width * 0.38,
          y: stageY + Math.cos(s * 1.5) * height * 0.18,
          scale: (0.86 + 0.2 * Math.cos(s)) * (0.45 + 0.55 * expand),
        };
      },
    });

    if (astralDragon && Math.random() < dt * 38) {
      cb.spawnMote(astralDragon.headX, astralDragon.headY, (Math.random() - 0.5) * 80, (Math.random() - 0.5) * 80, Math.random() < 0.5 ? "#fef08a" : "#c7d2fe", 3 + Math.random() * 4.2, 1.1, true);
    }
    if (t >= 0.45) {
      if (!state.burstFired) {
        state.burstFired = true;
        for (let k = 0; k < 52; k++) {
          const ang = Math.random() * Math.PI * 2;
          const spd = 120 + Math.random() * 420;
          cb.spawnMote(midX, stageY * 0.9, Math.cos(ang) * spd, Math.sin(ang) * spd, starColors[k % 4], 3 + Math.random() * 4, 1.15, true);
        }
      }
      drawDualShockwaves(ctx, midX, stageY * 0.9, diag * 0.58, t - 0.45, "#a5b4fc", "#fef08a");
    }
  }

  // =========================================================================
  // REALM 9: ĐỘ KIẾP KỲ — CỬU THIÊN LÔI LONG & THIÊN QUANG
  // =========================================================================
  else if (major === 9) {
    const swordStartT = 1.45;
    const swordImpactT = 1.72;
    const enterP = easeOutQuint(t / 1.0);

    // 2. Nine-Heavens Sovereign Violet-Gold THUNDER DRAGON spiraling through lightning storm
    const dragonBodyH = Math.max(58, Math.min(124, minDim * 0.15));
    const headS = t * 1.12 - 0.4;
    const thunderDragon = drawMythicRealmDragon(ctx, {
      width,
      height,
      dpr,
      t,
      bodyHeightPx: dragonBodyH,
      palette: "violet",
      alpha: clamp01(t / 0.4),
      phaseOffset: 1.2,
      waveAmp: dragonBodyH * 0.28,
      waveFreq: 6.4,
      samplePath: (u) => {
        const s = headS - u * 2.3;
        return {
          x: midX + Math.cos(s) * width * 0.36,
          y: stageY + Math.sin(s * 2) * height * 0.14,
          scale: (0.88 + 0.18 * Math.sin(s)) * (0.45 + 0.55 * enterP),
        };
      },
    });

    if (Math.random() < dt * (t < swordImpactT ? 9 : 2.5)) {
      const x1 = thunderDragon ? thunderDragon.headX : midX + (Math.random() - 0.5) * width * 0.6;
      const y1 = thunderDragon ? thunderDragon.headY : stageY * 0.5;
      const roll = Math.random();
      cb.spawnBolt(
        x1,
        y1,
        midX + (Math.random() - 0.5) * width * 0.78,
        stageY + (Math.random() - 0.5) * height * 0.58,
        roll < 0.45 ? "#c084fc" : roll < 0.8 ? "#fde047" : "#38bdf8",
        3.4 + Math.random() * 1.8
      );
      if (Math.random() < 0.45) {
        cb.spawnBolt(
          midX + (Math.random() - 0.5) * width * 0.72,
          -12,
          x1,
          y1,
          "#d8b4fe",
          3.8
        );
      }
    }

    // 3. Act II Climax (1.45s -> 3.1s): Colossal Ornate Violet-Gold Thunder Sword cleaves & shatters storm!
    if (t >= swordStartT && t < swordStartT + 1.65) {
      const st = t - swordStartT;
      const easeSlash = easeOutQuint(clamp01(st / 0.34));
      const swordFade = st < 0.82 ? 1 : 1 - clamp01((st - 0.82) / 0.82);
      const diagLen = diag * 0.64;
      const slashAng = Math.PI * 0.72;
      const curX = midX - Math.cos(slashAng) * diagLen * 0.56 + Math.cos(slashAng) * diagLen * 0.98 * easeSlash;
      const curY = stageY - Math.sin(slashAng) * diagLen * 0.56 + Math.sin(slashAng) * diagLen * 0.98 * easeSlash;

      if (st >= 0.08) {
        const riftA = (1 - clamp01((st - 0.42) / 1.1)) * clamp01((st - 0.08) / 0.14);
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        ctx.lineCap = "round";
        ctx.strokeStyle = `rgba(192, 132, 252, ${(0.62 * riftA).toFixed(3)})`;
        ctx.lineWidth = 42 * riftA;
        ctx.beginPath();
        ctx.moveTo(midX - Math.cos(slashAng) * diagLen * 0.85, stageY - Math.sin(slashAng) * diagLen * 0.85);
        ctx.lineTo(midX + Math.cos(slashAng) * diagLen * 0.85, stageY + Math.sin(slashAng) * diagLen * 0.85);
        ctx.stroke();
        ctx.strokeStyle = `rgba(254, 240, 138, ${(0.84 * riftA).toFixed(3)})`;
        ctx.lineWidth = 15 * riftA;
        ctx.stroke();
        ctx.strokeStyle = `rgba(255, 255, 255, ${(0.98 * riftA).toFixed(3)})`;
        ctx.lineWidth = 5 * riftA;
        ctx.stroke();
        ctx.restore();
      }

      drawOrnateSword(ctx, "violet_thunder", curX, curY, minDim * 0.74, slashAng - Math.PI * 0.5, swordFade, "tip", 0.45);
    }

    if (t >= swordImpactT) {
      if (!state.burstFired) {
        state.burstFired = true;
        // Radial Nine-Heavens Violet-Gold Lightning Nova bursting from Thunder Sword cleave
        for (let b = 0; b < 6; b++) {
          const bAng = (b / 6) * Math.PI * 2 + Math.random() * 0.25;
          cb.spawnBolt(
            midX,
            stageY,
            midX + Math.cos(bAng) * diag * 0.45,
            stageY + Math.sin(bAng) * diag * 0.45,
            b % 2 === 0 ? "#fde047" : "#c084fc",
            4.8
          );
        }
        for (let k = 0; k < 58; k++) {
          const ang = Math.random() * Math.PI * 2;
          const spd = 150 + Math.random() * 480;
          cb.spawnMote(midX, stageY, Math.cos(ang) * spd, Math.sin(ang) * spd, k % 2 === 0 ? "#e9d5ff" : "#fde047", 3.2 + Math.random() * 4.5, 1.05, true);
        }
      }
      drawDualShockwaves(ctx, midX, stageY, diag * 0.64, t - swordImpactT, "#d8b4fe", "#fef08a");
      updateAndDrawShards(ctx, shatter, dt, t - swordImpactT, "rgba(216, 180, 254, 0.85)", 0.82);
      drawHeavenlySunbeams(ctx, midX, -40, height, t, "rgba(255, 250, 214, 0.34)", "rgba(253, 224, 71, 0.14)", easeOutCubic((t - swordImpactT) / 0.8) * 0.85, 7);
    }
  }

  // =========================================================================
  // REALM 10: PHI THĂNG TIÊN GIỚI — LONG PHƯỢNG PHI THĂNG & NAM THIÊN MÔN
  // =========================================================================
  else {
    const ascendP = easeOutQuint(t / 1.2);

    // IMPERIAL GOLDEN SOVEREIGN DRAGON soaring around Nam Thiên Môn
    const dragonBodyH = Math.max(54, Math.min(112, minDim * 0.14));
    const dHead = t * 0.82 - 0.44;
    const goldenDragon = drawMythicRealmDragon(ctx, {
      width,
      height,
      dpr,
      t,
      bodyHeightPx: dragonBodyH,
      palette: "gold",
      alpha: clamp01(t / 0.45),
      phaseOffset: 0,
      waveAmp: dragonBodyH * 0.25,
      samplePath: (u) => {
        const a = dHead - u * 2.25;
        return {
          x: midX + Math.cos(a) * Math.min(width * 0.379, minDim * 0.54),
          y: stageY + Math.sin(a) * Math.min(height * 0.235, minDim * .354),
          scale: (0.88 + 0.16 * Math.sin(a)) * (0.45 + 0.55 * ascendP),
        };
      },
    });

    // SEAMLESS WEBGL WING-WARPED IMPERIAL GOLDEN PHOENIX spreading its radiant wings in front of Nam Thiên Môn!
    const phP = easeInOutCubic(clamp01((t - 1.1) / 1.62));
    const px = midX + Math.sin(t * 1.05 + 0.4) * minDim * 0.036;
    const py = stageY + minDim * (.115 - .084 * phP) + Math.sin(t * 2.1) * 8;
    const wingspan = minDim * (.115 + .65 * phP);

    if (t >= 1.1) {
      drawFlappingMythicBird(ctx, {
        kind: "phoenix-gold",
        x: px,
        y: py,
        wingspanPx: wingspan,
        angleRad: Math.cos(t * 1.05 + 0.4) * 0.14,
        t,
        flapSpeed: 4.3,
        flapAmp: .93 - .29 * phP,
        alpha: clamp01((t - 1.1) / 0.51),
        glowColor: "rgba(253, 224, 71, 0.58)",
        trailColorA: "rgba(250, 204, 21, 0.78)",
        trailColorB: "rgba(255, 250, 220, 0.9)",
      });
    }

    if (goldenDragon && Math.random() < dt * 42) {
      cb.spawnMote(goldenDragon.headX, goldenDragon.headY, (Math.random() - 0.5) * 90, -(35 + Math.random() * 90), Math.random() < 0.6 ? "#fef08a" : "#fbcfe8", 3.2 + Math.random() * 4.5, 1.15, true);
    }
    if (t >= 1.6) {
      if (!state.burstFired) {
        state.burstFired = true;
        for (let k = 0; k < 60; k++) {
          const ang = Math.random() * Math.PI * 2;
          const spd = 130 + Math.random() * 480;
          cb.spawnMote(midX, stageY * 0.86, Math.cos(ang) * spd, Math.sin(ang) * spd, k % 2 === 0 ? "#fef08a" : "#fbcfe8", 3.4 + Math.random() * 4.8, 1.2, true);
        }
      }
      drawDualShockwaves(ctx, midX, stageY, diag * 0.62, t - 1.6, "#fde047", "#f9a8d4");

    }
    if (t >= 2.65) {
      drawDualShockwaves(ctx, px, py, diag * 0.58, t - 2.65, "#fef08a", "#f9a8d4");
    }
    updateAndDrawPetals(ctx, state.petals, width, height, dt, t, ascendP, "petal");
  }

  // Ambient rising 4-point celestial stardust tinted per realm
  if (Math.random() < dt * 24) {
    cb.spawnMote(
      midX + (Math.random() - 0.5) * width * 0.88,
      height + 10,
      (Math.random() - 0.5) * 38,
      -(55 + Math.random() * 125),
      Math.random() < 0.55 ? theme.accentHex : theme.secondaryHex,
      2.6 + Math.random() * 3.4,
      1.4 + Math.random() * 1.1,
      true
    );
  }

  // Crisp scene-cut transition flash when entering the new Realm!
  if (t < 0.46) {
    const flashA = Math.pow(1 - t / 0.46, 2.1) * 0.42;
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    const fGrad = ctx.createRadialGradient(midX, stageY, 10, midX, stageY, diag * 0.72);
    fGrad.addColorStop(0, `rgba(255, 255, 255, ${flashA.toFixed(3)})`);
    fGrad.addColorStop(0.42, theme.accentHex);
    fGrad.addColorStop(1, "rgba(255, 255, 255, 0)");
    ctx.globalAlpha = flashA;
    ctx.fillStyle = fGrad;
    ctx.fillRect(-36, -36, width + 72, height + 72);
    ctx.restore();
  }
}

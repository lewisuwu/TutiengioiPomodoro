import { getRealmBreakthroughTheme } from "@/lib/realmBreakthroughThemes";
import {
  drawFlappingMythicBird,
  drawMythicRealmDragon,
  drawRealmBackdropCinema,
} from "./mythicCreaturesRenderer";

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
  subSeed: number;
  stars: RealmStar[];
  petals: RealmLeafPetal[];
  meteors: RealmMeteor[];
  burstFired: boolean;
  secondBurstFired: boolean;
}

export interface RealmRenderCallbacks {
  drawImmortalSword: (
    ctx: CanvasRenderingContext2D,
    length: number,
    theme: "celestial" | "crimson",
    alpha: number,
    t: number
  ) => void;
  drawSacredLotusMandala: (
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    radius: number,
    bloom: number,
    t: number
  ) => void;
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

export function createRealmSceneState(
  majorIndex: number,
  targetRealmLevel: number,
  width: number,
  height: number
): RealmSceneState {
  const clampedMajor = Math.max(1, Math.min(10, Math.round(majorIndex || 1)));
  const subSeed = ((targetRealmLevel || 1) * 1.6180339) % 1;

  const stars: RealmStar[] = [];
  for (let i = 0; i < 120; i++) {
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
  const count = clampedMajor === 10 || clampedMajor === 3 || clampedMajor === 1 ? 38 : 28;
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
  for (let i = 0; i < 10; i++) {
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

  return {
    majorIndex: clampedMajor,
    subSeed,
    stars,
    petals,
    meteors,
    burstFired: false,
    secondBurstFired: false,
  };
}

/** Crisp sculpted luminous Flying Spirit Sword for Vạn Kiếm Quy Tông */
function drawFlyingSpiritSword(
  ctx: CanvasRenderingContext2D,
  len: number,
  bladeCore: string,
  bladeGlow: string,
  guardColor: string,
  alpha: number
) {
  if (alpha <= 0.02) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  const halfW = len * 0.056;
  const bladeLen = len * 0.75;
  const guardY = -bladeLen;
  const hiltLen = len * 0.22;

  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  ctx.fillStyle = bladeGlow;
  ctx.beginPath();
  ctx.moveTo(0, 7);
  ctx.lineTo(halfW * 2.2, -bladeLen * 0.24);
  ctx.lineTo(halfW * 1.4, guardY);
  ctx.lineTo(-halfW * 1.4, guardY);
  ctx.lineTo(-halfW * 2.2, -bladeLen * 0.24);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  ctx.fillStyle = bladeCore;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(halfW, -bladeLen * 0.18);
  ctx.lineTo(halfW * 0.72, guardY);
  ctx.lineTo(-halfW * 0.72, guardY);
  ctx.lineTo(-halfW, -bladeLen * 0.18);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = Math.max(1.1, halfW * 0.36);
  ctx.beginPath();
  ctx.moveTo(0, -3);
  ctx.lineTo(0, guardY + 3);
  ctx.stroke();

  ctx.fillStyle = guardColor;
  ctx.beginPath();
  ctx.moveTo(0, guardY + halfW * 1.15);
  ctx.lineTo(halfW * 2.8, guardY - halfW * 0.4);
  ctx.lineTo(0, guardY - halfW * 0.95);
  ctx.lineTo(-halfW * 2.8, guardY - halfW * 0.4);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = guardColor;
  ctx.lineWidth = Math.max(1.8, halfW * 0.65);
  ctx.beginPath();
  ctx.moveTo(0, guardY - halfW * 0.5);
  ctx.lineTo(0, guardY - hiltLen);
  ctx.stroke();

  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.arc(0, guardY - hiltLen, halfW * 0.58, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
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
      // Sculpted glowing phoenix/crane feather with pointed plume quill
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
  if (!shatter || dtImpact < 0) return;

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

  for (const s of shatter.shards) {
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
    ctx.scale(sx, sy);
    ctx.globalAlpha = fade;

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

/** Smooth 3D-like volumetric sunbeams sweeping down from upper sky */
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

/**
 * MASTER 60FPS CINEMA RENDERER FOR ALL 10 REALM BREAKTHROUGH SUCCESS STAGES!
 * Combines museum-grade painted realm worlds + articulated WebGL Dragons +
 * 3-piece animated flapping Phoenixes & Immortal Cranes + volumetric god rays & 3.6-4.0s choreography!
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
  const stageY = midY * 0.94;
  const subAngleOffset = state.subSeed * Math.PI * 2;

  // =========================================================================
  // 0. FALLBACK DEEP GRADIENT + BESPOKE PAINTED REALM CINEMA BACKDROP
  // =========================================================================
  const skyGrad = ctx.createRadialGradient(midX, stageY, 12, midX, midY, Math.max(width, height) * 0.82);
  skyGrad.addColorStop(0, theme.bgCenterRgba);
  skyGrad.addColorStop(0.55, theme.bgMidRgba);
  skyGrad.addColorStop(1, theme.bgEdgeRgba);
  ctx.fillStyle = skyGrad;
  ctx.fillRect(-36, -36, width + 72, height + 72);

  const zoomMode: "in" | "out" | "panUp" =
    major === 1 || major === 2 || major === 10
      ? "panUp"
      : major === 3 || major === 6 || major === 9
        ? "out"
        : "in";

  drawRealmBackdropCinema(
    ctx,
    major,
    width,
    height,
    t,
    zoomMode,
    theme.accentHex,
    theme.secondaryHex
  );

  // =========================================================================
  // REALM 1: LUYỆN KHÍ KỲ — THANH LONG TỤ LINH (Emerald Azure Dragon Soaring!)
  // =========================================================================
  if (major === 1) {
    const enterP = easeOutQuint(t / 1.1);
    drawHeavenlySunbeams(
      ctx,
      width * 0.34,
      -40,
      height,
      t,
      "rgba(167, 243, 208, 0.34)",
      "rgba(52, 211, 153, 0.12)",
      0.75 * enterP,
      6
    );

    // Rotating Emerald Spirit Gathering Array over the misty valley
    drawDaoSealRing(ctx, midX, stageY, minDim * 0.35 * enterP, t * 0.42 + subAngleOffset, "#6ee7b7", "#67e8f9", 0.52, 12);
    drawDaoSealRing(ctx, midX, stageY, minDim * 0.24 * enterP, -t * 0.65, "#34d399", "#a7f3d0", 0.38, 8);

    // Colossal Articulated Emerald-Cyan AZURE DRAGON (Thanh Long) soaring gracefully in a sweeping infinity S-path!
    const dragonAlpha = clamp01(t / 0.55);
    const orbitHead = t * 0.88 - 0.6;
    const rx = width * 0.36;
    const ry = height * 0.24;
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
        // Graceful figure-8 / soaring mountain dragon path
        const x = midX + Math.sin(s) * rx;
        const y = stageY + Math.sin(s * 2) * ry * 0.58 - Math.cos(s) * ry * 0.36;
        const depth = 0.88 + 0.18 * Math.cos(s);
        return { x, y, scale: depth * (0.5 + 0.5 * enterP) };
      },
    });

    // Emerald spirit sparkle trail off the dragon's head & tail
    if (dragonPos && Math.random() < dt * 34) {
      cb.spawnMote(
        dragonPos.headX + (Math.random() - 0.5) * 28,
        dragonPos.headY + (Math.random() - 0.5) * 28,
        (Math.random() - 0.5) * 65,
        -(30 + Math.random() * 80),
        Math.random() < 0.5 ? "#6ee7b7" : "#a5f3fc",
        2.8 + Math.random() * 3.8,
        0.95 + Math.random() * 0.6,
        true
      );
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
  // REALM 2: TRÚC CƠ KỲ — BẠCH HẠC NGỌC ĐÀI (5 Flapping White Immortal Cranes!)
  // =========================================================================
  else if (major === 2) {
    const enterP = easeOutQuint(t / 1.0);

    // Ascending Turquoise-Gold Heavenly Foundation Pillar rising from the Jade Altar
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    const pillarW = Math.min(width * 0.28, 300);
    const pGrad = ctx.createLinearGradient(midX - pillarW * 0.5, 0, midX + pillarW * 0.5, 0);
    pGrad.addColorStop(0, "rgba(34, 211, 238, 0)");
    pGrad.addColorStop(0.32, `rgba(103, 232, 249, ${(0.18 * enterP).toFixed(3)})`);
    pGrad.addColorStop(0.5, `rgba(254, 249, 195, ${(0.32 * enterP).toFixed(3)})`);
    pGrad.addColorStop(0.68, `rgba(94, 234, 212, ${(0.18 * enterP).toFixed(3)})`);
    pGrad.addColorStop(1, "rgba(94, 234, 212, 0)");
    ctx.fillStyle = pGrad;
    ctx.fillRect(midX - pillarW * 0.5, 0, pillarW, height);

    // 4 Ascending 3D Perspective Jade Rune Rings rising up the Altar Pillar
    for (let rIdx = 0; rIdx < 4; rIdx++) {
      const cyc = (t * 0.44 + rIdx * 0.25) % 1;
      const ryPos = height * 0.72 - cyc * height * 0.62;
      const rx = pillarW * (0.48 + Math.sin(cyc * Math.PI) * 0.42);
      const ra = Math.sin(cyc * Math.PI) * 0.68 * enterP;
      ctx.strokeStyle = rIdx % 2 === 0 ? `rgba(165, 243, 252, ${ra.toFixed(3)})` : `rgba(253, 230, 138, ${ra.toFixed(3)})`;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.ellipse(midX, ryPos, rx, rx * 0.24, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();

    // 4 Companion Immortal White Cranes gliding in graceful outer formation arcs
    const wingFlock = [
      { radX: width * 0.36, radY: height * 0.2, spd: 0.72, ph: 0.2, size: minDim * 0.22 },
      { radX: width * 0.41, radY: height * 0.25, spd: 0.64, ph: 1.9, size: minDim * 0.19 },
      { radX: width * 0.32, radY: height * 0.18, spd: -0.68, ph: 3.4, size: minDim * 0.21 },
      { radX: width * 0.39, radY: height * 0.23, spd: -0.58, ph: 5.0, size: minDim * 0.18 },
    ];
    for (let i = 0; i < wingFlock.length; i++) {
      const cr = wingFlock[i];
      const a = t * cr.spd + cr.ph + subAngleOffset;
      const cx = midX + Math.cos(a) * cr.radX;
      const cy = stageY * 0.88 + Math.sin(a) * cr.radY;
      // Tangent heading angle (0 = UP, +PI/2 = RIGHT)
      const vx = -Math.sin(a) * cr.radX * cr.spd;
      const vy = Math.cos(a) * cr.radY * cr.spd;
      const heading = Math.atan2(vy, vx) + Math.PI * 0.5;
      drawFlappingMythicBird(ctx, {
        kind: "crane-jade",
        x: cx,
        y: cy,
        wingspanPx: cr.size * (0.85 + 0.15 * Math.sin(a)),
        angleRad: heading,
        t,
        flapSpeed: 5.4,
        flapPhaseOffset: i * 1.4,
        flapAmp: 0.95,
        alpha: 0.88 * enterP,
        glowColor: "rgba(103, 232, 249, 0.38)",
        trailColorA: "rgba(94, 234, 212, 0.55)",
        trailColorB: "rgba(254, 240, 138, 0.65)",
      });
    }

    // HERO IMMORTAL WHITE CRANE swooping up through the heart of the Jade Altar & spreading its wings!
    const heroP = easeOutQuint(t / 1.8);
    const heroX = midX + Math.sin(t * 1.15) * width * 0.08;
    const heroY = height * 0.82 - heroP * height * 0.38 + Math.sin(t * 2.1) * 14;
    const heroTilt = Math.cos(t * 1.15) * 0.14;
    drawFlappingMythicBird(ctx, {
      kind: "crane-jade",
      x: heroX,
      y: heroY,
      wingspanPx: Math.min(width * 0.64, minDim * 0.78) * (0.45 + 0.55 * heroP),
      angleRad: heroTilt,
      t,
      flapSpeed: 4.5,
      flapAmp: t < 2.2 ? 1.05 : 0.62,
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
  // REALM 3: KẾT ĐAN KỲ — PHƯỢNG HOÀNG NIẾT BÀN (COLOSSAL FIRE PHOENIX SPREADING WINGS!)
  // =========================================================================
  else if (major === 3) {
    const igniteT = 0.55;
    const riseP = easeOutQuint(clamp01(t / 1.65));

    // Rotating Golden Alchemy Dao Seal behind the Golden Core Sun
    drawDaoSealRing(ctx, midX, stageY * 0.94, minDim * 0.36 * riseP, t * 0.48 + subAngleOffset, "#fde047", "#fb923c", 0.68, 12);
    drawDaoSealRing(ctx, midX, stageY * 0.94, minDim * 0.26 * riseP, -t * 0.72, "#fbbf24", "#fb7185", 0.48, 9);

    // 9 Orbiting Cửu Chuyển Alchemy Fire Orbs circling the Golden Core
    ctx.save();
    ctx.translate(midX, stageY * 0.94);
    ctx.globalCompositeOperation = "lighter";
    const orbRx = minDim * 0.38 * riseP;
    const orbRy = orbRx * 0.38;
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

    // COLOSSAL IMPERIAL FIRE PHOENIX (Chu Tước Phượng Hoàng Tung Cánh!)
    // Act 1 (0..1.5s): Rockets upward out of the molten Golden Core spreading wings wide!
    // Act 2 (1.5..4.0s): Hovers & glides majestically across center beating enormous golden-flame wings!
    const spreadScale = 0.32 + 0.68 * easeOutQuint(clamp01(t / 1.45));
    const phoenixX = midX + Math.sin(t * 1.1) * width * 0.055;
    const phoenixY = height * 0.86 - riseP * height * 0.41 + Math.sin(t * 2.4) * 12;
    const phoenixTilt = Math.cos(t * 1.1) * 0.09;
    const wingspan = Math.min(width * 0.88, minDim * 1.06) * spreadScale;

    drawFlappingMythicBird(ctx, {
      kind: "phoenix-fire",
      x: phoenixX,
      y: phoenixY,
      wingspanPx: wingspan,
      angleRad: phoenixTilt,
      t,
      flapSpeed: 4.8,
      flapAmp: t < 2.4 ? 1.15 : 0.72,
      alpha: clamp01(t / 0.35),
      glowColor: "rgba(255, 148, 42, 0.58)",
      trailColorA: "rgba(249, 115, 22, 0.72)",
      trailColorB: "rgba(254, 240, 138, 0.85)",
    });

    // Continuous fiery sparks shedding off the phoenix wings
    if (Math.random() < dt * 42) {
      const side = (Math.random() - 0.5) * wingspan * 0.82;
      cb.spawnMote(
        phoenixX + side,
        phoenixY + (Math.random() - 0.5) * 45,
        side * 0.35 + (Math.random() - 0.5) * 70,
        -(45 + Math.random() * 110),
        Math.random() < 0.5 ? "#fde047" : "#fb923c",
        2.8 + Math.random() * 4.5,
        0.85 + Math.random() * 0.7,
        true
      );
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

    // Second fiery wing-beat shockwave pulse at t = 1.85s for dramatic 3.8s pacing!
    if (t >= 1.85) {
      drawDualShockwaves(ctx, phoenixX, phoenixY, diag * 0.54, t - 1.85, "#fed7aa", "#fbbf24");
    }

    updateAndDrawPetals(ctx, state.petals, width, height, dt, t, riseP, "feather");
  }

  // =========================================================================
  // REALM 4: NGUYÊN ANH KỲ — VẠN KIẾM QUY TÔNG & BĂNG PHƯỢNG HỘ KIẾM
  // =========================================================================
  else if (major === 4) {
    const slashImpactT = 0.34;
    const arrayP = easeOutQuint(clamp01((t - 0.15) / 1.1));
    const outerR = minDim * 0.38 * arrayP;
    const innerR = minDim * 0.22 * arrayP;

    // 1. Master Celestial Immortal Sword Cleaving Diagonally (0 -> 1.45s) shattering the Golden Core!
    if (t < 1.55) {
      const slashP = clamp01(t / 0.36);
      const easeSlash = easeOutQuint(slashP);
      const swordFade = t < 0.78 ? 1 : 1 - clamp01((t - 0.78) / 0.77);
      const diagLen = diag * 0.64;
      const slashAng = Math.PI * 0.72;
      const sx = midX - Math.cos(slashAng) * diagLen * 0.56;
      const sy = stageY - Math.sin(slashAng) * diagLen * 0.56;
      const ex = midX + Math.cos(slashAng) * diagLen * 0.42;
      const ey = stageY + Math.sin(slashAng) * diagLen * 0.42;
      const curX = sx + (ex - sx) * easeSlash;
      const curY = sy + (ey - sy) * easeSlash;

      if (t >= 0.08) {
        const riftA = (1 - clamp01((t - 0.42) / 1.05)) * clamp01((t - 0.08) / 0.14);
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        ctx.lineCap = "round";
        ctx.strokeStyle = `rgba(56, 189, 248, ${(0.58 * riftA).toFixed(3)})`;
        ctx.lineWidth = 36 * riftA;
        ctx.beginPath();
        ctx.moveTo(midX - Math.cos(slashAng) * diagLen * 0.85, stageY - Math.sin(slashAng) * diagLen * 0.85);
        ctx.lineTo(midX + Math.cos(slashAng) * diagLen * 0.85, stageY + Math.sin(slashAng) * diagLen * 0.85);
        ctx.stroke();
        ctx.strokeStyle = `rgba(255, 255, 255, ${(0.96 * riftA).toFixed(3)})`;
        ctx.lineWidth = 5 * riftA;
        ctx.stroke();
        ctx.restore();
      }

      ctx.save();
      ctx.translate(curX, curY);
      ctx.rotate(slashAng - Math.PI * 0.5);
      cb.drawImmortalSword(ctx, minDim * 0.56, "celestial", swordFade, t);
      ctx.restore();
    }

    // 2. Grand 36-Sword Immortal Halo Armada rotating majestically!
    drawDaoSealRing(ctx, midX, stageY * 0.92, outerR * 1.04, t * 0.38, "#7dd3fc", "#c4b5fd", 0.62 * arrayP, 16);
    drawDaoSealRing(ctx, midX, stageY * 0.92, innerR * 1.05, -t * 0.62, "#bae6fd", "#e9d5ff", 0.45 * arrayP, 12);

    const outerSwords = 24;
    for (let i = 0; i < outerSwords; i++) {
      const a = (i / outerSwords) * Math.PI * 2 + t * 0.55 + subAngleOffset;
      const surge = t > 1.85 && t < 3.4 ? Math.sin(clamp01((t - 1.85) / 1.55) * Math.PI) * minDim * 0.08 : 0;
      const sx = midX + Math.cos(a) * (outerR + surge);
      const sy = stageY * 0.92 + Math.sin(a) * (outerR + surge);
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(a - Math.PI * 0.5);
      drawFlyingSpiritSword(
        ctx,
        minDim * 0.16,
        i % 2 === 0 ? "#e0f2fe" : "#f3e8ff",
        i % 2 === 0 ? "rgba(56, 189, 248, 0.36)" : "rgba(167, 139, 250, 0.36)",
        "#bae6fd",
        0.92 * arrayP
      );
      ctx.restore();
    }

    const innerSwords = 12;
    for (let i = 0; i < innerSwords; i++) {
      const a = (i / innerSwords) * Math.PI * 2 - t * 1.1;
      const sx = midX + Math.cos(a) * innerR;
      const sy = stageY * 0.92 + Math.sin(a) * innerR;
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(a + Math.PI);
      drawFlyingSpiritSword(ctx, minDim * 0.11, "#ffffff", "rgba(125, 211, 252, 0.45)", "#ddd6fe", 0.95 * arrayP);
      ctx.restore();
    }

    // 3. Radiant Sapphire Frost Sword Phoenix (Băng Loan Kiếm Linh) swooping out of the Sword Array (0.7s -> 4s)!
    if (t >= 0.55) {
      const birdP = easeOutQuint(clamp01((t - 0.55) / 1.5));
      const bx = midX + Math.sin((t - 0.55) * 1.2) * width * 0.12;
      const by = height * 0.72 - birdP * height * 0.28 + Math.cos(t * 2.1) * 12;
      drawFlappingMythicBird(ctx, {
        kind: "phoenix-frost",
        x: bx,
        y: by,
        wingspanPx: Math.min(width * 0.74, minDim * 0.88) * (0.4 + 0.6 * birdP),
        angleRad: Math.cos((t - 0.55) * 1.2) * 0.14,
        t,
        flapSpeed: 4.9,
        flapAmp: 0.95,
        alpha: clamp01((t - 0.55) / 0.45),
        glowColor: "rgba(56, 189, 248, 0.52)",
        trailColorA: "rgba(56, 189, 248, 0.72)",
        trailColorB: "rgba(196, 181, 253, 0.82)",
      });
    }

    if (t >= slashImpactT) {
      if (!state.burstFired) {
        state.burstFired = true;
        for (let k = 0; k < 52; k++) {
          const ang = Math.random() * Math.PI * 2;
          const spd = 130 + Math.random() * 460;
          cb.spawnMote(midX, stageY, Math.cos(ang) * spd, Math.sin(ang) * spd, k % 2 === 0 ? "#7dd3fc" : "#d8b4fe", 3 + Math.random() * 4.5, 1.0, true);
        }
      }
      drawDualShockwaves(ctx, midX, stageY, diag * 0.58, t - slashImpactT, "#7dd3fc", "#c4b5fd");
      updateAndDrawShards(ctx, shatter, dt, t - slashImpactT, "rgba(125, 211, 252, 0.82)", 0.65);
    }

    updateAndDrawPetals(ctx, state.petals, width, height, dt, t, arrayP, "feather");
  }

  // =========================================================================
  // REALM 5: HÓA THẦN KỲ — THÁI CỰC SONG LONG (Twin Golden & Violet Dragons!)
  // =========================================================================
  else if (major === 5) {
    const unfold = easeOutQuint(t / 1.15);
    const taijiR = minDim * 0.25 * unfold;

    // Expanding Golden-Violet Dao Law ripples across the celestial palaces
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    for (let w = 0; w < 4; w++) {
      const wp = (t * 0.38 + w * 0.25) % 1;
      const wr = taijiR * 0.9 + wp * diag * 0.48;
      const wa = (1 - wp) * 0.34 * unfold;
      ctx.strokeStyle = w % 2 === 0 ? `rgba(192, 132, 252, ${wa.toFixed(3)})` : `rgba(253, 224, 71, ${wa.toFixed(3)})`;
      ctx.lineWidth = 2.4 * (1 - wp) + 0.6;
      ctx.beginPath();
      ctx.arc(midX, stageY * 0.94, wr, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();

    drawDaoSealRing(ctx, midX, stageY * 0.94, taijiR * 1.48, -t * 0.34, "#d8b4fe", "#fde047", 0.64 * unfold, 8);
    drawDaoSealRing(ctx, midX, stageY * 0.94, taijiR * 1.78, t * 0.2, "#a855f7", "#fef08a", 0.42 * unfold, 16);

    // Translucent Luminous Celestial Taiji Emblem rotating gracefully behind the Twin Dragons
    if (taijiR > 6) {
      ctx.save();
      ctx.translate(midX, stageY * 0.94);
      ctx.rotate(t * 0.48 + subAngleOffset);
      ctx.globalAlpha = 0.72 * unfold;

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

      ctx.strokeStyle = "rgba(254, 240, 138, 0.9)";
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(0, 0, taijiR, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // TWIN ARTICULATED SOVEREIGN DRAGONS (Dương Kim Long & Âm Tử Long) chasing each other around the Taiji!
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
        return {
          x: midX + Math.cos(a) * orbitRx,
          y: stageY * 0.94 + Math.sin(a) * orbitRy,
          scale: (0.88 + 0.16 * Math.sin(a)) * (0.45 + 0.55 * unfold),
        };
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
        return {
          x: midX + Math.cos(a) * orbitRx,
          y: stageY * 0.94 + Math.sin(a) * orbitRy,
          scale: (0.88 + 0.16 * Math.sin(a)) * (0.45 + 0.55 * unfold),
        };
      },
    });

    if (goldDragon && violetDragon && Math.random() < dt * 36) {
      const pick = Math.random() < 0.5 ? goldDragon : violetDragon;
      cb.spawnMote(
        pick.headX,
        pick.headY,
        (Math.random() - 0.5) * 65,
        (Math.random() - 0.5) * 65,
        pick === goldDragon ? "#fef08a" : "#e9d5ff",
        3 + Math.random() * 3.8,
        0.9,
        true
      );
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
  // REALM 6: LUYỆN HƯ KỲ — NGŨ SẮC LINH PHƯỢNG PHÁ HƯ KHÔNG!
  // =========================================================================
  else if (major === 6) {
    const riftT = 0.52;
    const elemColors = ["#fde047", "#34d399", "#38bdf8", "#f472b6", "#c084fc"];
    const converge = easeInOutCubic(clamp01(t / riftT));
    const orbitR =
      t < riftT
        ? minDim * 0.42 * (1 - converge * 0.88)
        : minDim * 0.36 * easeOutQuint((t - riftT) / 1.1);

    // 5-Element Orbs racing inward to shatter the Void, then orbiting as prismatic halos!
    ctx.save();
    ctx.translate(midX, stageY * 0.92);
    ctx.globalCompositeOperation = "lighter";
    for (let i = 0; i < 5; i++) {
      const tilt = (i / 5) * Math.PI + subAngleOffset * 0.4;
      const a = (i / 5) * Math.PI * 2 + t * 2.25;
      ctx.save();
      ctx.rotate(tilt);
      ctx.strokeStyle = elemColors[i];
      ctx.globalAlpha = 0.42;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.ellipse(0, 0, Math.max(8, orbitR), Math.max(4, orbitR * 0.44), 0, 0, Math.PI * 2);
      ctx.stroke();

      const ox = Math.cos(a) * orbitR;
      const oy = Math.sin(a) * orbitR * 0.44;
      const og = ctx.createRadialGradient(ox, oy, 1, ox, oy, 20);
      og.addColorStop(0, "#ffffff");
      og.addColorStop(0.4, elemColors[i]);
      og.addColorStop(1, "rgba(255,255,255,0)");
      ctx.globalAlpha = 1;
      ctx.fillStyle = og;
      ctx.beginPath();
      ctx.arc(ox, oy, 20, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();

    // FIVE-COLOR PRISMATIC CELESTIAL PHOENIX (Ngũ Sắc Linh Phượng) bursting straight out of the Dimensional Void Rift!
    if (t >= riftT - 0.1) {
      const burstP = easeOutQuint(clamp01((t - (riftT - 0.1)) / 1.4));
      const px = midX + Math.sin(t * 1.25) * width * 0.065;
      const py = stageY * 0.96 - burstP * height * 0.06 + Math.cos(t * 2.3) * 11;
      const wingW = Math.min(width * 0.86, minDim * 1.02) * (0.28 + 0.72 * burstP);

      drawFlappingMythicBird(ctx, {
        kind: "phoenix-prism",
        x: px,
        y: py,
        wingspanPx: wingW,
        angleRad: Math.cos(t * 1.25) * 0.1,
        t,
        flapSpeed: 5.0,
        flapAmp: t < 2.5 ? 1.15 : 0.72,
        alpha: clamp01((t - (riftT - 0.1)) / 0.35),
        glowColor: "rgba(167, 139, 250, 0.54)",
        trailColorA: "rgba(56, 189, 248, 0.72)",
        trailColorB: "rgba(244, 114, 182, 0.78)",
      });

      if (Math.random() < dt * 40) {
        cb.spawnMote(
          px + (Math.random() - 0.5) * wingW * 0.75,
          py + (Math.random() - 0.5) * 50,
          (Math.random() - 0.5) * 120,
          -(40 + Math.random() * 110),
          elemColors[Math.floor(Math.random() * 5)],
          3 + Math.random() * 4.5,
          0.95,
          true
        );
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
  // REALM 7: HỢP THỂ KỲ — NHẬT NGUYỆT SONG PHƯỢNG (Golden Sun Phoenix + Ice Moon Phoenix!)
  // =========================================================================
  else if (major === 7) {
    const convergeT = 1.45;
    const enterP = easeOutQuint(t / 1.25);

    // Radiant Solar-Lunar Eclipse Halo uniting the Sun & Moon skies in the center
    drawDaoSealRing(ctx, midX, stageY * 0.9, minDim * 0.34 * enterP, t * 0.34, "#fb923c", "#38bdf8", 0.58, 12);

    // Twin Swooping Intertwined Arcs:
    // Left -> Center -> Orbit: Imperial Fire Sun Phoenix (Kim Ô Hỏa Phượng)
    // Right -> Center -> Orbit: Sapphire Ice Moon Phoenix (Băng Loan Nguyệt Phượng)
    const danceAng = t * 1.05 - 0.55;
    const spreadRx = width * (0.34 - 0.11 * easeOutCubic(t / 2.2));
    const spreadRy = height * 0.16;

    const sunX = midX - Math.cos(danceAng) * spreadRx;
    const sunY = stageY * 0.88 - Math.sin(danceAng) * spreadRy;
    const sunVx = Math.sin(danceAng) * spreadRx * 1.05;
    const sunVy = -Math.cos(danceAng) * spreadRy * 1.05;
    const sunHeading = Math.atan2(sunVy, sunVx) + Math.PI * 0.5;

    const moonX = midX + Math.cos(danceAng) * spreadRx;
    const moonY = stageY * 0.88 + Math.sin(danceAng) * spreadRy;
    const moonVx = -Math.sin(danceAng) * spreadRx * 1.05;
    const moonVy = Math.cos(danceAng) * spreadRy * 1.05;
    const moonHeading = Math.atan2(moonVy, moonVx) + Math.PI * 0.5;

    const twinWingW = Math.min(width * 0.46, minDim * 0.58) * (0.55 + 0.45 * enterP);

    drawFlappingMythicBird(ctx, {
      kind: "phoenix-fire",
      x: sunX,
      y: sunY,
      wingspanPx: twinWingW,
      angleRad: sunHeading,
      t,
      flapSpeed: 5.2,
      flapPhaseOffset: 0,
      flapAmp: 1.05,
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
      flapSpeed: 5.2,
      flapPhaseOffset: Math.PI,
      flapAmp: 1.05,
      alpha: clamp01(t / 0.4),
      glowColor: "rgba(56, 189, 248, 0.56)",
      trailColorA: "rgba(56, 189, 248, 0.78)",
      trailColorB: "rgba(224, 242, 254, 0.86)",
    });

    if (Math.random() < dt * 38) {
      const fire = Math.random() < 0.5;
      cb.spawnMote(
        fire ? sunX : moonX,
        fire ? sunY : moonY,
        (Math.random() - 0.5) * 90,
        (Math.random() - 0.5) * 90,
        fire ? "#fde047" : "#7dd3fc",
        3 + Math.random() * 4,
        1.0,
        true
      );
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
  // REALM 8: ĐẠI THỪA KỲ — TINH HÀ THẦN LONG (Colossal Astral Galaxy Dragon!)
  // =========================================================================
  else if (major === 8) {
    const expand = easeOutQuint(t / 1.1);
    const starColors = ["#e0e7ff", "#93c5fd", "#fef08a", "#f0abfc"];

    // Swirling Starlight Constellations & Diagonal Shooting Meteors
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    for (let i = 0; i < 72; i++) {
      const st = state.stars[i];
      const armOffset = (st.arm / 4) * Math.PI * 2;
      const swirlA = armOffset + st.dist * 3.1 + t * st.speed + subAngleOffset;
      const sx = midX + Math.cos(swirlA) * st.dist * diag * 0.45 * expand;
      const sy = stageY + Math.sin(swirlA) * st.dist * diag * 0.28 * expand;
      const tw = 0.35 + 0.65 * Math.abs(Math.sin(t * 2.8 + st.phase));
      cb.drawFourPointStar(ctx, sx, sy, st.size * 1.45, t * 0.7 + st.phase, starColors[st.colorIdx], tw * 0.85);
    }

    // 3 Tilted 3D Golden-Sapphire Celestial Astrolabe Rings (Thiên Đạo Luân)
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

    // Radiant Shooting Meteors streaking across the Star River
    for (const m of state.meteors) {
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
      ctx.lineWidth = 2.8;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(hx, hy);
      ctx.lineTo(tx, ty);
      ctx.stroke();
    }
    ctx.restore();

    // COLOSSAL STARLIGHT ASTRAL DRAGON (Tinh Hà Thần Long) weaving across the Milky Way & Jade Bridge!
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
        const x = midX + Math.sin(s) * width * 0.38;
        const y = stageY * 0.9 + Math.cos(s * 1.5) * height * 0.22;
        return { x, y, scale: (0.86 + 0.2 * Math.cos(s)) * (0.45 + 0.55 * expand) };
      },
    });

    if (astralDragon && Math.random() < dt * 38) {
      cb.spawnMote(
        astralDragon.headX + (Math.random() - 0.5) * 30,
        astralDragon.headY + (Math.random() - 0.5) * 30,
        (Math.random() - 0.5) * 80,
        (Math.random() - 0.5) * 80,
        Math.random() < 0.5 ? "#fef08a" : "#c7d2fe",
        3 + Math.random() * 4.2,
        1.1,
        true
      );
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
  // REALM 9: ĐỘ KIẾP KỲ — CỬU THIÊN LÔI LONG & TRẢM THIÊN LÔI KIẾM!
  // =========================================================================
  else if (major === 9) {
    const swordStartT = 1.45;
    const swordImpactT = 1.72;
    const enterP = easeOutQuint(t / 1.0);

    // 1. Nine-Heavens Sovereign Violet-Gold THUNDER DRAGON spiraling through the lightning storm!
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
        const rx = width * 0.36;
        const ry = height * 0.22;
        return {
          x: midX + Math.cos(s) * rx,
          y: stageY * 0.88 + Math.sin(s * 2) * ry * 0.65,
          scale: (0.88 + 0.18 * Math.sin(s)) * (0.45 + 0.55 * enterP),
        };
      },
    });

    // Live crackling purple & gold heavenly lightning arcing around the Thunder Dragon!
    if (Math.random() < dt * (t < swordImpactT ? 10 : 5.5)) {
      const a1 = Math.random() * Math.PI * 2;
      const r1 = minDim * (0.3 + Math.random() * 0.28);
      const x1 = thunderDragon ? thunderDragon.headX : midX + Math.cos(a1) * r1;
      const y1 = thunderDragon ? thunderDragon.headY : stageY + Math.sin(a1) * r1;
      const x2 = midX + (Math.random() - 0.5) * width * 0.72;
      const y2 = stageY + (Math.random() - 0.5) * height * 0.55;
      cb.spawnBolt(x1, y1, x2, y2, Math.random() < 0.55 ? "#d8b4fe" : "#fde047", 2.9);
    }

    drawDaoSealRing(ctx, midX, stageY * 0.9, minDim * 0.35 * enterP, t * 0.62, "#d8b4fe", "#fef08a", 0.62, 12);

    // 2. Act II Climax (1.45s -> 3.0s): Colossal CELESTIAL THUNDER SWORD cleaves diagonally & shatters the storm!
    if (t >= swordStartT && t < swordStartT + 1.65) {
      const st = t - swordStartT;
      const slashP = clamp01(st / 0.34);
      const easeSlash = easeOutQuint(slashP);
      const swordFade = st < 0.82 ? 1 : 1 - clamp01((st - 0.82) / 0.82);
      const diagLen = diag * 0.64;
      const slashAng = Math.PI * 0.72;
      const sx = midX - Math.cos(slashAng) * diagLen * 0.56;
      const sy = stageY - Math.sin(slashAng) * diagLen * 0.56;
      const ex = midX + Math.cos(slashAng) * diagLen * 0.42;
      const ey = stageY + Math.sin(slashAng) * diagLen * 0.42;
      const curX = sx + (ex - sx) * easeSlash;
      const curY = sy + (ey - sy) * easeSlash;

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

      ctx.save();
      ctx.translate(curX, curY);
      ctx.rotate(slashAng - Math.PI * 0.5);
      cb.drawImmortalSword(ctx, minDim * 0.6, "celestial", swordFade, t);
      ctx.restore();
    }

    if (t >= swordImpactT) {
      if (!state.burstFired) {
        state.burstFired = true;
        for (let k = 0; k < 58; k++) {
          const ang = Math.random() * Math.PI * 2;
          const spd = 150 + Math.random() * 480;
          cb.spawnMote(midX, stageY, Math.cos(ang) * spd, Math.sin(ang) * spd, k % 2 === 0 ? "#e9d5ff" : "#fde047", 3.2 + Math.random() * 4.5, 1.05, true);
        }
      }
      drawDualShockwaves(ctx, midX, stageY, diag * 0.64, t - swordImpactT, "#d8b4fe", "#fef08a");
      updateAndDrawShards(ctx, shatter, dt, t - swordImpactT, "rgba(216, 180, 254, 0.85)", 0.82);

      // Golden heavenly sunlight flooding through the broken storm!
      drawHeavenlySunbeams(
        ctx,
        midX,
        -40,
        height,
        t,
        "rgba(255, 250, 214, 0.34)",
        "rgba(253, 224, 71, 0.14)",
        easeOutCubic((t - swordImpactT) / 0.8) * 0.85,
        7
      );
    }
  }

  // =========================================================================
  // REALM 10: PHI THĂNG TIÊN GIỚI — LONG PHƯỢNG TRÌNH TƯỜNG · NAM THIÊN MÔN ĐẠI KHAI!
  // GRAND FINALE: Imperial Golden Dragon + Imperial Golden Phoenix + Nam Thiên Môn + Golden Lotus!
  // =========================================================================
  else {
    const ascendP = easeOutQuint(t / 1.2);

    // 1. Blinding Imperial Golden Sunbeams pouring through Nam Thiên Môn!
    drawHeavenlySunbeams(
      ctx,
      midX,
      -40,
      height,
      t,
      "rgba(255, 252, 224, 0.38)",
      "rgba(253, 224, 71, 0.14)",
      0.92 * ascendP,
      9
    );

    // 2. Blooming Colossal Rotating 12-Petal Sacred Golden Lotus Mandala
    cb.drawSacredLotusMandala(ctx, midX, stageY * 0.88, minDim * 0.36, ascendP * 0.82, t);

    // 3. IMPERIAL GOLDEN SOVEREIGN DRAGON (Hoàng Kim Chân Long) soaring from bottom-left around Nam Thiên Môn!
    const dragonBodyH = Math.max(54, Math.min(112, minDim * 0.14));
    const dHead = t * 0.96 - 0.55;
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
        const x = midX + Math.cos(a) * width * 0.37;
        const y = stageY * 0.86 + Math.sin(a) * height * 0.24;
        return { x, y, scale: (0.88 + 0.16 * Math.sin(a)) * (0.45 + 0.55 * ascendP) };
      },
    });

    // 4. IMPERIAL GOLDEN PHOENIX (Hoàng Kim Thánh Phượng) spreading its huge golden wings right across the Heavenly Gate!
    const phP = easeOutQuint(clamp01((t - 0.22) / 1.55));
    const px = midX + Math.sin(t * 1.05 + 0.4) * width * 0.14;
    const py = height * 0.78 - phP * height * 0.35 + Math.sin(t * 2.1) * 12;
    const wingspan = Math.min(width * 0.8, minDim * 0.96) * (0.35 + 0.65 * phP);

    if (t >= 0.2) {
      drawFlappingMythicBird(ctx, {
        kind: "phoenix-gold",
        x: px,
        y: py,
        wingspanPx: wingspan,
        angleRad: Math.cos(t * 1.05 + 0.4) * 0.14,
        t,
        flapSpeed: 4.5,
        flapAmp: t < 2.6 ? 1.12 : 0.68,
        alpha: clamp01((t - 0.2) / 0.42),
        glowColor: "rgba(253, 224, 71, 0.58)",
        trailColorA: "rgba(250, 204, 21, 0.78)",
        trailColorB: "rgba(255, 250, 220, 0.9)",
      });
    }

    if (goldenDragon && Math.random() < dt * 42) {
      cb.spawnMote(
        goldenDragon.headX,
        goldenDragon.headY,
        (Math.random() - 0.5) * 90,
        -(35 + Math.random() * 90),
        Math.random() < 0.6 ? "#fef08a" : "#fbcfe8",
        3.2 + Math.random() * 4.5,
        1.15,
        true
      );
    }

    if (t >= 0.35) {
      if (!state.burstFired) {
        state.burstFired = true;
        for (let k = 0; k < 60; k++) {
          const ang = Math.random() * Math.PI * 2;
          const spd = 130 + Math.random() * 480;
          cb.spawnMote(midX, stageY * 0.86, Math.cos(ang) * spd, Math.sin(ang) * spd, k % 2 === 0 ? "#fef08a" : "#fbcfe8", 3.4 + Math.random() * 4.8, 1.2, true);
        }
      }
      drawDualShockwaves(ctx, midX, stageY * 0.86, diag * 0.62, t - 0.35, "#fde047", "#f9a8d4");
      updateAndDrawShards(ctx, shatter, dt, t - 0.35, "rgba(254, 240, 138, 0.8)", 0.62);
    }

    if (t >= 1.95) {
      drawDualShockwaves(ctx, px, py, diag * 0.58, t - 1.95, "#fef08a", "#f9a8d4");
    }

    // 5. Graceful 3D Peach Blossom Petals filling the Immortal Realm!
    updateAndDrawPetals(ctx, state.petals, width, height, dt, t, ascendP, "petal");
  }

  // =========================================================================
  // AMBIENT RISING 4-POINT CELESTIAL STARDUST (tinted to match each realm!)
  // =========================================================================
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

  // =========================================================================
  // CRISP SCENE-CUT TRANSITION FLASH (0 -> 0.45s) WHEN ENTERING NEW REALM!
  // =========================================================================
  if (t < 0.46) {
    const flashA = Math.pow(1 - t / 0.46, 2.1) * 0.86;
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

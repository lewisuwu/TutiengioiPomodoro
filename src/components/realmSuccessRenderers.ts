import { getRealmBreakthroughTheme } from "@/lib/realmBreakthroughThemes";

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

  // Deterministic-feeling starfield / galaxy stars (140 items)
  const stars: RealmStar[] = [];
  for (let i = 0; i < 140; i++) {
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

  // Floating 3D petals / jade leaves / embers depending on realm
  const petals: RealmLeafPetal[] = [];
  const petalPalettes: Record<number, [string, string, string, string]> = {
    1: ["#a7f3d0", "#34d399", "#cffafe", "#22d3ee"],
    2: ["#a5f3fc", "#22d3ee", "#fef08a", "#34d399"],
    3: ["#fef08a", "#fbbf24", "#fed7aa", "#f97316"],
    4: ["#e0f2fe", "#38bdf8", "#ede9fe", "#a78bfa"],
    5: ["#f3e8ff", "#c084fc", "#fef08a", "#e9d5ff"],
    6: ["#bfdbfe", "#60a5fa", "#fbcfe8", "#34d399"],
    7: ["#fed7aa", "#fb923c", "#bae6fd", "#38bdf8"],
    8: ["#e0e7ff", "#818cf8", "#fef9c3", "#f0abfc"],
    9: ["#e9d5ff", "#c084fc", "#bae6fd", "#fef08a"],
    10: ["#ffe2e8", "#f7c978", "#ffcbd8", "#f28da8"],
  };
  const pal = petalPalettes[clampedMajor] || petalPalettes[10];
  const count = clampedMajor === 10 || clampedMajor === 1 || clampedMajor === 2 ? 36 : 24;
  for (let i = 0; i < count; i++) {
    const upward = clampedMajor === 3 || clampedMajor === 2 || clampedMajor === 6;
    petals.push({
      x: Math.random() * width,
      y: upward ? height + Math.random() * height * 0.65 : -Math.random() * height * 0.85,
      vx: (Math.random() - 0.35) * 34,
      vy: upward ? -(42 + Math.random() * 62) : 38 + Math.random() * 56,
      size: 6.5 + Math.random() * 7.5,
      rot: Math.random() * Math.PI * 2,
      vrot: (Math.random() - 0.5) * 2.5,
      swayPhase: Math.random() * Math.PI * 2,
      swayFreq: 1.4 + Math.random() * 1.8,
      tilt: Math.random() * Math.PI * 2,
      vtilt: 2.0 + Math.random() * 2.4,
      colorA: i % 2 === 0 ? pal[0] : pal[2],
      colorB: i % 2 === 0 ? pal[1] : pal[3],
    });
  }

  // Meteors for Đại Thừa (8) & Hóa Thần (5)
  const meteors: RealmMeteor[] = [];
  for (let i = 0; i < 9; i++) {
    meteors.push({
      phase: i * 0.55,
      period: 2.2 + (i % 4) * 0.65,
      startX: (0.15 + ((i * 0.19) % 0.85)) * width,
      startY: -40 - (i % 3) * 60,
      angle: Math.PI * (0.64 + (i % 3) * 0.045),
      len: 110 + (i % 4) * 42,
      speed: 720 + (i % 3) * 190,
    });
  }

  return {
    majorIndex: clampedMajor,
    subSeed,
    stars,
    petals,
    meteors,
    burstFired: false,
  };
}

/** Crisp sculpted flying sword for Vạn Kiếm Quy Tông (Nguyên Anh) & Song Kiếm (Phi Thăng) */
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
  const halfW = len * 0.055;
  const bladeLen = len * 0.74;
  const guardY = -bladeLen;
  const hiltLen = len * 0.22;

  // Soft outer aura
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  ctx.fillStyle = bladeGlow;
  ctx.beginPath();
  ctx.moveTo(0, 6);
  ctx.lineTo(halfW * 2.1, -bladeLen * 0.25);
  ctx.lineTo(halfW * 1.4, guardY);
  ctx.lineTo(-halfW * 1.4, guardY);
  ctx.lineTo(-halfW * 2.1, -bladeLen * 0.25);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Sharp faceted blade (tip at 0,0 pointing +Y)
  ctx.fillStyle = bladeCore;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(halfW, -bladeLen * 0.18);
  ctx.lineTo(halfW * 0.72, guardY);
  ctx.lineTo(-halfW * 0.72, guardY);
  ctx.lineTo(-halfW, -bladeLen * 0.18);
  ctx.closePath();
  ctx.fill();

  // Center luminous ridge
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = Math.max(1, halfW * 0.34);
  ctx.beginPath();
  ctx.moveTo(0, -3);
  ctx.lineTo(0, guardY + 3);
  ctx.stroke();

  // Crossguard
  ctx.fillStyle = guardColor;
  ctx.beginPath();
  ctx.moveTo(0, guardY + halfW * 1.1);
  ctx.lineTo(halfW * 2.7, guardY - halfW * 0.4);
  ctx.lineTo(0, guardY - halfW * 0.9);
  ctx.lineTo(-halfW * 2.7, guardY - halfW * 0.4);
  ctx.closePath();
  ctx.fill();

  // Hilt + Pommel
  ctx.strokeStyle = guardColor;
  ctx.lineWidth = Math.max(1.8, halfW * 0.65);
  ctx.beginPath();
  ctx.moveTo(0, guardY - halfW * 0.5);
  ctx.lineTo(0, guardY - hiltLen);
  ctx.stroke();

  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.arc(0, guardY - hiltLen, halfW * 0.55, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

/** Shared expanding dual shockwave rings */
function drawDualShockwaves(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  maxR: number,
  dtImpact: number,
  colorA: string,
  colorB: string
) {
  if (dtImpact < 0 || dtImpact > 1.25) return;
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  for (let i = 0; i < 2; i++) {
    const p = clamp01((dtImpact - i * 0.1) / 0.92);
    if (p <= 0 || p >= 1) continue;
    const r = maxR * easeOutCubic(p);
    const a = (1 - p) * (i === 0 ? 0.82 : 0.62);
    ctx.strokeStyle = i === 0 ? colorA : colorB;
    ctx.globalAlpha = a;
    ctx.lineWidth = (1 - p) * (i === 0 ? 9 : 5.5);
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

/** Shared geometric Dao Seal Ring (high-FPS vector runes, no slow fillText loops) */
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
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = colorB;
  ctx.lineWidth = 1.1;
  ctx.setLineDash([6, 8]);
  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.88, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  for (let i = 0; i < segments; i++) {
    ctx.rotate((Math.PI * 2) / segments);
    ctx.strokeStyle = i % 2 === 0 ? colorA : colorB;
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(0, -radius * 0.88);
    ctx.lineTo(0, -radius * 1.04);
    ctx.stroke();
    // Small diamond rune seal
    ctx.fillStyle = colorA;
    ctx.beginPath();
    ctx.moveTo(0, -radius * 0.99);
    ctx.lineTo(3.2, -radius * 0.94);
    ctx.lineTo(0, -radius * 0.89);
    ctx.lineTo(-3.2, -radius * 0.94);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

/** Render tumbling 3D petals / spirit leaves / glowing embers */
function updateAndDrawPetals(
  ctx: CanvasRenderingContext2D,
  petals: RealmLeafPetal[],
  width: number,
  height: number,
  dt: number,
  t: number,
  fade: number,
  shape: "leaf" | "petal" | "ember"
) {
  if (fade <= 0.02) return;
  ctx.save();
  for (const p of petals) {
    p.x += (p.vx + Math.sin(t * p.swayFreq + p.swayPhase) * 26) * dt;
    p.y += p.vy * dt;
    p.rot += p.vrot * dt;
    p.tilt += p.vtilt * dt;

    if (p.vy > 0 && p.y > height + 30) {
      p.y = -24;
      p.x = Math.random() * width;
    } else if (p.vy < 0 && p.y < -30) {
      p.y = height + 24;
      p.x = Math.random() * width;
    }
    if (p.x > width + 36) p.x = -24;
    if (p.x < -36) p.x = width + 24;

    const scaleY = 0.35 + 0.65 * Math.abs(Math.cos(p.tilt));
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rot);
    ctx.scale(1, scaleY);
    ctx.globalAlpha = 0.86 * fade;
    if (shape === "ember") {
      ctx.globalCompositeOperation = "lighter";
    }

    const grad = ctx.createLinearGradient(-p.size, -p.size, p.size, p.size);
    grad.addColorStop(0, p.colorA);
    grad.addColorStop(1, p.colorB);
    ctx.fillStyle = grad;

    ctx.beginPath();
    if (shape === "leaf") {
      ctx.moveTo(0, -p.size * 1.35);
      ctx.quadraticCurveTo(p.size * 0.72, -p.size * 0.2, 0, p.size * 1.15);
      ctx.quadraticCurveTo(-p.size * 0.72, -p.size * 0.2, 0, -p.size * 1.35);
    } else if (shape === "ember") {
      ctx.moveTo(0, -p.size * 0.9);
      ctx.lineTo(p.size * 0.45, 0);
      ctx.lineTo(0, p.size * 0.9);
      ctx.lineTo(-p.size * 0.45, 0);
    } else {
      ctx.moveTo(0, -p.size);
      ctx.bezierCurveTo(p.size * 0.92, -p.size * 0.55, p.size * 0.78, p.size * 0.65, 0, p.size * 0.95);
      ctx.bezierCurveTo(-p.size * 0.78, p.size * 0.65, -p.size * 0.92, -p.size * 0.55, 0, -p.size);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();
}

/** Update and draw exploding 3D glass/crystal shards */
function updateAndDrawShards(
  ctx: CanvasRenderingContext2D,
  shatter: VfxShatterSystem | null,
  dt: number,
  dtImpact: number,
  crackColor: string,
  crackAlphaMult = 0.75
) {
  if (!shatter || dtImpact < 0) return;

  // Glowing barrier cracks fading out
  const crackAlpha = Math.max(0, 1 - dtImpact / 1.15) * crackAlphaMult;
  if (crackAlpha > 0.01) {
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.lineCap = "round";
    const reveal = easeOutCubic(dtImpact / 0.16);
    for (const vein of shatter.veins) {
      ctx.strokeStyle = crackColor;
      ctx.globalAlpha = crackAlpha;
      ctx.lineWidth = vein.width * 1.5;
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
    s.vx *= 1 - dt * 0.32;
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    s.rot += s.vrot * dt;
    s.tiltX += s.vtiltX * dt;
    s.tiltY += s.vtiltY * dt;

    const fade = 1 - clamp01((s.life - s.maxLife * 0.58) / (s.maxLife * 0.42));
    const sx = 0.25 + 0.75 * Math.abs(Math.cos(s.tiltX));
    const sy = 0.25 + 0.75 * Math.abs(Math.cos(s.tiltY));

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
    ctx.lineWidth = 1.25;
    ctx.stroke();

    const glint = Math.pow(Math.max(0, Math.sin(s.tiltX + s.tiltY)), 4) * s.specular;
    if (glint > 0.12) {
      ctx.globalCompositeOperation = "lighter";
      ctx.fillStyle = `rgba(255, 255, 255, ${(glint * 0.65).toFixed(3)})`;
      ctx.fill();
    }
    ctx.restore();
  }
}

/**
 * Master 60fps renderer for all 10 Realm Breakthrough Success Stages!
 * Each major cultivation realm (1..10) transitions into its own full-screen color world & Xianxia animation.
 */
export function renderRealmSuccessStage(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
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
  // Subtle stage center lifted slightly upward so centerpiece shines cleanly above the bottom card
  const stageY = midY * 0.88;
  const subAngleOffset = state.subSeed * Math.PI * 2;

  // =========================================================================
  // 0. FULL-SCREEN ATMOSPHERIC REALM STAGE BACKDROP (unique per realm!)
  // =========================================================================
  const skyGrad = ctx.createRadialGradient(midX, stageY, 12, midX, midY, Math.max(width, height) * 0.8);
  skyGrad.addColorStop(0, theme.bgCenterRgba);
  skyGrad.addColorStop(0.55, theme.bgMidRgba);
  skyGrad.addColorStop(1, theme.bgEdgeRgba);
  ctx.fillStyle = skyGrad;
  ctx.fillRect(-36, -36, width + 72, height + 72);

  // =========================================================================
  // REALM 1: LUYỆN KHÍ KỲ — TỤ LINH TOÀN QUA (Azure-Jade Spirit Qi Vortex)
  // =========================================================================
  if (major === 1) {
    const impactT = 0.34;
    const vortexScale = easeOutQuint(t / 0.75);
    const maxR = minDim * 0.46;

    // 6 logarithmic jade-cyan spirit rivers spiraling smoothly into the meridian core
    ctx.save();
    ctx.translate(midX, stageY);
    ctx.globalCompositeOperation = "lighter";
    const arms = 6;
    for (let a = 0; a < arms; a++) {
      const baseA = (a / arms) * Math.PI * 2 + t * 1.15 + subAngleOffset;
      ctx.beginPath();
      const steps = 34;
      for (let s = 0; s <= steps; s++) {
        const u = s / steps; // 0 = center, 1 = outer
        const r = (14 + u * maxR * 1.18) * vortexScale;
        const theta = baseA + u * 3.1 - t * 0.55;
        const x = Math.cos(theta) * r;
        const y = Math.sin(theta) * r * 0.84;
        if (s === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = a % 2 === 0 ? "rgba(52, 211, 153, 0.55)" : "rgba(103, 232, 249, 0.48)";
      ctx.lineWidth = 4.5 + Math.sin(t * 4 + a) * 1.4;
      ctx.lineCap = "round";
      ctx.stroke();

      ctx.strokeStyle = "rgba(236, 254, 255, 0.75)";
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }

    // Pulsing Emerald Spirit Core (Đan Điền Khí Hải)
    const corePulse = 1 + 0.1 * Math.sin(t * 4.2);
    const coreR = minDim * 0.14 * vortexScale * corePulse;
    const coreGrad = ctx.createRadialGradient(0, 0, 2, 0, 0, coreR * 1.8);
    coreGrad.addColorStop(0, "rgba(255, 255, 255, 0.95)");
    coreGrad.addColorStop(0.28, "rgba(110, 255, 210, 0.72)");
    coreGrad.addColorStop(0.65, "rgba(34, 211, 238, 0.25)");
    coreGrad.addColorStop(1, "rgba(16, 185, 129, 0)");
    ctx.fillStyle = coreGrad;
    ctx.beginPath();
    ctx.arc(0, 0, coreR * 1.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    drawDaoSealRing(ctx, midX, stageY, maxR * 0.62 * vortexScale, t * 0.55, "#6ee7b7", "#67e8f9", 0.65, 12);
    drawDaoSealRing(ctx, midX, stageY, maxR * 0.9 * vortexScale, -t * 0.32, "#34d399", "#a7f3d0", 0.42, 16);

    if (t >= impactT) {
      if (!state.burstFired) {
        state.burstFired = true;
        for (let k = 0; k < 44; k++) {
          const ang = (k / 44) * Math.PI * 2 + Math.random() * 0.1;
          const spd = 120 + Math.random() * 320;
          cb.spawnMote(midX, stageY, Math.cos(ang) * spd, Math.sin(ang) * spd, k % 2 === 0 ? "#6ee7b7" : "#a5f3fc", 3 + Math.random() * 3.5, 0.9 + Math.random() * 0.7, true);
        }
      }
      drawDualShockwaves(ctx, midX, stageY, diag * 0.52, t - impactT, "#6ee7b7", "#67e8f9");
    }

    updateAndDrawPetals(ctx, state.petals, width, height, dt, t, easeOutCubic(t / 0.8), "leaf");
  }

  // =========================================================================
  // REALM 2: TRÚC CƠ KỲ — NGỌC ĐÀI TRÚC CƠ (Jade Dao Altar & Lotus Foundation)
  // =========================================================================
  else if (major === 2) {
    const impactT = 0.3;
    const rise = easeOutQuint(t / 0.95);
    const altarBaseY = height * 0.76 + (1 - rise) * 140;
    const pillarW = Math.min(width * 0.34, 340);

    // Ascending Jade-Cyan Light Pillar
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    const pGrad = ctx.createLinearGradient(midX - pillarW * 0.6, 0, midX + pillarW * 0.6, 0);
    pGrad.addColorStop(0, "rgba(34, 211, 238, 0)");
    pGrad.addColorStop(0.28, `rgba(34, 211, 238, ${(0.18 * rise).toFixed(3)})`);
    pGrad.addColorStop(0.5, `rgba(220, 255, 252, ${(0.34 * rise).toFixed(3)})`);
    pGrad.addColorStop(0.72, `rgba(110, 231, 183, ${(0.18 * rise).toFixed(3)})`);
    pGrad.addColorStop(1, "rgba(110, 231, 183, 0)");
    ctx.fillStyle = pGrad;
    ctx.fillRect(midX - pillarW * 0.6, 0, pillarW * 1.2, height);

    // 3-Tier Luminous Octagonal Jade Foundation Platform (Ngọc Đài)
    const tiers = [
      { yOff: 0, rx: pillarW * 0.72, ry: 34, h: 28 },
      { yOff: -38, rx: pillarW * 0.56, ry: 27, h: 24 },
      { yOff: -72, rx: pillarW * 0.4, ry: 20, h: 20 },
    ];
    for (let i = 0; i < tiers.length; i++) {
      const tr = tiers[i];
      const ty = altarBaseY + tr.yOff;
      // Glowing jade slab
      const slabGrad = ctx.createLinearGradient(midX - tr.rx, ty, midX + tr.rx, ty + tr.h);
      slabGrad.addColorStop(0, "rgba(20, 148, 168, 0.42)");
      slabGrad.addColorStop(0.5, "rgba(130, 250, 240, 0.58)");
      slabGrad.addColorStop(1, "rgba(20, 148, 168, 0.42)");
      ctx.fillStyle = slabGrad;
      ctx.strokeStyle = i === 2 ? "rgba(253, 230, 138, 0.85)" : "rgba(152, 246, 255, 0.78)";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.ellipse(midX, ty, tr.rx, tr.ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Side bevel thickness
      ctx.beginPath();
      ctx.moveTo(midX - tr.rx, ty);
      ctx.lineTo(midX - tr.rx, ty + tr.h);
      ctx.ellipse(midX, ty + tr.h, tr.rx, tr.ry, 0, Math.PI, 0, true);
      ctx.lineTo(midX + tr.rx, ty);
      ctx.stroke();
    }

    // 3 ascending 3D perspective Dao rings orbiting the Jade Pillar
    for (let rIdx = 0; rIdx < 3; rIdx++) {
      const cycle = ((t * 0.55 + rIdx * 0.33) % 1);
      const ryPos = altarBaseY - 40 - cycle * height * 0.62;
      const ringRx = pillarW * (0.42 + Math.sin(cycle * Math.PI) * 0.34);
      const ringAlpha = Math.sin(cycle * Math.PI) * 0.75 * rise;
      ctx.strokeStyle = rIdx % 2 === 0 ? `rgba(148, 248, 255, ${ringAlpha.toFixed(3)})` : `rgba(253, 230, 138, ${ringAlpha.toFixed(3)})`;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.ellipse(midX, ryPos, ringRx, ringRx * 0.24, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Blooming Crystalline Jade Lotus floating above the Jade Altar
    const lotusY = altarBaseY - 115 - Math.sin(t * 2.2) * 8;
    const lotusR = minDim * 0.2 * rise;
    ctx.save();
    ctx.translate(midX, lotusY);
    ctx.rotate(t * 0.28 + subAngleOffset * 0.2);
    for (let i = 0; i < 10; i++) {
      ctx.rotate((Math.PI * 2) / 10);
      const g = ctx.createLinearGradient(0, 0, 0, -lotusR);
      g.addColorStop(0, "rgba(255, 252, 230, 0.55)");
      g.addColorStop(0.55, "rgba(56, 234, 240, 0.36)");
      g.addColorStop(1, "rgba(253, 230, 138, 0.65)");
      ctx.fillStyle = g;
      ctx.strokeStyle = "rgba(186, 255, 250, 0.72)";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(0, -lotusR * 0.12);
      ctx.bezierCurveTo(lotusR * 0.26, -lotusR * 0.45, lotusR * 0.2, -lotusR * 0.88, 0, -lotusR);
      ctx.bezierCurveTo(-lotusR * 0.2, -lotusR * 0.88, -lotusR * 0.26, -lotusR * 0.45, 0, -lotusR * 0.12);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
    ctx.restore();

    if (t >= impactT) {
      if (!state.burstFired) {
        state.burstFired = true;
        for (let k = 0; k < 40; k++) {
          const ang = Math.random() * Math.PI * 2;
          const spd = 90 + Math.random() * 280;
          cb.spawnMote(midX, stageY, Math.cos(ang) * spd, Math.sin(ang) * spd - 60, k % 2 === 0 ? "#67e8f9" : "#fde68a", 3 + Math.random() * 3.5, 1.0 + Math.random() * 0.6, true);
        }
      }
      drawDualShockwaves(ctx, midX, stageY, diag * 0.5, t - impactT, "#67e8f9", "#fde68a");
    }

    updateAndDrawPetals(ctx, state.petals, width, height, dt, t, rise, "leaf");
  }

  // =========================================================================
  // REALM 3: KẾT ĐAN KỲ — CỬU CHUYỂN KIM ĐAN (Nine-Revolutions Golden Core)
  // =========================================================================
  else if (major === 3) {
    const forgeT = 0.42;
    const forgeP = easeOutQuint(t / 0.85);
    const coreR = minDim * 0.125 * (0.45 + 0.55 * forgeP);

    ctx.save();
    ctx.translate(midX, stageY);
    ctx.globalCompositeOperation = "lighter";

    // Solar Alchemy Corona Rays behind the Golden Core
    const rayCount = 16;
    ctx.save();
    ctx.rotate(t * 0.18 + subAngleOffset);
    for (let i = 0; i < rayCount; i++) {
      ctx.rotate((Math.PI * 2) / rayCount);
      const rLen = minDim * (0.34 + 0.08 * Math.sin(t * 3.5 + i)) * forgeP;
      const rGrad = ctx.createLinearGradient(0, -coreR * 0.6, 0, -rLen);
      rGrad.addColorStop(0, "rgba(255, 242, 178, 0.55)");
      rGrad.addColorStop(0.5, "rgba(251, 146, 60, 0.22)");
      rGrad.addColorStop(1, "rgba(249, 115, 22, 0)");
      ctx.fillStyle = rGrad;
      ctx.beginPath();
      ctx.moveTo(-8, -coreR * 0.5);
      ctx.lineTo(0, -rLen);
      ctx.lineTo(8, -coreR * 0.5);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // 4 Swirling Alchemy Flame Ribbons converging into the Golden Core
    for (let f = 0; f < 4; f++) {
      const baseA = (f / 4) * Math.PI * 2 + t * 1.85;
      ctx.beginPath();
      for (let s = 0; s <= 28; s++) {
        const u = s / 28;
        const rr = coreR * 0.9 + u * minDim * 0.34;
        const ang = baseA + u * 2.5;
        const x = Math.cos(ang) * rr;
        const y = Math.sin(ang) * rr;
        if (s === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = f % 2 === 0 ? "rgba(251, 191, 36, 0.65)" : "rgba(249, 115, 22, 0.55)";
      ctx.lineWidth = 6 * (1 - 0.3 * Math.sin(t * 5 + f));
      ctx.lineCap = "round";
      ctx.stroke();
    }

    // 3D Molten Golden Core Sphere (Kim Đan)
    const auraGrad = ctx.createRadialGradient(0, 0, coreR * 0.2, 0, 0, coreR * 2.7);
    auraGrad.addColorStop(0, "rgba(255, 254, 240, 0.92)");
    auraGrad.addColorStop(0.28, "rgba(251, 191, 36, 0.68)");
    auraGrad.addColorStop(0.62, "rgba(234, 88, 12, 0.24)");
    auraGrad.addColorStop(1, "rgba(234, 88, 12, 0)");
    ctx.fillStyle = auraGrad;
    ctx.beginPath();
    ctx.arc(0, 0, coreR * 2.7, 0, Math.PI * 2);
    ctx.fill();

    ctx.globalCompositeOperation = "source-over";
    const sphereGrad = ctx.createRadialGradient(-coreR * 0.32, -coreR * 0.32, coreR * 0.08, 0, 0, coreR);
    sphereGrad.addColorStop(0, "#ffffff");
    sphereGrad.addColorStop(0.32, "#fef08a");
    sphereGrad.addColorStop(0.68, "#f59e0b");
    sphereGrad.addColorStop(1, "#9a3412");
    ctx.fillStyle = sphereGrad;
    ctx.beginPath();
    ctx.arc(0, 0, coreR, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(255, 248, 210, 0.9)";
    ctx.lineWidth = 2.2;
    ctx.stroke();

    // 9 Orbiting Cửu Chuyển Alchemy Orbs along dual tilted 3D rings
    ctx.globalCompositeOperation = "lighter";
    for (let ring = 0; ring < 2; ring++) {
      ctx.save();
      ctx.rotate(ring === 0 ? 0.34 : -0.42);
      const rx = coreR * (ring === 0 ? 2.15 : 2.65);
      const ry = rx * 0.38;
      ctx.strokeStyle = ring === 0 ? "rgba(253, 224, 71, 0.52)" : "rgba(251, 146, 60, 0.45)";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      ctx.stroke();

      const orbCount = ring === 0 ? 5 : 4;
      for (let j = 0; j < orbCount; j++) {
        const a = (j / orbCount) * Math.PI * 2 + t * (ring === 0 ? 1.55 : -1.25);
        const ox = Math.cos(a) * rx;
        const oy = Math.sin(a) * ry;
        const og = ctx.createRadialGradient(ox, oy, 1, ox, oy, 14);
        og.addColorStop(0, "#ffffff");
        og.addColorStop(0.4, "#fde047");
        og.addColorStop(1, "rgba(249, 115, 22, 0)");
        ctx.fillStyle = og;
        ctx.beginPath();
        ctx.arc(ox, oy, 14, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
    ctx.restore();

    if (t >= forgeT) {
      if (!state.burstFired) {
        state.burstFired = true;
        for (let k = 0; k < 48; k++) {
          const ang = Math.random() * Math.PI * 2;
          const spd = 110 + Math.random() * 380;
          cb.spawnMote(midX, stageY, Math.cos(ang) * spd, Math.sin(ang) * spd, k % 2 === 0 ? "#fde047" : "#fb923c", 3 + Math.random() * 4, 0.9 + Math.random() * 0.7, true);
        }
      }
      drawDualShockwaves(ctx, midX, stageY, diag * 0.52, t - forgeT, "#fde047", "#fb923c");
    }

    updateAndDrawPetals(ctx, state.petals, width, height, dt, t, forgeP, "ember");
  }

  // =========================================================================
  // REALM 4: NGUYÊN ANH KỲ — VẠN KIẾM QUY TÔNG (24 Flying Swords Formation!)
  // =========================================================================
  else if (major === 4) {
    const impactT = 0.28;
    const arrayP = easeOutQuint(t / 0.78);
    const outerR = minDim * 0.36 * arrayP;
    const innerR = minDim * 0.21 * arrayP;

    // Crossed Sword-Qi Slash Rifts bursting open the Golden Core Shell (0 -> 1.1s)
    if (t < 1.2) {
      const slashAlpha = clamp01(t / 0.14) * (1 - clamp01((t - 0.35) / 0.85));
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.lineCap = "round";
      const angles = [Math.PI * 0.22, Math.PI * 0.78];
      for (const ang of angles) {
        const len = diag * 0.52 * easeOutCubic(t / 0.28);
        const x1 = midX - Math.cos(ang) * len;
        const y1 = stageY - Math.sin(ang) * len;
        const x2 = midX + Math.cos(ang) * len;
        const y2 = stageY + Math.sin(ang) * len;
        ctx.strokeStyle = `rgba(56, 189, 248, ${(0.55 * slashAlpha).toFixed(3)})`;
        ctx.lineWidth = 26 * slashAlpha;
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
        ctx.strokeStyle = `rgba(255, 255, 255, ${(0.95 * slashAlpha).toFixed(3)})`;
        ctx.lineWidth = 5 * slashAlpha;
        ctx.stroke();
      }
      ctx.restore();
    }

    // Nascent Soul Halo Core (Nguyên Anh Thần Quang)
    ctx.save();
    ctx.translate(midX, stageY);
    ctx.globalCompositeOperation = "lighter";
    const haloGrad = ctx.createRadialGradient(0, 0, 6, 0, 0, innerR * 1.4);
    haloGrad.addColorStop(0, "rgba(255, 255, 255, 0.92)");
    haloGrad.addColorStop(0.28, "rgba(125, 211, 252, 0.65)");
    haloGrad.addColorStop(0.62, "rgba(167, 139, 250, 0.26)");
    haloGrad.addColorStop(1, "rgba(56, 189, 248, 0)");
    ctx.fillStyle = haloGrad;
    ctx.beginPath();
    ctx.arc(0, 0, innerR * 1.4, 0, Math.PI * 2);
    ctx.fill();

    // Luminous Sword Array Halo Rings
    ctx.strokeStyle = "rgba(125, 211, 252, 0.6)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, outerR * 0.94, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = "rgba(196, 181, 253, 0.55)";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(0, 0, innerR, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    drawDaoSealRing(ctx, midX, stageY, outerR * 1.04, t * 0.4, "#7dd3fc", "#c4b5fd", 0.58, 16);

    // 16 Outer Flying Immortal Swords pointing radially outward in majestic rotation!
    const outerCount = 16;
    for (let i = 0; i < outerCount; i++) {
      const a = (i / outerCount) * Math.PI * 2 + t * 0.58 + subAngleOffset;
      const sx = midX + Math.cos(a) * outerR;
      const sy = stageY + Math.sin(a) * outerR;
      ctx.save();
      ctx.translate(sx, sy);
      // Tip points outward along angle `a` (sword tip is +Y, so rotate a - PI/2)
      ctx.rotate(a - Math.PI * 0.5);
      const bob = Math.sin(t * 4 + i * 0.8) * 6;
      ctx.translate(0, bob);
      drawFlyingSpiritSword(
        ctx,
        minDim * 0.16,
        i % 2 === 0 ? "#e0f2fe" : "#f3e8ff",
        i % 2 === 0 ? "rgba(56, 189, 248, 0.35)" : "rgba(167, 139, 250, 0.35)",
        "#bae6fd",
        0.92 * arrayP
      );
      ctx.restore();
    }

    // 8 Inner Counter-Rotating Flying Swords orbiting tightly around the Nascent Soul!
    const innerCount = 8;
    for (let i = 0; i < innerCount; i++) {
      const a = (i / innerCount) * Math.PI * 2 - t * 1.15;
      const sx = midX + Math.cos(a) * innerR;
      const sy = stageY + Math.sin(a) * innerR;
      ctx.save();
      ctx.translate(sx, sy);
      // Tangent orbital motion
      ctx.rotate(a + Math.PI);
      drawFlyingSpiritSword(
        ctx,
        minDim * 0.11,
        "#ffffff",
        "rgba(125, 211, 252, 0.42)",
        "#ddd6fe",
        0.95 * arrayP
      );
      ctx.restore();
    }

    if (t >= impactT) {
      if (!state.burstFired) {
        state.burstFired = true;
        for (let k = 0; k < 46; k++) {
          const ang = Math.random() * Math.PI * 2;
          const spd = 130 + Math.random() * 420;
          cb.spawnMote(midX, stageY, Math.cos(ang) * spd, Math.sin(ang) * spd, k % 2 === 0 ? "#7dd3fc" : "#d8b4fe", 3 + Math.random() * 4, 0.8 + Math.random() * 0.7, true);
        }
      }
      drawDualShockwaves(ctx, midX, stageY, diag * 0.54, t - impactT, "#7dd3fc", "#c4b5fd");
      updateAndDrawShards(ctx, shatter, dt, t - impactT, "rgba(125, 211, 252, 0.75)", 0.55);
    }

    updateAndDrawPetals(ctx, state.petals, width, height, dt, t, arrayP, "ember");
  }

  // =========================================================================
  // REALM 5: HÓA THẦN KỲ — THÁI CỰC HÓA THẦN (Taiji Yin-Yang & Dao Domain)
  // =========================================================================
  else if (major === 5) {
    const impactT = 0.32;
    const unfold = easeOutQuint(t / 0.9);
    const taijiR = minDim * 0.27 * unfold;

    // Expanding concentric Dao Law Domain Ripples across the starry sky
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    for (let w = 0; w < 4; w++) {
      const wp = (t * 0.42 + w * 0.25) % 1;
      const wr = taijiR * 0.9 + wp * diag * 0.45;
      const wa = (1 - wp) * 0.34 * unfold;
      ctx.strokeStyle = w % 2 === 0 ? `rgba(192, 132, 252, ${wa.toFixed(3)})` : `rgba(253, 224, 71, ${wa.toFixed(3)})`;
      ctx.lineWidth = 2.2 * (1 - wp) + 0.6;
      ctx.beginPath();
      ctx.arc(midX, stageY, wr, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Floating background starlight constellations
    for (let i = 0; i < 65; i++) {
      const st = state.stars[i];
      const sx = midX + Math.cos(st.angle + t * 0.06) * st.dist * diag * 0.48;
      const sy = stageY + Math.sin(st.angle + t * 0.06) * st.dist * diag * 0.36;
      const tw = 0.35 + 0.65 * Math.abs(Math.sin(t * 2.2 + st.phase));
      cb.drawFourPointStar(ctx, sx, sy, st.size * 1.4, t * 0.5 + st.phase, st.colorIdx % 2 === 0 ? "#e9d5ff" : "#fef08a", tw * 0.72 * unfold);
    }
    ctx.restore();

    // Outer Bagua Dao Seal Rings
    drawDaoSealRing(ctx, midX, stageY, taijiR * 1.38, -t * 0.35, "#d8b4fe", "#fde047", 0.68 * unfold, 8);
    drawDaoSealRing(ctx, midX, stageY, taijiR * 1.62, t * 0.2, "#a855f7", "#f3e8ff", 0.42 * unfold, 16);

    // Colossal Silky-Smooth Rotating Celestial Taiji (Thái Cực Đạo Đồ)
    if (taijiR > 6) {
      ctx.save();
      ctx.translate(midX, stageY);
      ctx.rotate(t * 0.52 + subAngleOffset);

      // Soft divine glow behind Taiji
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      const tg = ctx.createRadialGradient(0, 0, taijiR * 0.4, 0, 0, taijiR * 1.55);
      tg.addColorStop(0, "rgba(253, 224, 71, 0.35)");
      tg.addColorStop(0.55, "rgba(168, 85, 247, 0.28)");
      tg.addColorStop(1, "rgba(168, 85, 247, 0)");
      ctx.fillStyle = tg;
      ctx.beginPath();
      ctx.arc(0, 0, taijiR * 1.55, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Yang Half (Luminous Gold-Ivory)
      const yangGrad = ctx.createLinearGradient(-taijiR, -taijiR, taijiR, taijiR);
      yangGrad.addColorStop(0, "rgba(255, 252, 232, 0.88)");
      yangGrad.addColorStop(1, "rgba(253, 224, 118, 0.72)");
      ctx.fillStyle = yangGrad;
      ctx.beginPath();
      ctx.arc(0, 0, taijiR, -Math.PI * 0.5, Math.PI * 0.5, false);
      ctx.arc(0, taijiR * 0.5, taijiR * 0.5, Math.PI * 0.5, -Math.PI * 0.5, false);
      ctx.arc(0, -taijiR * 0.5, taijiR * 0.5, Math.PI * 0.5, -Math.PI * 0.5, true);
      ctx.closePath();
      ctx.fill();

      // Yin Half (Obsidian Sovereign Violet)
      const yinGrad = ctx.createLinearGradient(taijiR, taijiR, -taijiR, -taijiR);
      yinGrad.addColorStop(0, "rgba(38, 16, 68, 0.9)");
      yinGrad.addColorStop(1, "rgba(126, 34, 206, 0.78)");
      ctx.fillStyle = yinGrad;
      ctx.beginPath();
      ctx.arc(0, 0, taijiR, Math.PI * 0.5, -Math.PI * 0.5, false);
      ctx.arc(0, -taijiR * 0.5, taijiR * 0.5, -Math.PI * 0.5, Math.PI * 0.5, false);
      ctx.arc(0, taijiR * 0.5, taijiR * 0.5, -Math.PI * 0.5, Math.PI * 0.5, true);
      ctx.closePath();
      ctx.fill();

      // Inner Yin & Yang Spirit Eyes
      ctx.fillStyle = "rgba(88, 28, 135, 0.95)";
      ctx.beginPath();
      ctx.arc(0, -taijiR * 0.5, taijiR * 0.14, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "rgba(253, 224, 71, 0.85)";
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.fillStyle = "rgba(255, 248, 205, 0.96)";
      ctx.beginPath();
      ctx.arc(0, taijiR * 0.5, taijiR * 0.14, 0, Math.PI * 2);
      ctx.fill();

      // Crisp golden perimeter rim
      ctx.strokeStyle = "rgba(254, 240, 138, 0.88)";
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(0, 0, taijiR, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    if (t >= impactT) {
      if (!state.burstFired) {
        state.burstFired = true;
        for (let k = 0; k < 44; k++) {
          const ang = Math.random() * Math.PI * 2;
          const spd = 110 + Math.random() * 340;
          cb.spawnMote(midX, stageY, Math.cos(ang) * spd, Math.sin(ang) * spd, k % 2 === 0 ? "#e9d5ff" : "#fde047", 3 + Math.random() * 4, 1.0 + Math.random() * 0.6, true);
        }
      }
      drawDualShockwaves(ctx, midX, stageY, diag * 0.54, t - impactT, "#d8b4fe", "#fde047");
    }
  }

  // =========================================================================
  // REALM 6: LUYỆN HƯ KỲ — NGŨ HÀNH PHÁ HƯ (5 Elements Fuse & Tear Void Rift!)
  // =========================================================================
  else if (major === 6) {
    const impactT = 0.34;
    const elemColors = ["#fde047", "#34d399", "#38bdf8", "#fb7185", "#f59e0b"]; // Kim Mộc Thủy Hỏa Thổ
    const converge = easeInOutCubic(clamp01(t / impactT));
    const orbitR = minDim * 0.34 * (1 - converge * 0.86) + (t >= impactT ? minDim * 0.31 * easeOutQuint((t - impactT) / 0.85) : 0);

    // Dimensional Void Rift opening vertically at center after fusion!
    if (t >= impactT) {
      const riftOpen = easeOutQuint((t - impactT) / 0.55);
      const riftH = height * 0.72 * riftOpen;
      const riftW = Math.min(width * 0.14, 128) * (0.65 + 0.35 * Math.sin(t * 3.2));

      ctx.save();
      ctx.translate(midX, stageY);
      ctx.globalCompositeOperation = "lighter";

      // Prismatic Outer Void Glow
      const vg = ctx.createRadialGradient(0, 0, 10, 0, 0, riftH * 0.58);
      vg.addColorStop(0, "rgba(255, 255, 255, 0.85)");
      vg.addColorStop(0.25, "rgba(96, 165, 250, 0.55)");
      vg.addColorStop(0.55, "rgba(192, 132, 252, 0.25)");
      vg.addColorStop(1, "rgba(96, 165, 250, 0)");
      ctx.fillStyle = vg;
      ctx.beginPath();
      ctx.arc(0, 0, riftH * 0.58, 0, Math.PI * 2);
      ctx.fill();

      // Jagged Crystalline Void Tear Polygon (Hư Không Liệt Phùng)
      ctx.beginPath();
      ctx.moveTo(0, -riftH * 0.52);
      ctx.lineTo(riftW * 0.45, -riftH * 0.22);
      ctx.lineTo(riftW * 0.85, 0);
      ctx.lineTo(riftW * 0.42, riftH * 0.24);
      ctx.lineTo(0, riftH * 0.52);
      ctx.lineTo(-riftW * 0.42, riftH * 0.24);
      ctx.lineTo(-riftW * 0.85, 0);
      ctx.lineTo(-riftW * 0.45, -riftH * 0.22);
      ctx.closePath();

      const riftFill = ctx.createLinearGradient(-riftW, 0, riftW, 0);
      riftFill.addColorStop(0, "rgba(56, 189, 248, 0.55)");
      riftFill.addColorStop(0.5, "rgba(255, 255, 255, 0.94)");
      riftFill.addColorStop(1, "rgba(244, 114, 182, 0.55)");
      ctx.fillStyle = riftFill;
      ctx.fill();
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 2.4;
      ctx.stroke();
      ctx.restore();
    }

    // Five Elemental Orbs (Ngũ Hành Linh Châu) orbiting in 3D tilted ellipses with ribbon trails
    ctx.save();
    ctx.translate(midX, stageY);
    ctx.globalCompositeOperation = "lighter";
    for (let i = 0; i < 5; i++) {
      const tilt = (i / 5) * Math.PI + subAngleOffset * 0.4;
      const a = (i / 5) * Math.PI * 2 + t * 2.15;
      const rx = orbitR;
      const ry = orbitR * 0.46;

      ctx.save();
      ctx.rotate(tilt);
      // Orbit track
      ctx.strokeStyle = elemColors[i];
      ctx.globalAlpha = 0.34;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      ctx.stroke();

      // Luminous orb tail arc
      ctx.globalAlpha = 0.78;
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.ellipse(0, 0, rx, ry, 0, a - 0.85, a);
      ctx.stroke();

      const ox = Math.cos(a) * rx;
      const oy = Math.sin(a) * ry;
      const og = ctx.createRadialGradient(ox, oy, 1, ox, oy, 18);
      og.addColorStop(0, "#ffffff");
      og.addColorStop(0.4, elemColors[i]);
      og.addColorStop(1, "rgba(255,255,255,0)");
      ctx.globalAlpha = 1;
      ctx.fillStyle = og;
      ctx.beginPath();
      ctx.arc(ox, oy, 18, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();

    if (t >= impactT) {
      if (!state.burstFired) {
        state.burstFired = true;
        for (let k = 0; k < 50; k++) {
          const ang = Math.random() * Math.PI * 2;
          const spd = 140 + Math.random() * 440;
          cb.spawnMote(midX, stageY, Math.cos(ang) * spd, Math.sin(ang) * spd, elemColors[k % 5], 3.2 + Math.random() * 4, 0.9 + Math.random() * 0.7, true);
        }
      }
      drawDualShockwaves(ctx, midX, stageY, diag * 0.56, t - impactT, "#60a5fa", "#f472b6");
      updateAndDrawShards(ctx, shatter, dt, t - impactT, "rgba(147, 197, 253, 0.82)", 0.72);
    }

    updateAndDrawPetals(ctx, state.petals, width, height, dt, t, easeOutCubic(t / 0.7), "ember");
  }

  // =========================================================================
  // REALM 7: HỢP THỂ KỲ — NHẬT NGUYỆT ĐỒNG HUY (Twin Sun & Moon Alignment)
  // =========================================================================
  else if (major === 7) {
    const alignT = 0.38;
    const alignP = easeOutQuint(t / 0.9);
    const orbitR = minDim * 0.22 * (1.8 - 0.8 * alignP);
    const orbitAng = t * 0.78 + subAngleOffset * 0.3;

    const sunX = midX + Math.cos(orbitAng) * orbitR;
    const sunY = stageY + Math.sin(orbitAng) * orbitR * 0.52;
    const moonX = midX - Math.cos(orbitAng) * orbitR;
    const moonY = stageY - Math.sin(orbitAng) * orbitR * 0.52;

    // Distant luminous mountain silhouette waves (Sơn Hà) at the lower horizon
    ctx.save();
    for (let layer = 0; layer < 2; layer++) {
      const baseY = height * (0.76 + layer * 0.08);
      ctx.beginPath();
      ctx.moveTo(-20, height + 20);
      for (let x = -20; x <= width + 40; x += 48) {
        const y =
          baseY -
          Math.sin(x * (0.0045 + layer * 0.002) + layer * 2.1 + t * 0.15) * (42 - layer * 12) -
          Math.cos(x * 0.011 - layer) * 18;
        ctx.lineTo(x, y);
      }
      ctx.lineTo(width + 40, height + 20);
      ctx.closePath();
      ctx.fillStyle = layer === 0 ? "rgba(28, 22, 34, 0.52)" : "rgba(12, 16, 28, 0.72)";
      ctx.fill();
      ctx.strokeStyle = layer === 0 ? "rgba(251, 191, 108, 0.34)" : "rgba(103, 232, 249, 0.28)";
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }
    ctx.restore();

    // Solar-Lunar Twin Corona Ring at center
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    const ringGrad = ctx.createLinearGradient(midX - orbitR, stageY, midX + orbitR, stageY);
    ringGrad.addColorStop(0, "rgba(56, 189, 248, 0.75)");
    ringGrad.addColorStop(0.5, "rgba(255, 250, 230, 0.85)");
    ringGrad.addColorStop(1, "rgba(251, 146, 60, 0.75)");
    ctx.strokeStyle = ringGrad;
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.ellipse(midX, stageY, orbitR, orbitR * 0.52, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Radiant Golden Sun (Thái Dương)
    const sunR = minDim * 0.082 * alignP;
    const sunHalo = ctx.createRadialGradient(sunX, sunY, sunR * 0.2, sunX, sunY, sunR * 3.1);
    sunHalo.addColorStop(0, "rgba(255, 255, 240, 0.96)");
    sunHalo.addColorStop(0.28, "rgba(253, 224, 71, 0.78)");
    sunHalo.addColorStop(0.6, "rgba(251, 146, 60, 0.3)");
    sunHalo.addColorStop(1, "rgba(251, 146, 60, 0)");
    ctx.fillStyle = sunHalo;
    ctx.beginPath();
    ctx.arc(sunX, sunY, sunR * 3.1, 0, Math.PI * 2);
    ctx.fill();

    // Sun rays
    ctx.save();
    ctx.translate(sunX, sunY);
    ctx.rotate(t * 0.6);
    for (let i = 0; i < 12; i++) {
      ctx.rotate((Math.PI * 2) / 12);
      ctx.strokeStyle = "rgba(254, 240, 138, 0.62)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, -sunR * 1.15);
      ctx.lineTo(0, -sunR * (1.85 + 0.25 * Math.sin(t * 5 + i)));
      ctx.stroke();
    }
    ctx.restore();

    // Luminous Ice-Silver Moon (Thái Âm)
    const moonR = minDim * 0.078 * alignP;
    const moonHalo = ctx.createRadialGradient(moonX, moonY, moonR * 0.2, moonX, moonY, moonR * 3.0);
    moonHalo.addColorStop(0, "rgba(255, 255, 255, 0.96)");
    moonHalo.addColorStop(0.3, "rgba(186, 230, 253, 0.74)");
    moonHalo.addColorStop(0.62, "rgba(56, 189, 248, 0.28)");
    moonHalo.addColorStop(1, "rgba(56, 189, 248, 0)");
    ctx.fillStyle = moonHalo;
    ctx.beginPath();
    ctx.arc(moonX, moonY, moonR * 3.0, 0, Math.PI * 2);
    ctx.fill();

    // Crisp core discs
    ctx.fillStyle = "#fffbeb";
    ctx.beginPath();
    ctx.arc(sunX, sunY, sunR * 0.72, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#f0f9ff";
    ctx.beginPath();
    ctx.arc(moonX, moonY, moonR * 0.7, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    drawDaoSealRing(ctx, midX, stageY, minDim * 0.34 * alignP, -t * 0.28, "#fb923c", "#38bdf8", 0.52, 12);

    if (t >= alignT) {
      if (!state.burstFired) {
        state.burstFired = true;
        for (let k = 0; k < 44; k++) {
          const ang = Math.random() * Math.PI * 2;
          const spd = 120 + Math.random() * 340;
          cb.spawnMote(midX, stageY, Math.cos(ang) * spd, Math.sin(ang) * spd, k % 2 === 0 ? "#fde047" : "#7dd3fc", 3 + Math.random() * 4, 1.0 + Math.random() * 0.7, true);
        }
      }
      drawDualShockwaves(ctx, midX, stageY, diag * 0.54, t - alignT, "#fb923c", "#38bdf8");
    }

    updateAndDrawPetals(ctx, state.petals, width, height, dt, t, alignP, "ember");
  }

  // =========================================================================
  // REALM 8: ĐẠI THỪA KỲ — TINH HÀ ĐẠO LUÂN (Cosmic Galaxy & Astrolabe Wheels)
  // =========================================================================
  else if (major === 8) {
    const impactT = 0.3;
    const expand = easeOutQuint(t / 0.85);
    const starColors = ["#e0e7ff", "#93c5fd", "#fef08a", "#f0abfc"];

    // Swirling 4-Arm Spiral Galaxy (Tinh Hà)
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    const galGrad = ctx.createRadialGradient(midX, stageY, 8, midX, stageY, minDim * 0.52);
    galGrad.addColorStop(0, "rgba(255, 252, 235, 0.72)");
    galGrad.addColorStop(0.28, "rgba(129, 140, 248, 0.38)");
    galGrad.addColorStop(0.62, "rgba(56, 189, 248, 0.16)");
    galGrad.addColorStop(1, "rgba(79, 70, 229, 0)");
    ctx.fillStyle = galGrad;
    ctx.beginPath();
    ctx.arc(midX, stageY, minDim * 0.52, 0, Math.PI * 2);
    ctx.fill();

    for (const st of state.stars) {
      const armOffset = (st.arm / 4) * Math.PI * 2;
      const swirlA = armOffset + st.dist * 3.4 + t * st.speed + subAngleOffset;
      const rx = st.dist * diag * 0.44 * expand;
      const ry = st.dist * diag * 0.28 * expand;
      const sx = midX + Math.cos(swirlA) * rx;
      const sy = stageY + Math.sin(swirlA) * ry;
      const tw = 0.4 + 0.6 * Math.abs(Math.sin(t * 2.8 + st.phase));
      if (st.size > 2.4) {
        cb.drawFourPointStar(ctx, sx, sy, st.size * 1.5, t * 0.8 + st.phase, starColors[st.colorIdx], tw * 0.9);
      } else {
        ctx.fillStyle = starColors[st.colorIdx];
        ctx.globalAlpha = tw * 0.85;
        ctx.beginPath();
        ctx.arc(sx, sy, st.size, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;

    // 3 Tilted 3D Celestial Astrolabe / Dao Law Wheels (Thiên Đạo Luân)
    const wheels = [
      { rx: minDim * 0.34, ry: minDim * 0.14, tilt: 0.32, spd: 0.75, col: "rgba(165, 180, 252, 0.78)" },
      { rx: minDim * 0.31, ry: minDim * 0.13, tilt: -0.46, spd: -0.95, col: "rgba(254, 240, 138, 0.72)" },
      { rx: minDim * 0.22, ry: minDim * 0.22, tilt: 0, spd: 0.5, col: "rgba(125, 211, 252, 0.65)" },
    ];
    for (const wh of wheels) {
      ctx.save();
      ctx.translate(midX, stageY);
      ctx.rotate(wh.tilt + (wh.tilt === 0 ? t * wh.spd : 0));
      ctx.strokeStyle = wh.col;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(0, 0, wh.rx * expand, wh.ry * expand, 0, 0, Math.PI * 2);
      ctx.stroke();

      // Orbiting bright constellation node on each wheel
      const nodeA = t * wh.spd * 2.2;
      const nx = Math.cos(nodeA) * wh.rx * expand;
      const ny = Math.sin(nodeA) * wh.ry * expand;
      cb.drawFourPointStar(ctx, nx, ny, 9, t * 2, "#fef08a", 0.95);
      ctx.restore();
    }

    // Diagonal Shooting Meteors streaking across the cosmos
    for (const m of state.meteors) {
      const localT = (t + m.phase) % m.period;
      if (localT > 0.95) continue;
      const dist = localT * m.speed;
      const hx = m.startX + Math.cos(m.angle) * dist;
      const hy = m.startY + Math.sin(m.angle) * dist;
      const tx = hx - Math.cos(m.angle) * m.len;
      const ty = hy - Math.sin(m.angle) * m.len;
      const ma = Math.sin((localT / 0.95) * Math.PI) * 0.85;
      const mg = ctx.createLinearGradient(hx, hy, tx, ty);
      mg.addColorStop(0, `rgba(255, 255, 255, ${ma.toFixed(3)})`);
      mg.addColorStop(0.35, `rgba(165, 180, 252, ${(ma * 0.7).toFixed(3)})`);
      mg.addColorStop(1, "rgba(129, 140, 248, 0)");
      ctx.strokeStyle = mg;
      ctx.lineWidth = 2.6;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(hx, hy);
      ctx.lineTo(tx, ty);
      ctx.stroke();
    }
    ctx.restore();

    drawDaoSealRing(ctx, midX, stageY, minDim * 0.39 * expand, t * 0.25, "#a5b4fc", "#fef08a", 0.55, 16);

    if (t >= impactT) {
      if (!state.burstFired) {
        state.burstFired = true;
        for (let k = 0; k < 48; k++) {
          const ang = Math.random() * Math.PI * 2;
          const spd = 120 + Math.random() * 380;
          cb.spawnMote(midX, stageY, Math.cos(ang) * spd, Math.sin(ang) * spd, starColors[k % 4], 3 + Math.random() * 4, 1.0 + Math.random() * 0.7, true);
        }
      }
      drawDualShockwaves(ctx, midX, stageY, diag * 0.56, t - impactT, "#a5b4fc", "#fef08a");
    }
  }

  // =========================================================================
  // REALM 9: ĐỘ KIẾP KỲ — TRẢM THIÊN LÔI KIẾM (Thunder Sword Shatters Sky!)
  // =========================================================================
  else if (major === 9) {
    const impactT = 0.26;

    // Ascending Violet-Gold Sovereign Thunder Halo
    if (t >= impactT) {
      const haloP = easeOutQuint((t - impactT) / 0.75);
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      const hg = ctx.createRadialGradient(midX, stageY, 10, midX, stageY, minDim * 0.48);
      hg.addColorStop(0, `rgba(255, 250, 240, ${(0.52 * haloP).toFixed(3)})`);
      hg.addColorStop(0.35, `rgba(192, 132, 252, ${(0.36 * haloP).toFixed(3)})`);
      hg.addColorStop(0.7, `rgba(56, 189, 248, ${(0.18 * haloP).toFixed(3)})`);
      hg.addColorStop(1, "rgba(168, 85, 247, 0)");
      ctx.fillStyle = hg;
      ctx.beginPath();
      ctx.arc(midX, stageY, minDim * 0.48, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      drawDaoSealRing(ctx, midX, stageY, minDim * 0.35 * haloP, t * 0.62, "#d8b4fe", "#fef08a", 0.72, 12);
      drawDaoSealRing(ctx, midX, stageY, minDim * 0.25 * haloP, -t * 0.9, "#7dd3fc", "#e9d5ff", 0.55, 8);
    }

    // Colossal Celestial Thunder Immortal Sword Cleaving Diagonally (0 -> 1.2s)
    if (t < 1.25) {
      const slashP = clamp01(t / 0.32);
      const easeSlash = easeOutQuint(slashP);
      const swordFade = t < 0.65 ? 1 : 1 - clamp01((t - 0.65) / 0.6);
      const diagLen = diag * 0.62;
      const slashAng = Math.PI * 0.72;
      const sx = midX - Math.cos(slashAng) * diagLen * 0.56;
      const sy = stageY - Math.sin(slashAng) * diagLen * 0.56;
      const ex = midX + Math.cos(slashAng) * diagLen * 0.42;
      const ey = stageY + Math.sin(slashAng) * diagLen * 0.42;
      const curX = sx + (ex - sx) * easeSlash;
      const curY = sy + (ey - sy) * easeSlash;

      // Blazing Violet-Gold Thunder Sword Rift
      if (t >= 0.08) {
        const riftA = (1 - clamp01((t - 0.38) / 0.85)) * clamp01((t - 0.08) / 0.14);
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        ctx.lineCap = "round";
        const rx1 = midX - Math.cos(slashAng) * diagLen * 0.85;
        const ry1 = stageY - Math.sin(slashAng) * diagLen * 0.85;
        const rx2 = midX + Math.cos(slashAng) * diagLen * 0.85;
        const ry2 = stageY + Math.sin(slashAng) * diagLen * 0.85;
        ctx.strokeStyle = `rgba(192, 132, 252, ${(0.58 * riftA).toFixed(3)})`;
        ctx.lineWidth = 38 * riftA;
        ctx.beginPath();
        ctx.moveTo(rx1, ry1);
        ctx.lineTo(rx2, ry2);
        ctx.stroke();
        ctx.strokeStyle = `rgba(125, 211, 252, ${(0.82 * riftA).toFixed(3)})`;
        ctx.lineWidth = 14 * riftA;
        ctx.stroke();
        ctx.strokeStyle = `rgba(255, 255, 255, ${(0.98 * riftA).toFixed(3)})`;
        ctx.lineWidth = 4.5 * riftA;
        ctx.stroke();
        ctx.restore();
      }

      ctx.save();
      ctx.translate(curX, curY);
      ctx.rotate(slashAng - Math.PI * 0.5);
      cb.drawImmortalSword(ctx, minDim * 0.58, "celestial", swordFade, t);
      ctx.restore();
    }

    // Live crackling violet-gold thunder arcs around the broken tribulation barrier
    if (t >= impactT && Math.random() < dt * 7.5) {
      const a1 = Math.random() * Math.PI * 2;
      const r1 = minDim * (0.28 + Math.random() * 0.25);
      const x1 = midX + Math.cos(a1) * r1;
      const y1 = stageY + Math.sin(a1) * r1;
      const a2 = a1 + (Math.random() - 0.5) * 1.4;
      const x2 = midX + Math.cos(a2) * (r1 * 0.55);
      const y2 = stageY + Math.sin(a2) * (r1 * 0.55);
      cb.spawnBolt(x1, y1, x2, y2, Math.random() < 0.55 ? "#d8b4fe" : "#fde047", 2.6);
    }

    if (t >= impactT) {
      if (!state.burstFired) {
        state.burstFired = true;
        for (let k = 0; k < 50; k++) {
          const ang = Math.random() * Math.PI * 2;
          const spd = 140 + Math.random() * 440;
          cb.spawnMote(midX, stageY, Math.cos(ang) * spd, Math.sin(ang) * spd, k % 2 === 0 ? "#e9d5ff" : "#fde047", 3 + Math.random() * 4.5, 0.8 + Math.random() * 0.7, true);
        }
      }
      drawDualShockwaves(ctx, midX, stageY, diag * 0.58, t - impactT, "#d8b4fe", "#fef08a");
      updateAndDrawShards(ctx, shatter, dt, t - impactT, "rgba(216, 180, 254, 0.82)", 0.78);
    }
  }

  // =========================================================================
  // REALM 10: PHI THĂNG TIÊN GIỚI — BẠCH NHẬT PHI THĂNG (Immortal Gate & Golden Lotus!)
  // =========================================================================
  else {
    const impactT = 0.24;
    const ascendP = easeOutQuint(t / 0.88);

    // 1. Nam Thiên Môn Parting Golden Sunbeams + Eternal Ascension Light Pillar
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    const pillarW = Math.min(width * 0.46, 480) * (0.72 + 0.28 * ascendP);
    const pGrad = ctx.createLinearGradient(midX - pillarW * 0.5, 0, midX + pillarW * 0.5, 0);
    pGrad.addColorStop(0, "rgba(253, 224, 71, 0)");
    pGrad.addColorStop(0.25, `rgba(253, 224, 71, ${(0.18 * ascendP).toFixed(3)})`);
    pGrad.addColorStop(0.5, `rgba(255, 253, 232, ${(0.34 * ascendP).toFixed(3)})`);
    pGrad.addColorStop(0.75, `rgba(249, 168, 212, ${(0.16 * ascendP).toFixed(3)})`);
    pGrad.addColorStop(1, "rgba(103, 232, 249, 0)");
    ctx.fillStyle = pGrad;
    ctx.fillRect(midX - pillarW * 0.5, 0, pillarW, height);

    // Radiating Heavenly Sunbeams from top center
    const beamCount = 9;
    for (let b = 0; b < beamCount; b++) {
      const ang = -0.78 + (b / (beamCount - 1)) * 1.56 + Math.sin(t * 0.6 + b) * 0.03;
      ctx.save();
      ctx.translate(midX, -30);
      ctx.rotate(ang);
      const bg = ctx.createLinearGradient(0, 0, 0, height * 1.1);
      bg.addColorStop(0, `rgba(255, 250, 214, ${(0.18 * ascendP).toFixed(3)})`);
      bg.addColorStop(0.65, `rgba(253, 224, 71, ${(0.06 * ascendP).toFixed(3)})`);
      bg.addColorStop(1, "rgba(253, 224, 71, 0)");
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.moveTo(-14, 0);
      ctx.lineTo(14, 0);
      ctx.lineTo(68, height * 1.15);
      ctx.lineTo(-68, height * 1.15);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();

    // 2. Blooming Sacred Golden Lotus Mandala
    cb.drawSacredLotusMandala(ctx, midX, stageY, minDim * 0.37, ascendP, t);

    // 3. Twin Celestial Immortal Swords Saluting Symmetrically on Left & Right Flanks!
    const flankX = Math.min(width * 0.28, 300) * ascendP;
    const hoverY = Math.sin(t * 2.4) * 10;
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.translate(midX + side * flankX, stageY + 55 + hoverY);
      // Point gracefully upward & slightly outward
      ctx.rotate(Math.PI + side * 0.16);
      cb.drawImmortalSword(ctx, minDim * 0.38, "celestial", 0.9 * ascendP, t + side);
      ctx.restore();
    }

    if (t >= impactT) {
      if (!state.burstFired) {
        state.burstFired = true;
        for (let k = 0; k < 52; k++) {
          const ang = Math.random() * Math.PI * 2;
          const spd = 120 + Math.random() * 440;
          cb.spawnMote(midX, stageY, Math.cos(ang) * spd, Math.sin(ang) * spd, k % 2 === 0 ? "#fef08a" : "#fbcfe8", 3.2 + Math.random() * 4.5, 0.9 + Math.random() * 0.8, true);
        }
      }
      drawDualShockwaves(ctx, midX, stageY, diag * 0.58, t - impactT, "#fde047", "#f9a8d4");
      updateAndDrawShards(ctx, shatter, dt, t - impactT, "rgba(254, 240, 138, 0.78)", 0.65);
    }

    // 4. Graceful 3D Peach Blossom Petals filling the Immortal Realm
    updateAndDrawPetals(ctx, state.petals, width, height, dt, t, ascendP, "petal");
  }

  // =========================================================================
  // AMBIENT RISING 4-POINT CELESTIAL STARDUST (colored to match each realm!)
  // =========================================================================
  if (Math.random() < dt * 22) {
    cb.spawnMote(
      midX + (Math.random() - 0.5) * width * 0.85,
      height + 10,
      (Math.random() - 0.5) * 34,
      -(55 + Math.random() * 115),
      Math.random() < 0.55 ? theme.accentHex : theme.secondaryHex,
      2.4 + Math.random() * 3.2,
      1.35 + Math.random() * 1.1,
      true
    );
  }

  // =========================================================================
  // CRISP SCENE-CUT TRANSITION FLASH (0 -> 0.34s) WHEN ENTERING NEW REALM FRAME!
  // =========================================================================
  if (t < 0.36) {
    const flashA = Math.pow(1 - t / 0.36, 2.2) * 0.78;
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    const fGrad = ctx.createRadialGradient(midX, stageY, 10, midX, stageY, diag * 0.65);
    fGrad.addColorStop(0, `rgba(255, 255, 255, ${flashA.toFixed(3)})`);
    fGrad.addColorStop(0.45, theme.accentHex);
    fGrad.addColorStop(1, "rgba(255, 255, 255, 0)");
    ctx.globalAlpha = flashA;
    ctx.fillStyle = fGrad;
    ctx.fillRect(-30, -30, width + 60, height + 60);
    ctx.restore();
  }
}

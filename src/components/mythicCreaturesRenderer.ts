"use client";

import {
  DRAGON_BODY_H,
  DRAGON_BODY_W,
  DRAGON_CLAW_H,
  DRAGON_CLAW_W,
  DRAGON_HEAD_H,
  DRAGON_HEAD_W,
  SOVEREIGN_BODY_IMG,
  SOVEREIGN_CLAW_IMG,
  SOVEREIGN_HEAD_IMG,
} from "@/lib/thienDaoDragonRig";
import { REALM_BREAKTHROUGH_THEME_LIST } from "@/lib/realmBreakthroughThemes";

export type MythicBirdKind =
  | "phoenix-fire"
  | "phoenix-frost"
  | "phoenix-prism"
  | "phoenix-gold"
  | "crane-jade";

export type MythicDragonPalette = "emerald" | "gold" | "violet" | "astral";

interface CachedImage {
  img: HTMLImageElement;
  ready: boolean;
}

const imageCache = new Map<string, CachedImage>();

const BIRD_URLS: Record<MythicBirdKind, string> = {
  "phoenix-fire": "/images/realms/phoenix-fire.webp",
  "phoenix-frost": "/images/realms/phoenix-frost.webp",
  "phoenix-prism": "/images/realms/phoenix-prism.webp",
  "phoenix-gold": "/images/realms/phoenix-gold.webp",
  "crane-jade": "/images/realms/crane-jade.webp",
};

const REALM_REQUIRED_BIRDS: Record<number, MythicBirdKind[]> = {
  1: [],
  2: ["crane-jade"],
  3: ["phoenix-fire"],
  4: ["phoenix-frost"],
  5: [],
  6: ["phoenix-prism"],
  7: ["phoenix-fire", "phoenix-frost"],
  8: [],
  9: [],
  10: ["phoenix-gold"],
};

export function getCachedAsset(url: string): CachedImage {
  const existing = imageCache.get(url);
  if (existing) return existing;
  const img = new Image();
  img.decoding = "async";
  const entry: CachedImage = { img, ready: false };
  img.onload = () => {
    entry.ready = true;
  };
  img.src = url;
  if (img.complete && img.naturalWidth > 0) {
    entry.ready = true;
  }
  imageCache.set(url, entry);
  return entry;
}

/** Preload realm painting + mythic sprites ahead of time so scene cut is instant */
export function preloadRealmCinemaAssets(majorIndex?: number | null, preloadAll = false) {
  if (typeof window === "undefined") return;
  getDragonBaseRig();
  if (preloadAll) {
    for (const item of REALM_BREAKTHROUGH_THEME_LIST) {
      getCachedAsset(item.backdropUrl);
    }
    (Object.keys(BIRD_URLS) as MythicBirdKind[]).forEach((k) => {
      getCachedAsset(BIRD_URLS[k]);
    });
    return;
  }
  const idx = Math.max(1, Math.min(10, Math.round(majorIndex || 10)));
  getCachedAsset(`/images/realms/realm-${idx}.webp`);
  for (const bird of REALM_REQUIRED_BIRDS[idx] || []) {
    getCachedAsset(BIRD_URLS[bird]);
  }
}

// ============================================================================
// 1. CINEMA REALM BACKDROP RENDERER (Ken Burns Zoom + Volumetric Light)
// ============================================================================
export function drawRealmBackdropCinema(
  ctx: CanvasRenderingContext2D,
  majorIndex: number,
  width: number,
  height: number,
  t: number,
  zoomMode: "in" | "out" | "panUp",
  accentRgba: string,
  secondaryRgba: string
) {
  const url = `/images/realms/realm-${Math.max(1, Math.min(10, majorIndex))}.webp`;
  const asset = getCachedAsset(url);
  if (!asset.ready || asset.img.naturalWidth === 0) return;

  const iw = asset.img.naturalWidth;
  const ih = asset.img.naturalHeight;
  const coverScale = Math.max((width + 72) / iw, (height + 72) / ih);

  // Smooth slow 4.5s cinematic camera dolly motion (no abrupt stops)
  const motionP = 1 - Math.exp(-t * 0.36);
  let zoom = 1.06;
  let panX = Math.sin(t * 0.35) * 10;
  let panY = 0;

  if (zoomMode === "in") {
    zoom = 1.03 + motionP * 0.11;
    panY = -motionP * 14;
  } else if (zoomMode === "out") {
    zoom = 1.15 - motionP * 0.1;
    panY = (1 - motionP) * 12;
  } else {
    zoom = 1.07 + motionP * 0.06;
    panY = 26 - motionP * 42;
  }

  const dw = iw * coverScale * zoom;
  const dh = ih * coverScale * zoom;
  const dx = (width - dw) * 0.5 + panX;
  const dy = (height - dh) * 0.5 + panY;

  const fadeIn = Math.min(1, t / 0.38);
  ctx.save();
  ctx.globalAlpha = fadeIn;
  ctx.drawImage(asset.img, dx, dy, dw, dh);

  // Soft animated atmospheric light glow pulsing over the painting
  const breathe = 0.18 + 0.08 * Math.sin(t * 2.1);
  ctx.globalCompositeOperation = "lighter";
  const glowGrad = ctx.createRadialGradient(
    width * 0.5,
    height * 0.42,
    10,
    width * 0.5,
    height * 0.45,
    Math.max(width, height) * 0.62
  );
  glowGrad.addColorStop(0, accentRgba);
  glowGrad.addColorStop(0.55, secondaryRgba);
  glowGrad.addColorStop(1, "rgba(0, 0, 0, 0)");
  ctx.globalAlpha = breathe * fadeIn;
  ctx.fillStyle = glowGrad;
  ctx.fillRect(-36, -36, width + 72, height + 72);
  ctx.restore();

  // Theatrical vignette + subtle top/bottom contrast scrims so calligraphy & UI always pop crisply
  ctx.save();
  const topScrim = ctx.createLinearGradient(0, 0, 0, height * 0.28);
  topScrim.addColorStop(0, "rgba(4, 6, 14, 0.72)");
  topScrim.addColorStop(0.55, "rgba(4, 6, 14, 0.24)");
  topScrim.addColorStop(1, "rgba(4, 6, 14, 0)");
  ctx.fillStyle = topScrim;
  ctx.fillRect(-36, -36, width + 72, height * 0.32 + 36);

  const botScrim = ctx.createLinearGradient(0, height * 0.66, 0, height);
  botScrim.addColorStop(0, "rgba(4, 6, 14, 0)");
  botScrim.addColorStop(0.65, "rgba(4, 6, 14, 0.38)");
  botScrim.addColorStop(1, "rgba(4, 6, 14, 0.76)");
  ctx.fillStyle = botScrim;
  ctx.fillRect(-36, height * 0.64, width + 72, height * 0.4 + 36);

  const vig = ctx.createRadialGradient(
    width * 0.5,
    height * 0.48,
    Math.min(width, height) * 0.32,
    width * 0.5,
    height * 0.48,
    Math.hypot(width, height) * 0.62
  );
  vig.addColorStop(0, "rgba(0, 0, 0, 0)");
  vig.addColorStop(1, "rgba(3, 5, 12, 0.54)");
  ctx.fillStyle = vig;
  ctx.fillRect(-36, -36, width + 72, height + 72);
  ctx.restore();
}

// ============================================================================
// 2. ARTICULATED 3-PIECE FLAPPING MYTHIC BIRD ENGINE (Phoenixes & Immortal Cranes)
// ============================================================================
export interface FlappingBirdOptions {
  kind: MythicBirdKind;
  x: number;
  y: number;
  wingspanPx: number;
  /** Facing angle in radians (0 = facing straight UP, +PI/2 = facing RIGHT) */
  angleRad: number;
  /** Current time for smooth wing-beat & tail-ribbon waves */
  t: number;
  flapSpeed?: number;
  flapPhaseOffset?: number;
  /** 0..1 amplitude of wingbeat (e.g., 1.0 = powerful flap, 0.35 = majestic wide glide) */
  flapAmp?: number;
  alpha?: number;
  glowColor?: string;
  trailColorA?: string;
  trailColorB?: string;
  showTailRibbons?: boolean;
}

export function drawFlappingMythicBird(
  ctx: CanvasRenderingContext2D,
  opts: FlappingBirdOptions
) {
  const alpha = opts.alpha ?? 1;
  if (alpha <= 0.015 || opts.wingspanPx < 12) return;

  const asset = getCachedAsset(BIRD_URLS[opts.kind]);
  if (!asset.ready || asset.img.naturalWidth === 0) return;

  const img = asset.img;
  const sw = img.naturalWidth;
  const sh = img.naturalHeight;
  const drawW = opts.wingspanPx;
  const drawH = drawW * (sh / sw);

  const flapSpeed = opts.flapSpeed ?? 5.6;
  const flapAmp = opts.flapAmp ?? 1.0;
  const flapPhase = opts.t * flapSpeed + (opts.flapPhaseOffset ?? 0);
  // Asymmetric bird wingstroke: snappy powerful downstroke, graceful floaty upstroke
  const flapWave = Math.sin(flapPhase) + 0.18 * Math.sin(flapPhase * 2 - 0.5);
  const flapRot = flapWave * 0.24 * flapAmp;
  const wingForeshorten = 1 - (0.16 + 0.12 * Math.abs(Math.sin(flapPhase))) * flapAmp + 0.14 * flapAmp;
  const wingLiftScaleY = 1 + flapWave * 0.085 * flapAmp;

  const glowColor =
    opts.glowColor ??
    (opts.kind === "phoenix-fire"
      ? "rgba(255, 146, 52, 0.45)"
      : opts.kind === "phoenix-gold"
        ? "rgba(255, 224, 102, 0.5)"
        : opts.kind === "phoenix-frost"
          ? "rgba(96, 208, 255, 0.46)"
          : opts.kind === "phoenix-prism"
            ? "rgba(196, 132, 255, 0.44)"
            : "rgba(156, 246, 238, 0.38)");

  const trailA = opts.trailColorA ?? glowColor;
  const trailB = opts.trailColorB ?? "rgba(255, 248, 220, 0.55)";

  ctx.save();
  ctx.translate(opts.x, opts.y);
  ctx.rotate(opts.angleRad);

  // Subtle vertical body bob counter-phase to wing downstroke (realistic aerodynamics!)
  const bodyBob = -flapWave * drawH * 0.018 * flapAmp;
  ctx.translate(0, bodyBob);

  // 1. Radiant Mythic Aureole Halo behind the wings
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  ctx.globalAlpha = alpha * (0.72 + 0.18 * Math.sin(flapPhase));
  const haloR = drawW * 0.46;
  const hGrad = ctx.createRadialGradient(0, -drawH * 0.04, drawW * 0.04, 0, 0, haloR);
  hGrad.addColorStop(0, "rgba(255, 254, 242, 0.62)");
  hGrad.addColorStop(0.32, glowColor);
  hGrad.addColorStop(1, "rgba(0, 0, 0, 0)");
  ctx.fillStyle = hGrad;
  ctx.beginPath();
  ctx.arc(0, 0, haloR, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // 2. Flowing Luminous Spirit / Flame Tail Ribbons streaming behind the bird (+Y)
  if (opts.showTailRibbons !== false) {
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.lineCap = "round";
    const ribbonCount = opts.kind === "crane-jade" ? 3 : 5;
    for (let r = 0; r < ribbonCount; r++) {
      const spread = (r - (ribbonCount - 1) * 0.5) / Math.max(1, ribbonCount - 1);
      const rLen = drawH * (0.58 + (1 - Math.abs(spread)) * 0.42);
      const startX = spread * drawW * 0.08;
      const startY = drawH * 0.16;
      const w1 = Math.sin(opts.t * 6.2 + r * 1.3 + (opts.flapPhaseOffset ?? 0)) * drawW * 0.085;
      const w2 = Math.cos(opts.t * 4.8 - r * 1.1 + (opts.flapPhaseOffset ?? 0)) * drawW * 0.125;
      const endX = startX + spread * drawW * 0.22 + w2;
      const endY = startY + rLen;

      const rGrad = ctx.createLinearGradient(startX, startY, endX, endY);
      rGrad.addColorStop(0, trailB);
      rGrad.addColorStop(0.45, trailA);
      rGrad.addColorStop(1, "rgba(255, 255, 255, 0)");

      ctx.strokeStyle = rGrad;
      ctx.globalAlpha = alpha * (0.72 - Math.abs(spread) * 0.24);
      ctx.lineWidth = Math.max(2.2, drawW * (0.015 - Math.abs(spread) * 0.004));
      ctx.beginPath();
      ctx.moveTo(startX, startY);
      ctx.bezierCurveTo(
        startX + spread * drawW * 0.09 + w1,
        startY + rLen * 0.36,
        startX + spread * drawW * 0.16 - w1 * 0.7,
        startY + rLen * 0.72,
        endX,
        endY
      );
      ctx.stroke();
    }
    ctx.restore();
  }

  // 3. Articulated 3-Part Wing-Flapping Sprite Draw (with seamless 2% shoulder overlap)
  // Left Wing source: [0 .. 0.405 * sw], Right Wing source: [0.595 * sw .. sw], Body: [0.385 .. 0.615]
  const leftSplitU = 0.405;
  const rightSplitU = 0.595;
  const bodyLeftU = 0.385;
  const bodyRightU = 0.615;
  const shoulderY = -drawH * 0.06;

  const drawBirdPass = (passAlpha: number, composite: GlobalCompositeOperation) => {
    ctx.save();
    ctx.globalCompositeOperation = composite;
    ctx.globalAlpha = passAlpha;

    // LEFT WING pivoting around left shoulder
    const lPivotX = (leftSplitU - 0.5) * drawW;
    ctx.save();
    ctx.translate(lPivotX, shoulderY);
    ctx.rotate(flapRot);
    ctx.scale(wingForeshorten, wingLiftScaleY);
    ctx.drawImage(
      img,
      0,
      0,
      sw * leftSplitU,
      sh,
      -leftSplitU * drawW,
      -drawH * 0.5 - shoulderY,
      leftSplitU * drawW,
      drawH
    );
    ctx.restore();

    // RIGHT WING pivoting around right shoulder
    const rPivotX = (rightSplitU - 0.5) * drawW;
    const rSpanU = 1 - rightSplitU;
    ctx.save();
    ctx.translate(rPivotX, shoulderY);
    ctx.rotate(-flapRot);
    ctx.scale(wingForeshorten, wingLiftScaleY);
    ctx.drawImage(
      img,
      sw * rightSplitU,
      0,
      sw * rSpanU,
      sh,
      0,
      -drawH * 0.5 - shoulderY,
      rSpanU * drawW,
      drawH
    );
    ctx.restore();

    // CENTER BODY, CROWN CREST & TAIL PLUMES (drawn cleanly over shoulder seams)
    const bodySpanU = bodyRightU - bodyLeftU;
    ctx.drawImage(
      img,
      sw * bodyLeftU,
      0,
      sw * bodySpanU,
      sh,
      (bodyLeftU - 0.5) * drawW,
      -drawH * 0.5,
      bodySpanU * drawW,
      drawH
    );

    ctx.restore();
  };

  // Solid crisp feather pass
  drawBirdPass(alpha, "source-over");
  // Subtle radiant gold/cyan rim-light bloom pass so feathers genuinely glow!
  drawBirdPass(alpha * (0.22 + 0.1 * Math.sin(flapPhase + 0.6)), "lighter");

  ctx.restore();
}

// ============================================================================
// 3. DEDICATED COLOR-GRADED WEBGL ARTICULATED DRAGON ENGINE
// ============================================================================
interface DragonBaseRig {
  body: HTMLImageElement;
  head: HTMLImageElement;
  claw: HTMLImageElement;
  ready: boolean;
}

let baseDragonRig: DragonBaseRig | null = null;

function getDragonBaseRig(): DragonBaseRig {
  if (baseDragonRig) return baseDragonRig;
  const body = new Image();
  const head = new Image();
  const claw = new Image();
  const rig: DragonBaseRig = { body, head, claw, ready: false };
  let loaded = 0;
  const check = () => {
    loaded += 1;
    if (loaded >= 3) rig.ready = true;
  };
  body.onload = check;
  head.onload = check;
  claw.onload = check;
  body.src = SOVEREIGN_BODY_IMG;
  head.src = SOVEREIGN_HEAD_IMG;
  claw.src = SOVEREIGN_CLAW_IMG;
  if (body.complete && head.complete && claw.complete) rig.ready = true;
  baseDragonRig = rig;
  return rig;
}

interface DragonPaletteSpec {
  tintRgb: [number, number, number];
  rimRgb: [number, number, number];
  auraRgba: string;
  ribbonA: string;
  ribbonB: string;
  eyeCore: string;
  pearlMid: string;
  blendStrength: number;
}

const DRAGON_PALETTES: Record<MythicDragonPalette, DragonPaletteSpec> = {
  emerald: {
    tintRgb: [0.24, 0.96, 0.72],
    rimRgb: [0.45, 0.98, 1.0],
    auraRgba: "rgba(52, 211, 153, 0.24)",
    ribbonA: "rgba(103, 232, 249, 0.65)",
    ribbonB: "rgba(110, 231, 183, 0.58)",
    eyeCore: "rgba(120, 255, 224, 0.95)",
    pearlMid: "rgba(52, 211, 153, 0.72)",
    blendStrength: 0.64,
  },
  gold: {
    tintRgb: [1.0, 0.86, 0.44],
    rimRgb: [1.0, 0.96, 0.76],
    auraRgba: "rgba(250, 204, 21, 0.26)",
    ribbonA: "rgba(254, 240, 138, 0.68)",
    ribbonB: "rgba(251, 191, 36, 0.58)",
    eyeCore: "rgba(255, 118, 56, 0.95)",
    pearlMid: "rgba(253, 224, 71, 0.78)",
    blendStrength: 0.34,
  },
  violet: {
    tintRgb: [0.76, 0.48, 1.0],
    rimRgb: [0.58, 0.88, 1.0],
    auraRgba: "rgba(192, 132, 252, 0.28)",
    ribbonA: "rgba(216, 180, 254, 0.68)",
    ribbonB: "rgba(125, 211, 252, 0.62)",
    eyeCore: "rgba(232, 121, 249, 0.96)",
    pearlMid: "rgba(192, 132, 252, 0.76)",
    blendStrength: 0.66,
  },
  astral: {
    tintRgb: [0.42, 0.68, 1.0],
    rimRgb: [1.0, 0.92, 0.62],
    auraRgba: "rgba(129, 140, 248, 0.26)",
    ribbonA: "rgba(165, 180, 252, 0.68)",
    ribbonB: "rgba(254, 240, 138, 0.62)",
    eyeCore: "rgba(125, 211, 252, 0.96)",
    pearlMid: "rgba(129, 140, 248, 0.76)",
    blendStrength: 0.6,
  },
};

/** Cached palette-tinted head & claw offscreen canvases (computed once per palette = 0ms runtime cost!) */
const tintedPartsCache = new Map<
  MythicDragonPalette,
  { head: HTMLCanvasElement; claw: HTMLCanvasElement }
>();

function createTintedCanvas(
  img: HTMLImageElement,
  spec: DragonPaletteSpec
): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = img.naturalWidth || 256;
  c.height = img.naturalHeight || 256;
  const g = c.getContext("2d");
  if (!g) return c;
  g.drawImage(img, 0, 0);
  if (spec.blendStrength <= 0.05) return c;
  const imgData = g.getImageData(0, 0, c.width, c.height);
  const d = imgData.data;
  const [tr, tg, tb] = spec.tintRgb;
  const [rr, rg, rb] = spec.rimRgb;
  const mix = spec.blendStrength;
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] < 4) continue;
    const r = d[i] / 255;
    const gr = d[i + 1] / 255;
    const b = d[i + 2] / 255;
    const lum = 0.299 * r + 0.587 * gr + 0.114 * b;
    const hi = Math.max(0, (lum - 0.62) / 0.38);
    const nr = (r * (1 - mix) + lum * 1.18 * tr * mix) + hi * 0.25 * rr;
    const ng = (gr * (1 - mix) + lum * 1.18 * tg * mix) + hi * 0.25 * rg;
    const nb = (b * (1 - mix) + lum * 1.18 * tb * mix) + hi * 0.25 * rb;
    d[i] = Math.min(255, Math.round(nr * 255));
    d[i + 1] = Math.min(255, Math.round(ng * 255));
    d[i + 2] = Math.min(255, Math.round(nb * 255));
  }
  g.putImageData(imgData, 0, 0);
  return c;
}

function getTintedDragonParts(
  rig: DragonBaseRig,
  palette: MythicDragonPalette
): { head: CanvasImageSource; claw: CanvasImageSource } {
  if (palette === "gold") {
    return { head: rig.head, claw: rig.claw };
  }
  const existing = tintedPartsCache.get(palette);
  if (existing) return existing;
  const spec = DRAGON_PALETTES[palette];
  const created = {
    head: createTintedCanvas(rig.head, spec),
    claw: createTintedCanvas(rig.claw, spec),
  };
  tintedPartsCache.set(palette, created);
  return created;
}

const MYTHIC_DRAGON_VERT = `
attribute vec2 a_pos;
attribute vec2 a_uv;
uniform vec2 u_res;
varying vec2 v_uv;
void main() {
  vec2 clip = (a_pos / u_res) * 2.0 - 1.0;
  gl_Position = vec4(clip.x, -clip.y, 0.0, 1.0);
  v_uv = a_uv;
}
`;

const MYTHIC_DRAGON_FRAG = `
precision mediump float;
uniform sampler2D u_tex;
uniform float u_time;
uniform float u_alpha;
uniform vec3 u_tint;
uniform vec3 u_rim;
uniform float u_mix;
varying vec2 v_uv;

void main() {
  vec4 c = texture2D(u_tex, v_uv);
  if (c.a < 0.015) discard;
  vec3 rgb = c.rgb / max(c.a, 0.001);

  float lum = dot(rgb, vec3(0.299, 0.587, 0.114));
  vec3 graded = lum * 1.22 * u_tint;
  rgb = mix(rgb, graded, u_mix);

  // Specular scale sheen gliding down the dragon's spine
  float waveA = 0.5 + 0.5 * sin(v_uv.x * 15.0 - u_time * 5.2);
  float gleam = pow(waveA, 4.0) * 0.34 * exp(-pow((v_uv.y - 0.50) * 3.0, 2.0));

  // Dorsal spirit rim light
  float dorsalMask = smoothstep(0.48, 0.12, v_uv.y);
  float rimWave = 0.16 + 0.28 * pow(0.5 + 0.5 * sin(v_uv.x * 18.0 - u_time * 6.4 + 1.2), 3.0);

  // Tail spirit flame tip
  float tailGlow = smoothstep(0.18, 0.0, v_uv.x) * (0.28 + 0.12 * sin(u_time * 7.0));

  rgb += u_rim * (gleam + rimWave * dorsalMask + tailGlow);

  float a = c.a * u_alpha;
  gl_FragColor = vec4(clamp(rgb, 0.0, 1.0) * a, a);
}
`;

interface MythicDragonGL {
  canvas: HTMLCanvasElement;
  gl: WebGLRenderingContext;
  program: WebGLProgram;
  vbo: WebGLBuffer;
  tex: WebGLTexture;
  texUploaded: boolean;
  aPos: number;
  aUv: number;
  uRes: WebGLUniformLocation | null;
  uTime: WebGLUniformLocation | null;
  uAlpha: WebGLUniformLocation | null;
  uTint: WebGLUniformLocation | null;
  uRim: WebGLUniformLocation | null;
  uMix: WebGLUniformLocation | null;
  verts: Float32Array;
}

let mythicGL: MythicDragonGL | null | undefined = undefined;

function getMythicDragonGL(): MythicDragonGL | null {
  if (mythicGL !== undefined) return mythicGL;
  if (typeof document === "undefined") {
    mythicGL = null;
    return null;
  }
  try {
    const canvas = document.createElement("canvas");
    const gl = canvas.getContext("webgl", {
      alpha: true,
      premultipliedAlpha: true,
      antialias: true,
      depth: false,
      stencil: false,
      powerPreference: "high-performance",
    });
    if (!gl) {
      mythicGL = null;
      return null;
    }
    const compile = (type: number, src: string) => {
      const sh = gl.createShader(type);
      if (!sh) return null;
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
        gl.deleteShader(sh);
        return null;
      }
      return sh;
    };
    const vs = compile(gl.VERTEX_SHADER, MYTHIC_DRAGON_VERT);
    const fs = compile(gl.FRAGMENT_SHADER, MYTHIC_DRAGON_FRAG);
    if (!vs || !fs) {
      mythicGL = null;
      return null;
    }
    const program = gl.createProgram();
    if (!program) {
      mythicGL = null;
      return null;
    }
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      mythicGL = null;
      return null;
    }
    const vbo = gl.createBuffer();
    const tex = gl.createTexture();
    if (!vbo || !tex) {
      mythicGL = null;
      return null;
    }
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);

    mythicGL = {
      canvas,
      gl,
      program,
      vbo,
      tex,
      texUploaded: false,
      aPos: gl.getAttribLocation(program, "a_pos"),
      aUv: gl.getAttribLocation(program, "a_uv"),
      uRes: gl.getUniformLocation(program, "u_res"),
      uTime: gl.getUniformLocation(program, "u_time"),
      uAlpha: gl.getUniformLocation(program, "u_alpha"),
      uTint: gl.getUniformLocation(program, "u_tint"),
      uRim: gl.getUniformLocation(program, "u_rim"),
      uMix: gl.getUniformLocation(program, "u_mix"),
      verts: new Float32Array(256 * 4),
    };
    return mythicGL;
  } catch {
    mythicGL = null;
    return null;
  }
}

interface SpineVert {
  x: number;
  y: number;
  tx: number;
  ty: number;
  ang: number;
}

const SPINE_COUNT = 54;
const scratchNodes: SpineVert[] = Array.from({ length: SPINE_COUNT }, () => ({
  x: 0,
  y: 0,
  tx: 1,
  ty: 0,
  ang: 0,
}));
const scratchScales = new Float32Array(SPINE_COUNT);

export interface MythicDragonOptions {
  width: number;
  height: number;
  dpr: number;
  t: number;
  bodyHeightPx: number;
  palette: MythicDragonPalette;
  alpha: number;
  phaseOffset?: number;
  /** Sample spine centerpoint for u in [0 (neck) .. 1 (tail tip)] */
  samplePath: (u: number) => { x: number; y: number; scale?: number };
  waveAmp?: number;
  waveFreq?: number;
}

/** Draw an ultra-detailed 60fps articulated WebGL Sovereign Dragon along ANY custom flight spline! */
export function drawMythicRealmDragon(
  ctx: CanvasRenderingContext2D,
  opts: MythicDragonOptions
): { headX: number; headY: number; tailX: number; tailY: number } | null {
  if (opts.alpha <= 0.015) return null;
  const rig = getDragonBaseRig();
  if (!rig.ready) return null;

  const spec = DRAGON_PALETTES[opts.palette];
  const waveAmp = opts.waveAmp ?? opts.bodyHeightPx * 0.24;
  const waveFreq = opts.waveFreq ?? 5.4;
  const phase = opts.phaseOffset ?? 0;

  // 1. Sample raw flight spline & compute tangents
  for (let i = 0; i < SPINE_COUNT; i++) {
    const u = i / (SPINE_COUNT - 1);
    const p = opts.samplePath(u);
    scratchNodes[i].x = p.x;
    scratchNodes[i].y = p.y;
    scratchScales[i] = Math.max(0.05, p.scale ?? 1);
  }

  // First tangent pass for perpendicular serpentine undulation
  for (let i = 0; i < SPINE_COUNT; i++) {
    const prev = scratchNodes[Math.max(0, i - 1)];
    const next = scratchNodes[Math.min(SPINE_COUNT - 1, i + 1)];
    const dx = prev.x - next.x;
    const dy = prev.y - next.y;
    const len = Math.hypot(dx, dy) || 1;
    scratchNodes[i].tx = dx / len;
    scratchNodes[i].ty = dy / len;
  }

  // Apply fluid swimming serpentine undulation perpendicular to the path
  for (let i = 0; i < SPINE_COUNT; i++) {
    const u = i / (SPINE_COUNT - 1);
    const n = scratchNodes[i];
    const nx = -n.ty;
    const ny = n.tx;
    const env = 0.2 + 0.85 * Math.sin(Math.min(1, u * 1.08) * Math.PI);
    const tailWhip = u > 0.68 ? (u - 0.68) * 1.4 : 0;
    const w =
      (Math.sin(u * 12.2 - opts.t * waveFreq + phase) +
        0.32 * Math.sin(u * 6.0 - opts.t * waveFreq * 0.58 + phase * 1.6)) *
      waveAmp *
      (env + tailWhip) *
      scratchScales[i];
    n.x += nx * w;
    n.y += ny * w;
  }

  // Smooth final tangents over 4-vertebra chord
  for (let i = 0; i < SPINE_COUNT; i++) {
    const prev = scratchNodes[Math.max(0, i - 2)];
    const next = scratchNodes[Math.min(SPINE_COUNT - 1, i + 2)];
    const dx = prev.x - next.x;
    const dy = prev.y - next.y;
    const len = Math.hypot(dx, dy);
    if (len > 0.001) {
      scratchNodes[i].tx = dx / len;
      scratchNodes[i].ty = dy / len;
      scratchNodes[i].ang = Math.atan2(dy, dx);
    } else if (i > 0) {
      scratchNodes[i].tx = scratchNodes[i - 1].tx;
      scratchNodes[i].ty = scratchNodes[i - 1].ty;
      scratchNodes[i].ang = scratchNodes[i - 1].ang;
    }
  }

  // 2. Luminous Dual Qi Slipstream Ribbons flanking the dragon's body
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.globalAlpha = opts.alpha;

  ctx.beginPath();
  ctx.moveTo(scratchNodes[0].x, scratchNodes[0].y);
  for (let i = 1; i < SPINE_COUNT; i++) ctx.lineTo(scratchNodes[i].x, scratchNodes[i].y);
  ctx.lineWidth = opts.bodyHeightPx * 0.55;
  ctx.strokeStyle = spec.auraRgba;
  ctx.stroke();

  for (const side of [-1, 1] as const) {
    ctx.beginPath();
    for (let i = 2; i < SPINE_COUNT; i++) {
      const n = scratchNodes[i];
      const u = i / (SPINE_COUNT - 1);
      const off =
        side *
        opts.bodyHeightPx *
        scratchScales[i] *
        (0.46 + 0.14 * Math.sin(u * 9.0 - opts.t * 5.2 + side));
      const sx = n.x + n.ty * off;
      const sy = n.y - n.tx * off;
      if (i === 2) ctx.moveTo(sx, sy);
      else ctx.lineTo(sx, sy);
    }
    ctx.lineWidth = Math.max(1.5, opts.bodyHeightPx * 0.036);
    ctx.strokeStyle = side < 0 ? spec.ribbonA : spec.ribbonB;
    ctx.stroke();
  }
  ctx.restore();

  // 3. Tinted Claws
  const parts = getTintedDragonParts(rig, opts.palette);
  const clawW = opts.bodyHeightPx * 0.48;
  const clawH = clawW * (DRAGON_CLAW_H / DRAGON_CLAW_W);
  const limbs = [
    { idx: Math.round(SPINE_COUNT * 0.24), sc: 1.0, ph: 0 },
    { idx: Math.round(SPINE_COUNT * 0.61), sc: 0.88, ph: 1.8 },
  ];
  ctx.save();
  ctx.globalAlpha = opts.alpha;
  for (const limb of limbs) {
    const ln = scratchNodes[limb.idx];
    const ls = scratchScales[limb.idx];
    const swing = Math.sin(opts.t * 5.4 + limb.ph + phase) * 0.22;
    const lw = clawW * limb.sc * ls;
    const lh = clawH * limb.sc * ls;
    ctx.save();
    ctx.translate(ln.x - ln.ty * (opts.bodyHeightPx * 0.13 * ls), ln.y + ln.tx * (opts.bodyHeightPx * 0.13 * ls));
    ctx.rotate(ln.ang + 0.18 + swing);
    ctx.drawImage(parts.claw, -lw * 0.16, -lh * 0.26, lw, lh);
    ctx.restore();
  }
  ctx.restore();

  // 4. WebGL Deformed Scaled Body + Tail Mesh (with 2D fallback)
  let drewGL = false;
  const glCtx = getMythicDragonGL();
  if (glCtx && !glCtx.gl.isContextLost()) {
    const { gl, canvas } = glCtx;
    const pw = Math.max(1, Math.round(opts.width * opts.dpr));
    const ph = Math.max(1, Math.round(opts.height * opts.dpr));
    if (pw > canvas.width || ph > canvas.height) {
      canvas.width = Math.max(canvas.width, pw);
      canvas.height = Math.max(canvas.height, ph);
    }
    if (!glCtx.texUploaded) {
      gl.bindTexture(gl.TEXTURE_2D, glCtx.tex);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, 1);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, rig.body);
      glCtx.texUploaded = true;
    }
    const verts = glCtx.verts;
    const bodyHalfH = opts.bodyHeightPx * 0.5;
    let ptr = 0;
    for (let i = 0; i < SPINE_COUNT; i++) {
      const n = scratchNodes[i];
      const u = 1 - i / (SPINE_COUNT - 1);
      const ls = scratchScales[i];
      const prev = scratchNodes[Math.max(0, i - 1)];
      const next = scratchNodes[Math.min(SPINE_COUNT - 1, i + 1)];
      const dtx = prev.tx - next.tx;
      const dty = prev.ty - next.ty;
      const inwardBend = Math.max(0, dtx * -n.ty + dty * n.tx);
      const outwardBend = Math.max(0, dtx * n.ty - dty * n.tx);
      const dorsalH = bodyHalfH * ls * Math.max(0.74, 1 - outwardBend * 0.42);
      const bellyH = bodyHalfH * ls * Math.max(0.68, 1 - inwardBend * 0.56);

      verts[ptr++] = n.x + n.ty * dorsalH;
      verts[ptr++] = n.y - n.tx * dorsalH;
      verts[ptr++] = u;
      verts[ptr++] = 0.0;

      verts[ptr++] = n.x - n.ty * bellyH;
      verts[ptr++] = n.y + n.tx * bellyH;
      verts[ptr++] = u;
      verts[ptr++] = 1.0;
    }

    const vpY = canvas.height - ph;
    gl.enable(gl.SCISSOR_TEST);
    gl.scissor(0, vpY, pw, ph);
    gl.viewport(0, vpY, pw, ph);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.disable(gl.SCISSOR_TEST);

    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.useProgram(glCtx.program);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, glCtx.tex);
    gl.bindBuffer(gl.ARRAY_BUFFER, glCtx.vbo);
    gl.bufferData(gl.ARRAY_BUFFER, verts.subarray(0, SPINE_COUNT * 8), gl.DYNAMIC_DRAW);

    gl.enableVertexAttribArray(glCtx.aPos);
    gl.vertexAttribPointer(glCtx.aPos, 2, gl.FLOAT, false, 16, 0);
    gl.enableVertexAttribArray(glCtx.aUv);
    gl.vertexAttribPointer(glCtx.aUv, 2, gl.FLOAT, false, 16, 8);

    if (glCtx.uRes) gl.uniform2f(glCtx.uRes, opts.width, opts.height);
    if (glCtx.uTime) gl.uniform1f(glCtx.uTime, opts.t + phase);
    if (glCtx.uAlpha) gl.uniform1f(glCtx.uAlpha, opts.alpha);
    if (glCtx.uTint) gl.uniform3f(glCtx.uTint, spec.tintRgb[0], spec.tintRgb[1], spec.tintRgb[2]);
    if (glCtx.uRim) gl.uniform3f(glCtx.uRim, spec.rimRgb[0], spec.rimRgb[1], spec.rimRgb[2]);
    if (glCtx.uMix) gl.uniform1f(glCtx.uMix, spec.blendStrength);

    gl.drawArrays(gl.TRIANGLE_STRIP, 0, SPINE_COUNT * 2);
    ctx.drawImage(canvas, 0, 0, pw, ph, 0, 0, opts.width, opts.height);
    drewGL = true;
  }

  if (!drewGL) {
    ctx.save();
    ctx.globalAlpha = opts.alpha;
    for (let i = SPINE_COUNT - 2; i >= 0; i--) {
      const p0 = scratchNodes[i + 1];
      const p1 = scratchNodes[i];
      const u0 = 1 - (i + 1) / (SPINE_COUNT - 1);
      const u1 = 1 - i / (SPINE_COUNT - 1);
      const sx = Math.max(0, u0 * DRAGON_BODY_W - 2);
      const sw = Math.min(DRAGON_BODY_W - sx, (u1 - u0) * DRAGON_BODY_W + 4);
      const segLen = Math.hypot(p1.x - p0.x, p1.y - p0.y) * 1.45;
      const h = opts.bodyHeightPx * scratchScales[i];
      ctx.save();
      ctx.translate((p0.x + p1.x) * 0.5, (p0.y + p1.y) * 0.5);
      ctx.rotate(p1.ang);
      ctx.drawImage(rig.body, sx, 0, sw, DRAGON_BODY_H, -segLen * 0.5, -h * 0.5, segLen, h);
      ctx.restore();
    }
    ctx.restore();
  }

  // 5. Roaring Sovereign Head, Glowing Eyes, Flowing Whiskers & Long Châu Spirit Pearl!
  const neck = scratchNodes[0];
  const neckBack = scratchNodes[4];
  const smoothAng =
    Math.hypot(neck.x - neckBack.x, neck.y - neckBack.y) > 0.5
      ? Math.atan2(neck.y - neckBack.y, neck.x - neckBack.x)
      : neck.ang;
  const hs = scratchScales[0];
  const headW = opts.bodyHeightPx * 1.28 * hs;
  const headH = headW * (DRAGON_HEAD_H / DRAGON_HEAD_W);
  const headAng = smoothAng + Math.sin(opts.t * 4.8 + phase) * 0.04;
  const pivotX = headW * 0.36;
  const pivotY = headH * 0.66;
  const snoutLocalX = headW * 0.945 - pivotX;
  const snoutLocalY = headH * 0.595 - pivotY;

  ctx.save();
  ctx.globalAlpha = opts.alpha;
  ctx.translate(neck.x, neck.y);
  ctx.rotate(headAng);

  // Radiant crown nimbus behind head
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  const hgR = headW * 0.62;
  const hg = ctx.createRadialGradient(headW * 0.1, -headH * 0.06, 2, headW * 0.1, -headH * 0.06, hgR);
  hg.addColorStop(0, spec.ribbonA);
  hg.addColorStop(0.55, spec.auraRgba);
  hg.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = hg;
  ctx.beginPath();
  ctx.arc(headW * 0.1, -headH * 0.06, hgR, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.drawImage(parts.head, -pivotX, -pivotY, headW, headH);

  // Glowing sovereign eye
  const eyeX = headW * 0.735 - pivotX;
  const eyeY = headH * 0.462 - pivotY;
  const eyeR = Math.max(1.8, headW * 0.08);
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  const eg = ctx.createRadialGradient(eyeX, eyeY, 0.3, eyeX, eyeY, eyeR);
  eg.addColorStop(0, "#ffffff");
  eg.addColorStop(0.35, spec.eyeCore);
  eg.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = eg;
  ctx.beginPath();
  ctx.arc(eyeX, eyeY, eyeR, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Flowing imperial whiskers
  ctx.lineCap = "round";
  for (const s of [-1, 1] as const) {
    const w1 = Math.sin(opts.t * 6.8 + s + phase) * headH * 0.088;
    const w2 = Math.cos(opts.t * 5.6 - s + phase) * headH * 0.135;
    ctx.beginPath();
    ctx.moveTo(snoutLocalX, snoutLocalY + s * headH * 0.02);
    ctx.bezierCurveTo(
      snoutLocalX + headW * 0.16,
      snoutLocalY + s * headH * 0.17 + w1,
      snoutLocalX - headW * 0.24,
      snoutLocalY + s * headH * 0.36 + w2,
      snoutLocalX - headW * 0.65,
      snoutLocalY + s * headH * 0.42 - w1
    );
    ctx.strokeStyle = spec.ribbonA;
    ctx.lineWidth = Math.max(2, opts.bodyHeightPx * 0.045 * hs);
    ctx.stroke();
    ctx.strokeStyle = "rgba(255, 255, 255, 0.92)";
    ctx.lineWidth = Math.max(0.85, opts.bodyHeightPx * 0.015 * hs);
    ctx.stroke();
  }

  // Luminous Long Châu Spirit Pearl floating ahead of snout
  const pearlX = snoutLocalX + headW * (0.24 + 0.025 * Math.sin(opts.t * 4.4 + phase));
  const pearlY = snoutLocalY + headH * (0.04 * Math.sin(opts.t * 5.2 + phase));
  const pearlR = Math.max(3, opts.bodyHeightPx * hs * 0.18);
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  const pg = ctx.createRadialGradient(pearlX, pearlY, 0.5, pearlX, pearlY, pearlR);
  pg.addColorStop(0, "#ffffff");
  pg.addColorStop(0.32, spec.pearlMid);
  pg.addColorStop(1, "rgba(255, 255, 255, 0)");
  ctx.fillStyle = pg;
  ctx.beginPath();
  ctx.arc(pearlX, pearlY, pearlR, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.restore();

  const tail = scratchNodes[SPINE_COUNT - 1];
  return { headX: neck.x, headY: neck.y, tailX: tail.x, tailY: tail.y };
}

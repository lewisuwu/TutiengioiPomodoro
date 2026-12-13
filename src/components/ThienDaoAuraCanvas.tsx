"use client";

import React, { useEffect, useRef } from "react";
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

interface ThienDaoAuraCanvasProps {
  mode: "title" | "popup";
  className?: string;
}

interface SpineNode {
  x: number;
  y: number;
  tx: number;
  ty: number;
  ang: number;
}

interface SparkParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  maxLife: number;
  kind: "cyan" | "gold" | "orb" | "filigree";
  rot: number;
  vrot: number;
}

// ============================================================================
// Shared Cached Rig Images (instant data-URI decode, shared across mounts)
// ============================================================================
interface LoadedDragonRig {
  body: HTMLImageElement;
  head: HTMLImageElement;
  claw: HTMLImageElement;
  ready: boolean;
}

let cachedRig: LoadedDragonRig | null = null;

function getDragonRig(): LoadedDragonRig {
  if (cachedRig) return cachedRig;
  const body = new Image();
  const head = new Image();
  const claw = new Image();
  const rig: LoadedDragonRig = { body, head, claw, ready: false };
  let loaded = 0;
  const markLoaded = () => {
    loaded += 1;
    if (loaded >= 3) rig.ready = true;
  };
  body.onload = markLoaded;
  head.onload = markLoaded;
  claw.onload = markLoaded;
  body.src = SOVEREIGN_BODY_IMG;
  head.src = SOVEREIGN_HEAD_IMG;
  claw.src = SOVEREIGN_CLAW_IMG;
  if (body.complete && head.complete && claw.complete) {
    rig.ready = true;
  }
  cachedRig = rig;
  return rig;
}

// ============================================================================
// Shared Singleton WebGL 1.0 Spine-Mesh Skinner (zero external deps, 60fps)
// ============================================================================
const VERT_SRC = `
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

const FRAG_SRC = `
precision mediump float;
uniform sampler2D u_tex;
uniform float u_time;
uniform float u_variant;
uniform float u_alpha;
uniform float u_dark;
varying vec2 v_uv;

void main() {
  vec4 c = texture2D(u_tex, v_uv);
  if (c.a < 0.015) discard;
  vec3 rgb = c.rgb / max(c.a, 0.001);

  // Micro-contrast lift so carved metallic dragon scales gleam crisply
  rgb = clamp((rgb - 0.5) * mix(1.09, 1.07, u_dark) + 0.5, 0.0, 1.0);

  // 1. Primary molten-gold specular wave gliding smoothly from neck to tail
  float waveA = 0.5 + 0.5 * sin(v_uv.x * 14.0 - u_time * 4.4);
  float goldGleam = pow(waveA, 4.5) * 0.26 * exp(-pow((v_uv.y - 0.50) * 3.2, 2.0));

  // 2. Iridescent celestial ice-cyan rim light along dorsal spines & mane
  float waveB = 0.5 + 0.5 * sin(v_uv.x * 18.0 - u_time * 5.8 + 1.4);
  float dorsalMask = smoothstep(0.46, 0.14, v_uv.y);
  float cyanRim = (0.09 + 0.22 * pow(waveB, 3.5)) * dorsalMask;

  // 3. Ethereal golden-cyan spirit fire tip near tail (v_uv.x near 0)
  float tailGlow = smoothstep(0.16, 0.0, v_uv.x) * (0.20 + 0.10 * sin(u_time * 6.5));
  vec3 tailTint = mix(vec3(0.45, 0.94, 1.0), vec3(1.0, 0.88, 0.55), v_uv.y);

  float darkBoost = mix(0.68, 1.12, u_dark);
  rgb += vec3(1.0, 0.90, 0.62) * goldGleam * darkBoost;
  rgb += vec3(0.56, 0.95, 1.0) * cyanRim * darkBoost;
  rgb += tailTint * tailGlow * darkBoost;

  // Optional Celestial Azure-Platinum variant shift
  if (u_variant > 0.5) {
    float lum = dot(rgb, vec3(0.299, 0.587, 0.114));
    vec3 coolGold = vec3(
      rgb.r * 0.72 + lum * 0.16,
      rgb.g * 0.92 + lum * 0.14,
      min(1.0, rgb.b * 1.24 + lum * 0.24)
    );
    rgb = mix(rgb, coolGold, 0.72);
  }

  float a = c.a * u_alpha;
  gl_FragColor = vec4(clamp(rgb, 0.0, 1.0) * a, a);
}
`;

interface WebGLMeshSkinner {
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
  uVariant: WebGLUniformLocation | null;
  uAlpha: WebGLUniformLocation | null;
  uDark: WebGLUniformLocation | null;
  verts: Float32Array;
}

let sharedSkinner: WebGLMeshSkinner | null | undefined = undefined;
let activePopupCanvasCount = 0;

function compileShader(gl: WebGLRenderingContext, type: number, src: string): WebGLShader | null {
  const sh = gl.createShader(type);
  if (!sh) return null;
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    gl.deleteShader(sh);
    return null;
  }
  return sh;
}

function getSharedSkinner(): WebGLMeshSkinner | null {
  if (sharedSkinner !== undefined) return sharedSkinner;
  if (typeof document === "undefined") {
    sharedSkinner = null;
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
      sharedSkinner = null;
      return null;
    }

    const vs = compileShader(gl, gl.VERTEX_SHADER, VERT_SRC);
    const fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAG_SRC);
    if (!vs || !fs) {
      sharedSkinner = null;
      return null;
    }

    const program = gl.createProgram();
    if (!program) {
      sharedSkinner = null;
      return null;
    }
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      sharedSkinner = null;
      return null;
    }

    const vbo = gl.createBuffer();
    const tex = gl.createTexture();
    if (!vbo || !tex) {
      sharedSkinner = null;
      return null;
    }

    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);

    sharedSkinner = {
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
      uVariant: gl.getUniformLocation(program, "u_variant"),
      uAlpha: gl.getUniformLocation(program, "u_alpha"),
      uDark: gl.getUniformLocation(program, "u_dark"),
      verts: new Float32Array(256 * 4), // up to 128 spine nodes * 2 verts * 4 floats
    };
    return sharedSkinner;
  } catch {
    sharedSkinner = null;
    return null;
  }
}

function renderSkinnedBodyWebGL(
  skinner: WebGLMeshSkinner,
  bodyImg: HTMLImageElement,
  nodes: SpineNode[],
  scales: Float32Array,
  count: number,
  bodyHalfH: number,
  width: number,
  height: number,
  dpr: number,
  t: number,
  variant: 0 | 1,
  alpha: number,
  darkSurface: boolean
): { pw: number; ph: number } | null {
  const { gl, canvas } = skinner;
  if (gl.isContextLost()) return null;

  const pw = Math.max(1, Math.round(width * dpr));
  const ph = Math.max(1, Math.round(height * dpr));
  // Grow-only backing store: prevents GPU framebuffer reallocation thrashing when title & popup coexist!
  if (pw > canvas.width || ph > canvas.height) {
    canvas.width = Math.max(canvas.width, pw);
    canvas.height = Math.max(canvas.height, ph);
  }

  if (!skinner.texUploaded) {
    gl.bindTexture(gl.TEXTURE_2D, skinner.tex);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, bodyImg);
    skinner.texUploaded = true;
  }

  const verts = skinner.verts;
  let ptr = 0;

  for (let i = 0; i < count; i++) {
    const n = nodes[i];
    const u = 1 - i / (count - 1);
    const localScale = scales[i];

    const prev = nodes[Math.max(0, i - 1)];
    const next = nodes[Math.min(count - 1, i + 1)];
    const dtx = prev.tx - next.tx;
    const dty = prev.ty - next.ty;
    const inwardBend = Math.max(0, dtx * -n.ty + dty * n.tx);
    const outwardBend = Math.max(0, dtx * n.ty - dty * n.tx);

    const dorsalH = bodyHalfH * localScale * Math.max(0.74, 1 - outwardBend * 0.42);
    const bellyH = bodyHalfH * localScale * Math.max(0.68, 1 - inwardBend * 0.58);

    // Dorsal vertex (v = 0)
    verts[ptr++] = n.x + n.ty * dorsalH;
    verts[ptr++] = n.y - n.tx * dorsalH;
    verts[ptr++] = u;
    verts[ptr++] = 0.0;

    // Belly vertex (v = 1)
    verts[ptr++] = n.x - n.ty * bellyH;
    verts[ptr++] = n.y + n.tx * bellyH;
    verts[ptr++] = u;
    verts[ptr++] = 1.0;
  }

  // Render cleanly into the top-left [0..pw, 0..ph] region (WebGL y=0 is bottom)
  const vpY = canvas.height - ph;
  gl.enable(gl.SCISSOR_TEST);
  gl.scissor(0, vpY, pw, ph);
  gl.viewport(0, vpY, pw, ph);
  gl.clearColor(0, 0, 0, 0);
  gl.clear(gl.COLOR_BUFFER_BIT);
  gl.disable(gl.SCISSOR_TEST);

  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

  gl.useProgram(skinner.program);
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, skinner.tex);

  gl.bindBuffer(gl.ARRAY_BUFFER, skinner.vbo);
  gl.bufferData(gl.ARRAY_BUFFER, verts.subarray(0, count * 8), gl.DYNAMIC_DRAW);

  const stride = 16;
  gl.enableVertexAttribArray(skinner.aPos);
  gl.vertexAttribPointer(skinner.aPos, 2, gl.FLOAT, false, stride, 0);
  gl.enableVertexAttribArray(skinner.aUv);
  gl.vertexAttribPointer(skinner.aUv, 2, gl.FLOAT, false, stride, 8);

  if (skinner.uRes) gl.uniform2f(skinner.uRes, width, height);
  if (skinner.uTime) gl.uniform1f(skinner.uTime, t);
  if (skinner.uVariant) gl.uniform1f(skinner.uVariant, variant);
  if (skinner.uAlpha) gl.uniform1f(skinner.uAlpha, alpha);
  if (skinner.uDark) gl.uniform1f(skinner.uDark, darkSurface ? 1.0 : 0.0);

  gl.drawArrays(gl.TRIANGLE_STRIP, 0, count * 2);
  return { pw, ph };
}

/** Fallback 2D slice skinner if WebGL is unavailable on a device */
function drawSkinnedBodyFallback2D(
  ctx: CanvasRenderingContext2D,
  bodyImg: HTMLImageElement,
  nodes: SpineNode[],
  scales: Float32Array,
  count: number,
  bodyH: number,
  alpha: number
) {
  ctx.save();
  ctx.globalAlpha = alpha;
  const imgW = DRAGON_BODY_W;
  const imgH = DRAGON_BODY_H;
  for (let i = count - 2; i >= 0; i--) {
    const s = scales[i];
    if (s < 0.03) continue;
    const p0 = nodes[i + 1];
    const p1 = nodes[i];
    const u0 = 1 - (i + 1) / (count - 1);
    const u1 = 1 - i / (count - 1);
    const sx = Math.max(0, u0 * imgW - 2);
    const sw = Math.min(imgW - sx, (u1 - u0) * imgW + 4);
    const segLen = Math.hypot(p1.x - p0.x, p1.y - p0.y) * 1.48;
    const h = bodyH * s;
    const mx = (p0.x + p1.x) * 0.5;
    const my = (p0.y + p1.y) * 0.5;
    ctx.save();
    ctx.translate(mx, my);
    ctx.rotate(Math.atan2(p1.y - p0.y, p1.x - p0.x));
    ctx.drawImage(bodyImg, sx, 0, sw, imgH, -segLen * 0.5, -h * 0.5, segLen, h);
    ctx.restore();
  }
  ctx.restore();
}

// ============================================================================
// Spine Kinematics & Live Atmospheric Overlays (inspired by user's CGI dragon)
// ============================================================================
function isDarkTheme(): boolean {
  if (typeof document === "undefined") return true;
  const theme = document.documentElement.getAttribute("data-theme") || "ink";
  return theme === "night" || theme === "crimson" || theme === "jade" || theme === "frost" || theme === "bamboo";
}

function quinticSmooth(x: number): number {
  const c = Math.max(0, Math.min(1, x));
  return c * c * c * (c * (6 * c - 15) + 10);
}

interface EllipseArcTable {
  rx: number;
  ry: number;
  cumLen: Float32Array;
  totalLen: number;
  steps: number;
}

function buildEllipseArcTable(rx: number, ry: number, steps = 128): EllipseArcTable {
  const cumLen = new Float32Array(steps + 1);
  let px = rx;
  let py = 0;
  let acc = 0;
  for (let i = 1; i <= steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    const x = rx * Math.cos(a);
    const y = ry * Math.sin(a);
    acc += Math.hypot(x - px, y - py);
    cumLen[i] = acc;
    px = x;
    py = y;
  }
  return { rx, ry, cumLen, totalLen: acc || 1, steps };
}

/** O(log N) binary search mapping uniform pixel arc distance -> exact ellipse angle theta */
function sampleArcTheta(table: EllipseArcTable, arcDist: number): number {
  const total = table.totalLen;
  let d = arcDist % total;
  if (d < 0) d += total;
  const { cumLen, steps } = table;
  let lo = 0;
  let hi = steps;
  while (lo + 1 < hi) {
    const mid = (lo + hi) >> 1;
    if (cumLen[mid] <= d) lo = mid;
    else hi = mid;
  }
  const segLen = cumLen[hi] - cumLen[lo] || 1;
  const frac = (d - cumLen[lo]) / segLen;
  return ((lo + frac) / steps) * Math.PI * 2;
}

function buildSerpentineSpine(
  nodes: SpineNode[],
  scales: Float32Array,
  progressArr: Float32Array,
  count: number,
  cx: number,
  cy: number,
  arcTable: EllipseArcTable,
  headArcDist: number,
  dragonArcLen: number,
  dir: 1 | -1,
  t: number,
  waveBase: number,
  waveFreq: number,
  wavePhase: number,
  enterDurSec: number | null,
  exitStartSec: number | null
) {
  const { rx, ry } = arcTable;
  const enterStagger = 0.42;
  const exitStagger = 0.72;
  const diveDurSec = 1.08;

  for (let i = 0; i < count; i++) {
    const u = i / (count - 1); // 0 = neck collar, 1 = tail tip

    // Silky entrance materialization (head emerges from mist first, tail unfurls smoothly behind)
    let enterEase = 1;
    if (enterDurSec !== null && t < enterDurSec + enterStagger + 0.05) {
      const ep = (t - u * enterStagger) / enterDurSec;
      enterEase = quinticSmooth(ep);
    }

    // Staggered inward dive progress (head dives into pop-up center first, tail follows in last)
    let exitP = 0;
    if (exitStartSec !== null && t > exitStartSec) {
      exitP = Math.max(0, Math.min(1, (t - (exitStartSec + u * exitStagger)) / diveDurSec));
    }
    progressArr[i] = exitP;
    const exitEase = quinticSmooth(exitP);

    const enterRadiusMult = 1 + (1 - enterEase) * 0.16;
    const radiusFactor = Math.max(0, (1 - exitEase) * enterRadiusMult);

    // Exact constant-pixel-spacing sample along the orbital perimeter (zero stretching on corners!)
    const baseTheta = sampleArcTheta(arcTable, headArcDist - dir * u * dragonArcLen);
    const theta = baseTheta + dir * exitEase * 1.55 - dir * (1 - enterEase) * 0.28;
    const cosT = Math.cos(theta);
    const sinT = Math.sin(theta);

    // Subtle 3D foreground/background perspective depth (slightly larger & closer when sweeping bottom)
    const depthScale = 0.94 + 0.075 * sinT;
    const enterScale = enterEase <= 0.001 ? 0 : 0.45 + 0.55 * enterEase;
    scales[i] = Math.max(0, depthScale * enterScale * (1 - exitEase * 0.96));

    const curRx = rx * radiusFactor;
    const curRy = ry * radiusFactor;
    const bx = cx + curRx * cosT;
    const by = cy + curRy * sinT;

    const tx0 = -dir * rx * sinT;
    const ty0 = dir * ry * cosT;
    const tLen = Math.hypot(tx0, ty0) || 1;
    const nx = -ty0 / tLen;
    const ny = tx0 / tLen;

    // Graceful two-harmonic swimming wave with expressive tail whip
    const env = 0.18 + 0.88 * Math.sin(Math.min(1, u * 1.12) * Math.PI);
    const tailWhip = u > 0.65 ? (u - 0.65) * 1.6 : 0;
    const wave =
      (Math.sin(u * 12.6 - t * waveFreq + wavePhase) +
        0.34 * Math.sin(u * 6.2 - t * (waveFreq * 0.58) + wavePhase * 1.7)) *
      waveBase *
      (env + tailWhip) *
      Math.max(0, 1 - exitEase);

    nodes[i].x = bx + nx * wave;
    nodes[i].y = by + ny * wave;
  }

  // Smooth unit tangents across neighboring vertebrae
  for (let i = 0; i < count; i++) {
    const prev = nodes[Math.max(0, i - 2)];
    const next = nodes[Math.min(count - 1, i + 2)];
    const dx = prev.x - next.x;
    const dy = prev.y - next.y;
    const len = Math.hypot(dx, dy);
    if (len > 0.001) {
      nodes[i].tx = dx / len;
      nodes[i].ty = dy / len;
      nodes[i].ang = Math.atan2(dy, dx);
    } else if (i > 0) {
      nodes[i].tx = nodes[i - 1].tx;
      nodes[i].ty = nodes[i - 1].ty;
      nodes[i].ang = nodes[i - 1].ang;
    }
  }
}

function drawSwirlingHaloRibbons(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  t: number,
  darkSurface: boolean,
  alphaScale: number
) {
  if (alphaScale <= 0.01) return;
  ctx.save();
  if (darkSurface) {
    ctx.globalCompositeOperation = "lighter";
  }
  ctx.lineCap = "round";

  const ribbons = [
    {
      rx: rx * 1.02,
      ry: ry * 1.04,
      start: t * 0.72,
      span: Math.PI * 0.82,
      width: 2.2,
      color: darkSurface ? "rgba(120, 232, 248, 0.32)" : "rgba(52, 140, 152, 0.2)",
    },
    {
      rx: rx * 0.96,
      ry: ry * 0.95,
      start: t * 0.72 + Math.PI,
      span: Math.PI * 0.76,
      width: 2.0,
      color: darkSurface ? "rgba(246, 204, 102, 0.34)" : "rgba(186, 134, 34, 0.22)",
    },
    {
      rx: rx * 1.08,
      ry: ry * 1.1,
      start: -t * 0.46,
      span: Math.PI * 0.56,
      width: 1.35,
      color: darkSurface ? "rgba(238, 250, 255, 0.22)" : "rgba(176, 138, 62, 0.16)",
    },
  ];

  ctx.globalAlpha = 0.82 * alphaScale;
  for (const rb of ribbons) {
    ctx.strokeStyle = rb.color;
    ctx.lineWidth = rb.width;
    ctx.beginPath();
    ctx.ellipse(cx, cy, Math.max(1, rb.rx), Math.max(1, rb.ry), 0, rb.start, rb.start + rb.span);
    ctx.stroke();
  }

  ctx.restore();
}

function drawInwardDiveVortex(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  diveOverall: number,
  t: number
) {
  if (diveOverall <= 0.01 || diveOverall >= 0.99) return;
  const bell = Math.sin(diveOverall * Math.PI);
  const maxR = 68 * (0.42 + 0.58 * (1 - diveOverall));

  ctx.save();
  ctx.globalCompositeOperation = "lighter";

  // Luminous golden-cyan absorption core inside the pop-up
  const grad = ctx.createRadialGradient(cx, cy, 2, cx, cy, maxR);
  grad.addColorStop(0, `rgba(255, 252, 236, ${(0.76 * bell).toFixed(3)})`);
  grad.addColorStop(0.3, `rgba(128, 236, 250, ${(0.48 * bell).toFixed(3)})`);
  grad.addColorStop(0.66, `rgba(240, 198, 96, ${(0.26 * bell).toFixed(3)})`);
  grad.addColorStop(1, "rgba(128, 236, 250, 0)");
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(cx, cy, maxR, 0, Math.PI * 2);
  ctx.fill();

  // Refined spinning celestial Dao seal + 3 spiral vortex arms
  ctx.translate(cx, cy);
  ctx.rotate(t * 4.8);
  ctx.strokeStyle = `rgba(246, 214, 128, ${(0.42 * bell).toFixed(3)})`;
  ctx.lineWidth = 1.1;
  ctx.setLineDash([4, 6]);
  ctx.beginPath();
  ctx.arc(0, 0, maxR * 0.78, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  for (let arm = 0; arm < 3; arm++) {
    ctx.rotate((Math.PI * 2) / 3);
    ctx.strokeStyle =
      arm % 2 === 0
        ? `rgba(148, 242, 254, ${(0.68 * bell).toFixed(3)})`
        : `rgba(248, 214, 126, ${(0.62 * bell).toFixed(3)})`;
    ctx.lineWidth = 1.9 * bell;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.arc(0, 0, maxR * 0.52, 0, Math.PI * 0.92);
    ctx.stroke();
  }

  ctx.restore();
}

function drawFourPointStar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  rot: number,
  color: string,
  alpha: number
) {
  if (r < 0.6 || alpha <= 0.02) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  const inner = r * 0.24;
  ctx.beginPath();
  ctx.moveTo(0, -r);
  ctx.quadraticCurveTo(inner, -inner, r, 0);
  ctx.quadraticCurveTo(inner, inner, 0, r);
  ctx.quadraticCurveTo(-inner, inner, -r, 0);
  ctx.quadraticCurveTo(-inner, -inner, 0, -r);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawDragonRig(
  ctx: CanvasRenderingContext2D,
  skinner: WebGLMeshSkinner | null,
  rig: LoadedDragonRig,
  nodes: SpineNode[],
  scales: Float32Array,
  progressArr: Float32Array,
  count: number,
  bodyH: number,
  width: number,
  height: number,
  dpr: number,
  t: number,
  variant: 0 | 1,
  alpha: number,
  darkSurface: boolean,
  phaseOffset: number, sovereign: boolean
): { snoutX: number; snoutY: number; tailX: number; tailY: number } {
  // 1. Exquisite Dual-Filament Celestial Qi Slipstream (gossamer cyan dorsal + warm gold ventral silk)
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  if (darkSurface) {
    ctx.globalCompositeOperation = "lighter";
  }

  // Soft wide luminous aura behind spine
  ctx.beginPath();
  ctx.moveTo(nodes[0].x, nodes[0].y);
  for (let i = 1; i < count; i++) {
    ctx.lineTo(nodes[i].x, nodes[i].y);
  }
  ctx.lineWidth = bodyH * (darkSurface ? 0.42 : 0.28);
  ctx.strokeStyle = darkSurface
    ? `rgba(104, 218, 238, ${(0.11 * alpha).toFixed(3)})`
    : `rgba(218, 176, 82, ${(0.1 * alpha).toFixed(3)})`;
  ctx.stroke();

  // Crisp twin silk qi ribbons curving gently off dorsal & ventral flanks
  for (const side of [-1, 1] as const) {
    ctx.beginPath();
    let started = false;
    for (let i = 2; i < count; i++) {
      if (scales[i] < 0.08) continue;
      const n = nodes[i];
      const u = i / (count - 1);
      const offset =
        side *
        bodyH *
        scales[i] *
        (0.46 + 0.14 * Math.sin(u * 9.0 - t * 5.2 + side));
      const sx = n.x + n.ty * offset;
      const sy = n.y - n.tx * offset;
      if (!started) {
        ctx.moveTo(sx, sy);
        started = true;
      } else {
        ctx.lineTo(sx, sy);
      }
    }
    if (started) {
      ctx.lineWidth = Math.max(1.0, bodyH * 0.032);
      ctx.strokeStyle =
        side < 0
          ? darkSurface
            ? `rgba(142, 240, 255, ${(0.42 * alpha).toFixed(3)})`
            : `rgba(62, 148, 162, ${(0.28 * alpha).toFixed(3)})`
          : darkSurface
            ? `rgba(248, 210, 114, ${(0.38 * alpha).toFixed(3)})`
            : `rgba(196, 146, 46, ${(0.28 * alpha).toFixed(3)})`;
      ctx.stroke();
    }
  }
  ctx.restore();

  // 2. Articulated 3D CGI Dragon Claws (shrink & tuck cleanly on entrance and inward dive)
  const clawW = bodyH * (sovereign ? .67 : .48);
  const clawH = clawW * (DRAGON_CLAW_H / DRAGON_CLAW_W);
  const limbs = [
    { idx: Math.round(count * 0.24), scale: 1.0, phase: 0 },
    { idx: Math.round(count * 0.61), scale: 0.88, phase: 1.9 },
  ];
  ctx.save();
  for (const limb of limbs) {
    // Offset the far shoulder and hip along the spine to preserve depth.
    for (const flank of sovereign ? [-1,1] : [1]) {
    const idx = Math.min(count - 3, limb.idx + (flank < 0 ? 3 : 0));
    const lScale = scales[idx];
    const lProg = progressArr[idx];
    const lAlpha = alpha * Math.max(0, 1 - Math.max(0, (lProg - 0.45) / 0.55));
    if (lScale < 0.12 || lAlpha <= 0.02) continue;

    const ln = nodes[idx];
    const swing = Math.sin(t * 3.7 + limb.phase + phaseOffset + (flank<0 ? Math.PI : 0)) * 0.2;
    const lw = clawW * limb.scale * lScale;
    const lh = clawH * limb.scale * lScale;
    ctx.save();
    ctx.globalAlpha = lAlpha*(flank<0 ? .74 : 1);
    ctx.translate(ln.x,ln.y);
    ctx.rotate(ln.ang);
    ctx.scale(flank < 0 ? .84 : 1,flank<0?-.84:1);
    ctx.translate(0,bodyH*.16*lScale);
    ctx.rotate(.24+swing);
    // Arm bends away from the shoulder before the talons reach forward.
    if (sovereign) {
      ctx.lineCap="round";
      ctx.beginPath();ctx.moveTo(0,-.12*lh);
      ctx.quadraticCurveTo(-.29*lw,.1*lh,-.12*lw,.33*lh);
      ctx.lineWidth=.23*lw; ctx.strokeStyle="#4a2219"; ctx.stroke();
      ctx.lineWidth=.145*lw; ctx.strokeStyle="#b97825"; ctx.stroke();
      ctx.lineWidth=.036*lw; ctx.strokeStyle="#ffe5a2"; ctx.stroke();
      ctx.translate(-.12*lw,.33*lh);
      ctx.rotate(-.38-swing*.7);
    }
    ctx.drawImage(rig.claw,-lw*.12,-lh*.57,lw,lh);
    ctx.restore();
    }
  }
  ctx.restore();

  // Swept bronze dorsal blades locked to the spine tangent.
  if (sovereign) {
    for(let i=5;i<count-4;i+=2){
      const n=nodes[i], h=bodyH*scales[i];
      if(h<4) continue;
      ctx.save();
      ctx.translate(n.x,n.y); ctx.rotate(n.ang); ctx.scale(h,h);
      ctx.globalAlpha=alpha;
      ctx.beginPath(); ctx.moveTo(.1,-.21);
      ctx.quadraticCurveTo(.06,-.46,-.24,-.58-.06*Math.sin(i*.5-t*3));
      ctx.quadraticCurveTo(-.12,-.44,-.17,-.22);
      ctx.closePath(); ctx.fillStyle="#925123"; ctx.fill();
      ctx.lineWidth=.016; ctx.strokeStyle="#ffe395"; ctx.stroke();
      ctx.restore();
    }
  }

  // 3. Real-Time Deformed 3D CGI Body + Tail Mesh (WebGL triangle-strip skinning -> 2D fallback)
  let drewWebGL = false;
  if (skinner) {
    const glRect = renderSkinnedBodyWebGL(
      skinner,
      rig.body,
      nodes,
      scales,
      count,
      bodyH * 0.5,
      width,
      height,
      dpr,
      t + phaseOffset,
      variant,
      alpha,
      darkSurface
    );
    if (glRect) {
      ctx.drawImage(
        skinner.canvas,
        0,
        0,
        glRect.pw,
        glRect.ph,
        0,
        0,
        width,
        height
      );
      drewWebGL = true;
    }
  }
  if (!drewWebGL) {
    drawSkinnedBodyFallback2D(ctx, rig.body, nodes, scales, count, bodyH, alpha);
  }

  // 4. Rigid Razor-Sharp 3D CGI Roaring Sovereign Head (stabilized 4-vertebra chord orientation!)
  const neck = nodes[0];
  const neckBack = nodes[Math.min(count - 1, 4)];
  const smoothNeckAng =
    Math.hypot(neck.x - neckBack.x, neck.y - neckBack.y) > 0.5
      ? Math.atan2(neck.y - neckBack.y, neck.x - neckBack.x)
      : neck.ang;
  const headScale = scales[0];
  const headProg = progressArr[0];
  const headAlpha = alpha * Math.max(0, 1 - Math.max(0, (headProg - 0.52) / 0.48));
  const headW = bodyH * (sovereign ? 1.62 : 1.45) * headScale;
  const headH = headW * (DRAGON_HEAD_H / DRAGON_HEAD_W);
  const headBob = Math.sin(t * 4.8 + phaseOffset) * 0.042 * headScale;
  // The source head looks down at an angle. Anchor the mane on the spine.
  const headAng = smoothNeckAng - 0.39 + headBob;
  const pivotX = headW * 0.35;
  const pivotY = headH * 0.45;
  const snoutLocalX = headW * 0.91 - pivotX;
  const snoutLocalY = headH * 0.63 - pivotY;

  if (headScale > 0.06 && headAlpha > 0.02) {
    ctx.save();
    ctx.globalAlpha = headAlpha;
    ctx.translate(neck.x, neck.y);
    ctx.rotate(headAng);

    // Subtle soft cyan-gold nimbus directly behind the crown (zero CPU shadowBlur!)
    if (darkSurface) {
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      const hGlowR = Math.max(4, headW * 0.52);
      const hGrad = ctx.createRadialGradient(headW * 0.1, -headH * 0.08, 2, headW * 0.1, -headH * 0.08, hGlowR);
      hGrad.addColorStop(0, "rgba(136, 232, 248, 0.22)");
      hGrad.addColorStop(0.55, "rgba(238, 198, 102, 0.10)");
      hGrad.addColorStop(1, "rgba(136, 232, 248, 0)");
      ctx.fillStyle = hGrad;
      ctx.beginPath();
      ctx.arc(headW * 0.1, -headH * 0.08, hGlowR, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    if(sovereign && headW>6){
      ctx.save();
      ctx.scale(headW,headH);
      const metal=ctx.createLinearGradient(0,-.55,0,.1);
      metal.addColorStop(0,"#fff9c7"); metal.addColorStop(.36,"#db9032");
      metal.addColorStop(.58,"#fff4a0"); metal.addColorStop(1,"#622919");
      ctx.fillStyle=metal; ctx.strokeStyle="#452919"; ctx.lineWidth=.009;
      // Paired forked antlers and a layered, swept-back mane.
      for(const side of [-1,1]){
        ctx.save(); ctx.translate(side*.055,0);ctx.rotate(side*.12);ctx.scale(side < 0 ? .84 : 1,side < 0 ? .76 : 1);
        ctx.beginPath(); ctx.moveTo(.24,-.08);
        ctx.lineTo(-.06,-.32); ctx.lineTo(-.15,-.51); ctx.lineTo(-.16,-.36);
        ctx.lineTo(-.32,-.39); ctx.lineTo(-.48,-.56); ctx.lineTo(-.41,-.37);
        ctx.lineTo(-.62,-.42); ctx.quadraticCurveTo(-.43,-.31,-.15,-.27);
        ctx.lineTo(.08,.03); ctx.closePath(); ctx.fill();ctx.stroke();
        for(let j=0;j<5;j++){
          ctx.rotate(-.098*side);
          ctx.beginPath();ctx.moveTo(.07,-.06);
          ctx.quadraticCurveTo(-.24,-.19,-.56+j*.04,-.16+.022*Math.sin(t*4+j));
          ctx.quadraticCurveTo(-.34,-.05,.03,.04);ctx.fill();ctx.stroke();
        }
        ctx.restore();
      }
      ctx.restore();
    }
    ctx.drawImage(rig.head, -pivotX, -pivotY, headW, headH);

    // The pearl follows the muzzle in local coordinates, so the orbit stays
    // aligned during the entrance, turn and final dive.
    if (sovereign && headW>12) {
      ctx.save();
      ctx.translate(snoutLocalX+headW*.19,snoutLocalY+headH*(.035+.034*Math.sin(t*3)));
      const r=headW*.067;
      ctx.scale(r,r);
      const pearl=ctx.createRadialGradient(-.32,-.35,.04,0,0,2.75);
      pearl.addColorStop(0,"#ffffff");pearl.addColorStop(.19,"#bcfff3");
      pearl.addColorStop(.32,"#12afbe");pearl.addColorStop(.36,"#ffe5a0");
      pearl.addColorStop(.4,"#58fcff77");pearl.addColorStop(1,"#06abcd00");
      ctx.fillStyle=pearl;ctx.fillRect(-3,-3,6,6);
      ctx.rotate(t*1.55);
      for(let j=0;j<3;j++){
        ctx.rotate(Math.PI*2/3);ctx.beginPath();
        ctx.moveTo(1.18,-.24);ctx.quadraticCurveTo(1.7,.36,.8,1.28);
        ctx.quadraticCurveTo(1.25,.45,1.18,-.24);
        ctx.fillStyle="#ffe392";ctx.fill();
      }
      ctx.restore();
    }

    // Live glowing crimson-gold Sovereign eye glint
    const eyeX = headW * 0.685 - pivotX;
    const eyeY = headH * 0.455 - pivotY;
    const eyePulse = 0.78 + 0.22 * Math.sin(t * 6.4 + phaseOffset);
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    const eyeR = Math.max(1.2, headW * 0.072);
    const eyeGrad = ctx.createRadialGradient(eyeX, eyeY, 0.3, eyeX, eyeY, eyeR);
    eyeGrad.addColorStop(0, `rgba(255, 246, 220, ${(0.98 * eyePulse).toFixed(3)})`);
    eyeGrad.addColorStop(0.32, `rgba(255, 52, 58, ${(0.9 * eyePulse).toFixed(3)})`);
    eyeGrad.addColorStop(1, "rgba(255, 20, 40, 0)");
    ctx.fillStyle = eyeGrad;
    ctx.beginPath();
    ctx.arc(eyeX, eyeY, eyeR, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Dual-layer flowing imperial whiskers (soft luminous aura + razor-thin bright silver-gold filament)
    ctx.lineCap = "round";
    for (const s of [-1, 1] as const) {
      const w1 = Math.sin(t * 6.8 + s + phaseOffset) * headH * 0.082;
      const w2 = Math.cos(t * 5.6 - s + phaseOffset) * headH * 0.125;
      ctx.beginPath();
      ctx.moveTo(snoutLocalX, snoutLocalY + s * headH * 0.02);
      ctx.bezierCurveTo(
        snoutLocalX + headW * 0.15,
        snoutLocalY + s * headH * 0.16 + w1,
        snoutLocalX - headW * 0.24,
        snoutLocalY + s * headH * 0.35 + w2,
        snoutLocalX - headW * 0.62,
        snoutLocalY + s * headH * 0.4 - w1
      );
      ctx.strokeStyle = darkSurface ? "rgba(130, 236, 252, 0.34)" : "rgba(218, 174, 78, 0.28)";
      ctx.lineWidth = Math.max(1.8, bodyH * 0.044 * headScale);
      ctx.stroke();

      ctx.strokeStyle = "rgba(248, 252, 255, 0.9)";
      ctx.lineWidth = Math.max(0.75, bodyH * 0.014 * headScale);
      ctx.stroke();
    }

    if (!sovereign) {
    // Luminous Celestial Long Châu (Spirit Pearl) with rotating 4-point star glint
    const pearlX = snoutLocalX + headW * (0.22 + 0.026 * Math.sin(t * 4.2 + phaseOffset));
    const pearlY = snoutLocalY + headH * (0.036 * Math.sin(t * 5.0 + phaseOffset));
    const pearlR = Math.max(1.8, bodyH * headScale * (0.15 + 0.018 * Math.sin(t * 5.8 + phaseOffset)));
    ctx.save();
    if (darkSurface) ctx.globalCompositeOperation = "lighter";
    const pGrad = ctx.createRadialGradient(pearlX, pearlY, 0.4, pearlX, pearlY, pearlR);
    pGrad.addColorStop(0, "#ffffff");
    pGrad.addColorStop(0.26, "#d4fbff");
    pGrad.addColorStop(0.58, "rgba(116, 228, 246, 0.46)");
    pGrad.addColorStop(0.84, "rgba(244, 206, 114, 0.18)");
    pGrad.addColorStop(1, "rgba(116, 228, 246, 0)");
    ctx.fillStyle = pGrad;
    ctx.beginPath();
    ctx.arc(pearlX, pearlY, pearlR, 0, Math.PI * 2);
    ctx.fill();
    drawFourPointStar(ctx, pearlX, pearlY, pearlR * 0.72, t * 1.6, "#fffdf5", 0.92);
    ctx.restore();
    }

    ctx.restore();
  }

  const cosA = Math.cos(headAng);
  const sinA = Math.sin(headAng);
  const snoutWorldX = neck.x + snoutLocalX * cosA - snoutLocalY * sinA;
  const snoutWorldY = neck.y + snoutLocalX * sinA + snoutLocalY * cosA;
  const tail = nodes[count - 1];
  return { snoutX: snoutWorldX, snoutY: snoutWorldY, tailX: tail.x, tailY: tail.y };
}

export const ThienDaoAuraCanvas = React.memo(function ThienDaoAuraCanvas({
  mode,
  className = "",
}: ThienDaoAuraCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    if (mode === "popup") {
      activePopupCanvasCount += 1;
    }

    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const rig = getDragonRig();
    const skinner = getSharedSkinner();

    let rafId = 0;
    let width = 0;
    let height = 0;
    let dpr = 1;
    let arcTable: EllipseArcTable | null = null;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const w = canvas.clientWidth || rect.width;
      const h = canvas.clientHeight || rect.height;
      if (w < 10 || h < 10) return;
      width = w;
      height = h;
      // Full crisp Retina 2x for pop-up (only 1 dragon renders at a time!), 1.5x for ambient title
      dpr = Math.min(window.devicePixelRatio || 1, mode === "popup" ? 2 : 1.5);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      const rx = mode === "popup" ? Math.min(width * (width <= 640 ? 0.346 : 0.352), 292) : Math.min(width * 0.36, 202);
      const ry = mode === "popup" ? Math.min(height * 0.301, 109) : Math.min(height * 0.22, 50);
      arcTable = buildEllipseArcTable(rx, ry, 128);
    };

    resize();
    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined") {
      ro = new ResizeObserver(resize);
      ro.observe(canvas);
    }
    window.addEventListener("resize", resize);

    const nodeCount = mode === "popup" ? 84 : 42;
    const nodesA: SpineNode[] = Array.from({ length: nodeCount }, () => ({
      x: 0,
      y: 0,
      tx: 1,
      ty: 0,
      ang: 0,
    }));
    const scalesA = new Float32Array(nodeCount);
    const progressA = new Float32Array(nodeCount);

    const maxParticles = mode === "popup" ? 42 : 24;
    const particles: SparkParticle[] = Array.from({ length: maxParticles }, () => ({
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      size: 2,
      life: 1,
      maxLife: 1,
      kind: "cyan",
      rot: 0,
      vrot: 0,
    }));
    let nextP = 0;
    let emitAccum = 0;

    const spawn = (x: number, y: number, kind: SparkParticle["kind"]) => {
      const p = particles[nextP];
      nextP = (nextP + 1) % maxParticles;
      const a = Math.random() * Math.PI * 2;
      const spd = kind === "orb" || kind === "filigree" ? 7 + Math.random() * 14 : 11 + Math.random() * 24;
      p.x = x + (Math.random() - 0.5) * 16;
      p.y = y + (Math.random() - 0.5) * 16;
      p.vx = Math.cos(a) * spd;
      p.vy = Math.sin(a) * spd - 9;
      p.size =
        kind === "filigree"
          ? 5.5 + Math.random() * 5.5
          : kind === "orb"
            ? 2.0 + Math.random() * 2.4
            : 2.2 + Math.random() * 3.0;
      p.life = 0;
      p.maxLife = kind === "orb" || kind === "filigree" ? 0.95 + Math.random() * 0.85 : 0.65 + Math.random() * 0.65;
      p.kind = kind;
      p.rot = Math.random() * Math.PI * 2;
      p.vrot = (Math.random() - 0.5) * 2.2;
    };

    const startTime = performance.now();
    let prevTime = startTime;

    const frame = (now: number) => {
      rafId = requestAnimationFrame(frame);
      if (
        document.hidden || document.documentElement.dataset.motion==="off" || document.documentElement.dataset.v15Quality==="low" || document.querySelector("dialog[open]") ||
        (mode === "title" && document.documentElement.classList.contains("perf-lite")) ||
        (mode === "title" && activePopupCanvasCount > 0) ||
        width < 10 ||
        height < 10 ||
        !arcTable ||
        !rig.ready
      ) {
        prevTime = now;
        return;
      }

      const lite = document.documentElement.classList.contains("perf-lite");
      if (now - prevTime < (lite || calm ? 31 : 15)) return;
      const dt = Math.min(0.05, Math.max(0.001, (now - prevTime) / 1000));
      prevTime = now;
      const t = calm ? 2.4 : (now - startTime) / 1000;

      ctx.clearRect(0, 0, width, height);

      const darkSurface = mode === "popup" ? true : isDarkTheme();
      const cx = width * 0.5;
      const cy = height * 0.5;
      const { rx, ry, totalLen } = arcTable;

      // Pop-up entrance (0 -> 0.85s) & exit choreography (6.5s -> 8.35s inward spiral dive)
      const enterDurSec = mode === "popup" ? 0.85 : null;
      const enterAlpha = enterDurSec ? quinticSmooth(t / 0.55) : 1;
      const exitStartSec = mode === "popup" ? 6.5 : null;
      const diveOverall =
        exitStartSec !== null ? Math.max(0, Math.min(1, (t - exitStartSec) / 1.85)) : 0;
      const ribbonAlpha = enterAlpha * (1 - Math.max(0, (diveOverall - 0.25) / 0.75));

      // 1. Swirling ice-cyan & antique-gold halo ribbons contracting gracefully as dragon dives in
      const ribbonShrink = 1 - diveOverall * 0.42;
      drawSwirlingHaloRibbons(ctx, cx, cy, rx * ribbonShrink, ry * ribbonShrink, t, darkSurface, ribbonAlpha);

      // 2. Glowing inward Dao seal vortex at center while dragon dives inside
      if (mode === "popup" && diveOverall > 0.01) {
        drawInwardDiveVortex(ctx, cx, cy, diveOverall, t);
      }

      // 3. Single Sovereign Dragon gliding at constant pixel velocity around the perimeter
      const bodyH =
        mode === "popup"
          ? Math.min(92, width * (width <= 640 ? 0.114 : 0.125))
          : Math.max(52, Math.min(72, width * 0.128));
      // Constant pixel speed (px/sec) along the arc-length table.
      const pxPerSec = totalLen * (mode === "popup" ? 0.159 : 0.145);
      const headArcDist = t * pxPerSec - totalLen * 0.24;
      const dragonArcLen = Math.min(totalLen * 0.56, bodyH * (mode === "popup" ? 6.35 : 5.6));

      buildSerpentineSpine(
        nodesA,
        scalesA,
        progressA,
        nodeCount,
        cx,
        cy,
        arcTable,
        headArcDist,
        dragonArcLen,
        1,
        t,
        mode === "popup" ? bodyH * 0.069 : 7.0,
        6.2,
        0,
        enterDurSec,
        exitStartSec
      );

      // Fade cleanly only after the tail finishes diving inside
      const tailProg = progressA[nodeCount - 1];
      const dragonAlpha = enterAlpha * Math.max(0, 1 - Math.max(0, (tailProg - 0.7) / 0.3));

      if (dragonAlpha > 0.01) {
        const posA = drawDragonRig(
          ctx,
          skinner,
          rig,
          nodesA,
          scalesA,
          progressA,
          nodeCount,
          bodyH,
          width,
          height,
          dpr,
          t,
          0,
          dragonAlpha,
          darkSurface,
          0, mode === "popup"
        );

        // Frame-rate-independent particle emission (identical on 60Hz, 120Hz, 144Hz screens)
        const emitRate = calm ? 0 : lite ? 10 : mode === "popup" ? 28 : 18;
        emitAccum += dt * emitRate;
        while (emitAccum >= 1) {
          emitAccum -= 1;
          const r = Math.random();
          if (r < 0.52) {
            const midIdx = Math.floor(Math.random() * nodeCount);
            if (scalesA[midIdx] > 0.15) {
              spawn(nodesA[midIdx].x, nodesA[midIdx].y, Math.random() < 0.52 ? "cyan" : "gold");
            }
          } else if (r < 0.78 && scalesA[nodeCount - 1] > 0.15) {
            spawn(posA.tailX, posA.tailY, Math.random() < 0.36 ? "filigree" : "orb");
          } else if (scalesA[0] > 0.15) {
            spawn(posA.snoutX, posA.snoutY, "orb");
          }
          if (mode === "popup" && diveOverall > 0.08 && diveOverall < 0.9 && Math.random() < 0.45) {
            spawn(cx, cy, Math.random() < 0.5 ? "cyan" : "gold");
          }
        }
      }

      // 4. Frame-rate-independent celestial stardust, crystal orbs & filigree spirit rings
      const drag = Math.exp(-1.9 * dt);
      for (let i = 0; i < maxParticles; i++) {
        const p = particles[i];
        if (p.life >= p.maxLife) continue;
        p.life += dt;
        const progress = p.life / p.maxLife;
        if (progress >= 1) continue;

        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vx *= drag;
        p.vy *= drag;
        p.rot += p.vrot * dt;

        const fade = Math.sin(progress * Math.PI);

        if (p.kind === "orb") {
          ctx.save();
          ctx.globalAlpha = fade * (darkSurface ? 0.88 : 0.7);
          ctx.strokeStyle = darkSurface ? "rgba(210, 246, 255, 0.85)" : "rgba(72, 134, 148, 0.72)";
          ctx.fillStyle = darkSurface ? "rgba(154, 232, 248, 0.22)" : "rgba(160, 218, 230, 0.24)";
          ctx.lineWidth = 0.95;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = "#ffffff";
          ctx.beginPath();
          ctx.arc(p.x - p.size * 0.3, p.y - p.size * 0.3, Math.max(0.65, p.size * 0.26), 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        } else if (p.kind === "filigree") {
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot);
          ctx.globalAlpha = fade * (darkSurface ? 0.74 : 0.56);
          ctx.strokeStyle = darkSurface ? "rgba(232, 244, 255, 0.84)" : "rgba(128, 102, 56, 0.66)";
          ctx.lineWidth = 1.05;
          ctx.beginPath();
          ctx.arc(0, 0, p.size * (0.7 + progress * 0.5), 0, Math.PI * 1.6);
          ctx.stroke();
          ctx.restore();
        } else {
          // Delicate 4-point celestial star glints (cyan & molten gold)
          const starColor = p.kind === "cyan" ? "#9ef0ff" : "#ffe094";
          ctx.save();
          if (darkSurface) ctx.globalCompositeOperation = "lighter";
          drawFourPointStar(
            ctx,
            p.x,
            p.y,
            p.size * (0.55 + fade * 0.72),
            p.rot,
            starColor,
            fade * (darkSurface ? 0.92 : 0.78)
          );
          ctx.restore();
        }
      }
    };

    rafId = requestAnimationFrame(frame);

    return () => {
      if (mode === "popup") {
        activePopupCanvasCount = Math.max(0, activePopupCanvasCount - 1);
      }
      cancelAnimationFrame(rafId);
      if (ro) ro.disconnect();
      window.removeEventListener("resize", resize);
    };
  }, [mode]);

  return (
    <canvas
      ref={canvasRef}
      className={`td-aura-canvas td-aura-canvas-${mode} ${className}`.trim()}
      aria-hidden="true"
    />
  );
});

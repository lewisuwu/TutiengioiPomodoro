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

  // Traveling spiritual luster wave gliding down metallic scales & ice-cyan dorsal spines
  float wave = 0.5 + 0.5 * sin(v_uv.x * 16.0 - u_time * 5.2);
  float sheen = pow(wave, 5.0) * 0.24 * max(0.0, 1.0 - abs(v_uv.y - 0.42) * 1.55);
  vec3 sheenColor = mix(vec3(1.0, 0.92, 0.68), vec3(0.62, 0.96, 1.0), step(v_uv.y, 0.40));
  rgb += sheenColor * sheen * mix(0.75, 1.15, u_dark);

  // Optional Celestial Azure-Platinum twin dragon shift for 2nd counter-orbiting dragon
  if (u_variant > 0.5) {
    float lum = dot(rgb, vec3(0.299, 0.587, 0.114));
    vec3 coolGold = vec3(
      rgb.r * 0.72 + lum * 0.16,
      rgb.g * 0.92 + lum * 0.14,
      min(1.0, rgb.b * 1.24 + lum * 0.24)
    );
    rgb = mix(rgb, coolGold, 0.72);
  }

  // Slight contrast snap so micro-scales remain razor-sharp on light parchment themes
  if (u_dark < 0.5) {
    rgb = clamp((rgb - 0.5) * 1.08 + 0.5, 0.0, 1.0);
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
    ctx.rotate(p1.ang);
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
  return theme === "night" || theme === "crimson" || theme === "jade";
}

function buildSerpentineSpine(
  nodes: SpineNode[],
  scales: Float32Array,
  progressArr: Float32Array,
  count: number,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  phase0: number,
  arcSpan: number,
  dir: 1 | -1,
  t: number,
  waveBase: number,
  waveFreq: number,
  wavePhase: number,
  exitStartSec: number | null
) {
  const staggerSec = 0.72;
  const diveDurSec = 1.08;

  for (let i = 0; i < count; i++) {
    const u = i / (count - 1); // 0 = neck collar, 1 = tail tip

    // Staggered inward dive progress: head dives into pop-up center first, tail follows in last!
    let p = 0;
    if (exitStartSec !== null && t > exitStartSec) {
      p = Math.max(0, Math.min(1, (t - (exitStartSec + u * staggerSec)) / diveDurSec));
    }
    progressArr[i] = p;
    const ease = p * p * (3 - 2 * p);
    const radiusFactor = Math.max(0, 1 - ease);
    scales[i] = Math.max(0, 1 - ease * 0.96);

    // Spiral inward smoothly as radius contracts toward (cx, cy)
    const theta = phase0 - dir * u * arcSpan + dir * ease * 1.45;
    const cosT = Math.cos(theta);
    const sinT = Math.sin(theta);

    const curRx = rx * radiusFactor;
    const curRy = ry * radiusFactor;
    const bx = cx + curRx * cosT;
    const by = cy + curRy * sinT;

    const tx0 = -dir * rx * sinT;
    const ty0 = dir * ry * cosT;
    const tLen = Math.hypot(tx0, ty0) || 1;
    const nx = -ty0 / tLen;
    const ny = tx0 / tLen;

    const env = 0.22 + 0.92 * Math.sin(Math.min(1, u * 1.15) * Math.PI);
    const tailWhip = u > 0.68 ? (u - 0.68) * 1.45 : 0;
    const wave =
      (Math.sin(u * 13.5 - t * waveFreq + wavePhase) +
        0.32 * Math.sin(u * 6.8 - t * (waveFreq * 0.6) + wavePhase * 1.7)) *
      waveBase *
      (env + tailWhip) *
      radiusFactor;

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
      ry: ry * 1.05,
      start: t * 0.78,
      span: Math.PI * 0.88,
      width: 2.8,
      color: darkSurface ? "rgba(116, 228, 245, 0.34)" : "rgba(52, 140, 152, 0.22)",
    },
    {
      rx: rx * 0.96,
      ry: ry * 0.95,
      start: t * 0.78 + Math.PI,
      span: Math.PI * 0.82,
      width: 2.6,
      color: darkSurface ? "rgba(244, 198, 92, 0.36)" : "rgba(186, 134, 34, 0.24)",
    },
    {
      rx: rx * 1.09,
      ry: ry * 1.12,
      start: -t * 0.52,
      span: Math.PI * 0.62,
      width: 1.7,
      color: darkSurface ? "rgba(235, 248, 255, 0.24)" : "rgba(176, 138, 62, 0.18)",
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
  const maxR = 64 * (0.45 + 0.55 * (1 - diveOverall));

  ctx.save();
  ctx.globalCompositeOperation = "lighter";

  // Luminous golden-cyan absorption core inside the pop-up
  const grad = ctx.createRadialGradient(cx, cy, 2, cx, cy, maxR);
  grad.addColorStop(0, `rgba(255, 252, 236, ${(0.72 * bell).toFixed(3)})`);
  grad.addColorStop(0.32, `rgba(126, 232, 248, ${(0.45 * bell).toFixed(3)})`);
  grad.addColorStop(0.68, `rgba(238, 194, 92, ${(0.24 * bell).toFixed(3)})`);
  grad.addColorStop(1, "rgba(126, 232, 248, 0)");
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(cx, cy, maxR, 0, Math.PI * 2);
  ctx.fill();

  // Spinning contracting vortex arcs drawing the dragon inward
  ctx.translate(cx, cy);
  ctx.rotate(t * 5.2);
  for (let arm = 0; arm < 3; arm++) {
    ctx.rotate((Math.PI * 2) / 3);
    ctx.strokeStyle =
      arm % 2 === 0
        ? `rgba(148, 240, 252, ${(0.62 * bell).toFixed(3)})`
        : `rgba(246, 212, 124, ${(0.58 * bell).toFixed(3)})`;
    ctx.lineWidth = 1.9 * bell;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.arc(0, 0, maxR * 0.58, 0, Math.PI * 0.95);
    ctx.stroke();
  }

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
  phaseOffset: number
): { snoutX: number; snoutY: number; tailX: number; tailY: number } {
  // 1. Subtle luminous spiritual qi glow trail right beneath the dragon's spine
  // (Light themes use soft warm golden glow instead of dark gray shadow so there's zero smudging!)
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(nodes[0].x, nodes[0].y);
  for (let i = 1; i < count; i++) {
    ctx.lineTo(nodes[i].x, nodes[i].y);
  }
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  if (darkSurface) {
    ctx.globalCompositeOperation = "lighter";
    ctx.lineWidth = bodyH * 0.56;
    ctx.strokeStyle = `rgba(110, 214, 232, ${(0.15 * alpha).toFixed(3)})`;
  } else {
    ctx.lineWidth = bodyH * 0.34;
    ctx.strokeStyle = `rgba(218, 176, 82, ${(0.12 * alpha).toFixed(3)})`;
  }
  ctx.stroke();
  ctx.restore();

  // 2. Articulated 3D CGI Dragon Claws (shrink & tuck cleanly when diving inward)
  const clawW = bodyH * 0.5;
  const clawH = clawW * (DRAGON_CLAW_H / DRAGON_CLAW_W);
  const limbs = [
    { idx: Math.round(count * 0.25), scale: 1.0, phase: 0 },
    { idx: Math.round(count * 0.62), scale: 0.9, phase: 1.9 },
  ];
  ctx.save();
  for (const limb of limbs) {
    const idx = Math.min(count - 3, limb.idx);
    const lScale = scales[idx];
    const lProg = progressArr[idx];
    const lAlpha = alpha * Math.max(0, 1 - Math.max(0, (lProg - 0.45) / 0.55));
    if (lScale < 0.08 || lAlpha <= 0.02) continue;

    const ln = nodes[idx];
    const swing = Math.sin(t * 6.4 + limb.phase + phaseOffset) * 0.24;
    const lw = clawW * limb.scale * lScale;
    const lh = clawH * limb.scale * lScale;
    ctx.save();
    ctx.globalAlpha = lAlpha;
    ctx.translate(ln.x - ln.ty * (bodyH * 0.14 * lScale), ln.y + ln.tx * (bodyH * 0.14 * lScale));
    ctx.rotate(ln.ang + 0.18 + swing);
    ctx.drawImage(rig.claw, -lw * 0.16, -lh * 0.26, lw, lh);
    ctx.restore();
  }
  ctx.restore();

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

  // 4. Rigid Razor-Sharp 3D CGI Roaring Sovereign Head (dives into pop-up center first!)
  const neck = nodes[0];
  const headScale = scales[0];
  const headProg = progressArr[0];
  const headAlpha = alpha * Math.max(0, 1 - Math.max(0, (headProg - 0.52) / 0.48));
  const headW = bodyH * 1.24 * headScale;
  const headH = headW * (DRAGON_HEAD_H / DRAGON_HEAD_W);
  const headBob = Math.sin(t * 5.6 + phaseOffset) * 0.055 * headScale;
  const headAng = neck.ang + headBob;
  const pivotX = headW * 0.36;
  const pivotY = headH * 0.66;
  const snoutLocalX = headW * 0.945 - pivotX;
  const snoutLocalY = headH * 0.595 - pivotY;

  if (headScale > 0.06 && headAlpha > 0.02) {
    ctx.save();
    ctx.globalAlpha = headAlpha;
    ctx.translate(neck.x, neck.y);
    ctx.rotate(headAng);

    ctx.drawImage(rig.head, -pivotX, -pivotY, headW, headH);

    // Live glowing crimson-ruby eye glint
    const eyeX = headW * 0.735 - pivotX;
    const eyeY = headH * 0.462 - pivotY;
    const eyePulse = 0.75 + 0.25 * Math.sin(t * 7.2 + phaseOffset);
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    const eyeGrad = ctx.createRadialGradient(eyeX, eyeY, 0.4, eyeX, eyeY, Math.max(1, headW * 0.075));
    eyeGrad.addColorStop(0, `rgba(255, 225, 225, ${(0.95 * eyePulse).toFixed(3)})`);
    eyeGrad.addColorStop(0.32, `rgba(255, 38, 52, ${(0.88 * eyePulse).toFixed(3)})`);
    eyeGrad.addColorStop(1, "rgba(255, 20, 40, 0)");
    ctx.fillStyle = eyeGrad;
    ctx.beginPath();
    ctx.arc(eyeX, eyeY, Math.max(1, headW * 0.075), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Two live dynamically waving crystalline silver-gold dragon whiskers
    ctx.strokeStyle = "rgba(232, 248, 255, 0.86)";
    ctx.lineWidth = Math.max(0.8, bodyH * 0.015 * headScale);
    ctx.lineCap = "round";
    for (const s of [-1, 1] as const) {
      const w1 = Math.sin(t * 7.6 + s + phaseOffset) * headH * 0.085;
      const w2 = Math.cos(t * 6.4 - s + phaseOffset) * headH * 0.12;
      ctx.beginPath();
      ctx.moveTo(snoutLocalX, snoutLocalY + s * headH * 0.02);
      ctx.bezierCurveTo(
        snoutLocalX + headW * 0.14,
        snoutLocalY + s * headH * 0.16 + w1,
        snoutLocalX - headW * 0.22,
        snoutLocalY + s * headH * 0.34 + w2,
        snoutLocalX - headW * 0.54,
        snoutLocalY + s * headH * 0.38 - w1
      );
      ctx.stroke();
    }

    // Luminous Crystal Spirit Pearl (Long Châu) hovering in front of the roaring jaws
    const pearlX = snoutLocalX + headW * (0.21 + 0.03 * Math.sin(t * 4.6 + phaseOffset));
    const pearlY = snoutLocalY + headH * (0.04 * Math.sin(t * 5.4 + phaseOffset));
    const pearlR = Math.max(1.5, bodyH * headScale * (0.145 + 0.02 * Math.sin(t * 6.2 + phaseOffset)));
    const pGrad = ctx.createRadialGradient(pearlX, pearlY, 0.5, pearlX, pearlY, pearlR);
    pGrad.addColorStop(0, "#ffffff");
    pGrad.addColorStop(0.28, "#c8f8ff");
    pGrad.addColorStop(0.62, "rgba(116, 224, 242, 0.45)");
    pGrad.addColorStop(1, "rgba(116, 224, 242, 0)");
    ctx.fillStyle = pGrad;
    ctx.beginPath();
    ctx.arc(pearlX, pearlY, pearlR, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(pearlX, pearlY, pearlR * 0.28, 0, Math.PI * 2);
    ctx.fill();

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

    const rig = getDragonRig();
    const skinner = getSharedSkinner();

    let rafId = 0;
    let width = 0;
    let height = 0;
    let dpr = 1;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const w = canvas.clientWidth || rect.width;
      const h = canvas.clientHeight || rect.height;
      if (w < 10 || h < 10) return;
      width = w;
      height = h;
      dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined") {
      ro = new ResizeObserver(resize);
      ro.observe(canvas);
    }
    window.addEventListener("resize", resize);

    const nodeCount = mode === "popup" ? 44 : 38;
    const nodesA: SpineNode[] = Array.from({ length: nodeCount }, () => ({
      x: 0,
      y: 0,
      tx: 1,
      ty: 0,
      ang: 0,
    }));
    const scalesA = new Float32Array(nodeCount);
    const progressA = new Float32Array(nodeCount);

    const maxParticles = mode === "popup" ? 32 : 22;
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

    const spawn = (x: number, y: number, kind: SparkParticle["kind"]) => {
      const p = particles[nextP];
      nextP = (nextP + 1) % maxParticles;
      const a = Math.random() * Math.PI * 2;
      const spd = kind === "orb" || kind === "filigree" ? 6 + Math.random() * 14 : 10 + Math.random() * 26;
      p.x = x + (Math.random() - 0.5) * 18;
      p.y = y + (Math.random() - 0.5) * 18;
      p.vx = Math.cos(a) * spd;
      p.vy = Math.sin(a) * spd - 10;
      p.size =
        kind === "filigree"
          ? 6 + Math.random() * 6
          : kind === "orb"
            ? 2.2 + Math.random() * 2.8
            : 1.2 + Math.random() * 2.4;
      p.life = 0;
      p.maxLife = kind === "orb" || kind === "filigree" ? 0.9 + Math.random() * 0.9 : 0.55 + Math.random() * 0.7;
      p.kind = kind;
      p.rot = Math.random() * Math.PI * 2;
      p.vrot = (Math.random() - 0.5) * 2.4;
    };

    const startTime = performance.now();
    let prevTime = startTime;

    const frame = (now: number) => {
      rafId = requestAnimationFrame(frame);
      if (
        document.hidden ||
        document.documentElement.classList.contains("perf-lite") ||
        (mode === "title" && activePopupCanvasCount > 0) ||
        width < 10 ||
        height < 10 ||
        !rig.ready
      ) {
        prevTime = now;
        return;
      }

      const dt = Math.min(0.05, Math.max(0.001, (now - prevTime) / 1000));
      prevTime = now;
      const t = (now - startTime) / 1000;

      ctx.clearRect(0, 0, width, height);

      const darkSurface = mode === "popup" ? true : isDarkTheme();
      const cx = width * 0.5;
      const cy = height * 0.5;
      const rx = mode === "popup" ? Math.min(width * 0.41, 286) : Math.min(width * 0.36, 202);
      const ry = mode === "popup" ? Math.min(height * 0.34, 102) : Math.min(height * 0.22, 50);

      // Pop-up exit choreography: at t = 6.5s -> 8.3s, the dragon spirals & dives into the pop-up center!
      const exitStartSec = mode === "popup" ? 6.5 : null;
      const diveOverall =
        exitStartSec !== null ? Math.max(0, Math.min(1, (t - exitStartSec) / 1.85)) : 0;
      const ribbonAlpha = 1 - Math.max(0, (diveOverall - 0.25) / 0.75);

      // 1. Swirling ice-cyan & antique-gold halo ribbons contracting slightly as dragon dives in
      const ribbonShrink = 1 - diveOverall * 0.42;
      drawSwirlingHaloRibbons(ctx, cx, cy, rx * ribbonShrink, ry * ribbonShrink, t, darkSurface, ribbonAlpha);

      // 2. Glowing inward absorption vortex at the center of the pop-up while dragon flies inside
      if (mode === "popup" && diveOverall > 0.01) {
        drawInwardDiveVortex(ctx, cx, cy, diveOverall, t);
      }

      // 3. Single Razor-Sharp 3D CGI Sovereign Dragon slithering 360° clockwise cleanly around the card border
      const speedA = mode === "popup" ? 0.96 : 0.84;
      const phaseA = t * speedA - Math.PI * 0.55;
      const arcSpanA = mode === "popup" ? Math.PI * 1.05 : Math.PI * 1.22;
      const bodyH =
        mode === "popup"
          ? Math.max(46, Math.min(58, width * 0.08))
          : Math.max(52, Math.min(72, width * 0.128));

      buildSerpentineSpine(
        nodesA,
        scalesA,
        progressA,
        nodeCount,
        cx,
        cy,
        rx,
        ry,
        phaseA,
        arcSpanA,
        1,
        t,
        mode === "popup" ? 6.5 : 7.5,
        6.8,
        0,
        exitStartSec
      );

      // Fade overall dragon body cleanly only after the tail finishes diving inside
      const tailProg = progressA[nodeCount - 1];
      const dragonAlpha = Math.max(0, 1 - Math.max(0, (tailProg - 0.7) / 0.3));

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
          0
        );

        // Emit crystalline orbs, silver filigree rings & cyan-gold sparks
        if (Math.random() < (mode === "popup" ? 0.85 : 0.58)) {
          const midIdx = Math.floor(Math.random() * nodeCount);
          if (scalesA[midIdx] > 0.15) {
            spawn(nodesA[midIdx].x, nodesA[midIdx].y, Math.random() < 0.55 ? "cyan" : "gold");
          }
          if (scalesA[nodeCount - 1] > 0.15 && Math.random() < 0.34) {
            spawn(posA.tailX, posA.tailY, Math.random() < 0.32 ? "filigree" : "orb");
          }
          if (scalesA[0] > 0.15 && Math.random() < 0.28) {
            spawn(posA.snoutX, posA.snoutY, "orb");
          }
        }
        // Extra inward absorption burst right at center as dragon dives in
        if (mode === "popup" && diveOverall > 0.08 && diveOverall < 0.9 && Math.random() < 0.65) {
          spawn(cx, cy, Math.random() < 0.5 ? "cyan" : "gold");
        }
      }

      // 4. Update & draw particles (sparks + crystalline water orbs + filigree spirit rings)
      for (let i = 0; i < maxParticles; i++) {
        const p = particles[i];
        if (p.life >= p.maxLife) continue;
        p.life += dt;
        const progress = p.life / p.maxLife;
        if (progress >= 1) continue;

        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vx *= 0.975;
        p.vy *= 0.975;
        p.rot += p.vrot * dt;

        const fade = Math.sin(progress * Math.PI);

        if (p.kind === "orb") {
          ctx.save();
          ctx.globalAlpha = fade * (darkSurface ? 0.9 : 0.72);
          ctx.strokeStyle = darkSurface ? "rgba(210, 246, 255, 0.85)" : "rgba(72, 134, 148, 0.75)";
          ctx.fillStyle = darkSurface ? "rgba(154, 232, 248, 0.24)" : "rgba(160, 218, 230, 0.26)";
          ctx.lineWidth = 1.0;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = "#ffffff";
          ctx.beginPath();
          ctx.arc(p.x - p.size * 0.32, p.y - p.size * 0.32, Math.max(0.7, p.size * 0.28), 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        } else if (p.kind === "filigree") {
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot);
          ctx.globalAlpha = fade * (darkSurface ? 0.78 : 0.58);
          ctx.strokeStyle = darkSurface ? "rgba(225, 240, 250, 0.85)" : "rgba(128, 102, 56, 0.68)";
          ctx.lineWidth = 1.15;
          ctx.beginPath();
          ctx.arc(0, 0, p.size * (0.7 + progress * 0.5), 0, Math.PI * 1.65);
          ctx.stroke();
          ctx.restore();
        } else {
          ctx.save();
          if (darkSurface) ctx.globalCompositeOperation = "lighter";
          ctx.fillStyle =
            p.kind === "cyan"
              ? `rgba(124, 234, 250, ${(fade * 0.92).toFixed(3)})`
              : `rgba(246, 194, 86, ${(fade * 0.92).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size * (0.45 + fade * 0.65), 0, Math.PI * 2);
          ctx.fill();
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

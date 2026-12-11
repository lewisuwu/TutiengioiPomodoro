"use client";

import React, { useEffect, useRef } from "react";

export type BreakthroughVfxPhase = "confirm" | "lightning" | "success" | "fail";

interface BreakthroughVfxCanvasProps {
  phase: BreakthroughVfxPhase;
  runKey: number;
}

interface Vec2 {
  x: number;
  y: number;
}

interface BoltSegment {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  width: number;
  alpha: number;
}

interface ActiveBolt {
  segments: BoltSegment[];
  life: number;
  maxLife: number;
  color: string;
}

interface CrackVein {
  points: Vec2[];
  branches: Vec2[][];
  width: number;
}

interface GlassShard {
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
  pts: Vec2[];
  life: number;
  maxLife: number;
  tint: string;
  edgeColor: string;
  specular: number;
}

interface PetalParticle {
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

interface SparkMote {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  maxLife: number;
  color: string;
  isStar: boolean;
  rot: number;
  vrot: number;
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function easeOutCubic(x: number): number {
  const c = clamp01(x);
  return 1 - Math.pow(1 - c, 3);
}

function easeInExpo(x: number): number {
  const c = clamp01(x);
  return c === 0 ? 0 : Math.pow(2, 10 * c - 10);
}

function easeOutQuint(x: number): number {
  const c = clamp01(x);
  return 1 - Math.pow(1 - c, 5);
}

/** Generate a realistic jagged branched lightning bolt via midpoint displacement */
function buildLightningBolt(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  color: string,
  baseWidth = 3.2,
  branchChance = 0.34
): ActiveBolt {
  const segments: BoltSegment[] = [];

  const subdivide = (
    ax: number,
    ay: number,
    bx: number,
    by: number,
    depth: number,
    disp: number,
    width: number,
    alpha: number
  ) => {
    if (depth <= 0) {
      segments.push({ x1: ax, y1: ay, x2: bx, y2: by, width, alpha });
      return;
    }
    const mx = (ax + bx) * 0.5;
    const my = (ay + by) * 0.5;
    const dx = bx - ax;
    const dy = by - ay;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;
    const offset = (Math.random() - 0.5) * 2 * disp;
    const px = mx + nx * offset;
    const py = my + ny * offset;

    subdivide(ax, ay, px, py, depth - 1, disp * 0.55, width, alpha);
    subdivide(px, py, bx, by, depth - 1, disp * 0.55, width, alpha);

    if (depth >= 2 && Math.random() < branchChance) {
      const ang = Math.atan2(dy, dx) + (Math.random() < 0.5 ? 1 : -1) * (0.35 + Math.random() * 0.55);
      const bLen = len * (0.35 + Math.random() * 0.35);
      subdivide(
        px,
        py,
        px + Math.cos(ang) * bLen,
        py + Math.sin(ang) * bLen,
        Math.max(1, depth - 2),
        disp * 0.4,
        width * 0.56,
        alpha * 0.78
      );
    }
  };

  const dist = Math.hypot(x2 - x1, y2 - y1);
  subdivide(x1, y1, x2, y2, 4, dist * 0.14, baseWidth, 1);

  return {
    segments,
    life: 0,
    maxLife: 0.22 + Math.random() * 0.22,
    color,
  };
}

function drawBolt(ctx: CanvasRenderingContext2D, bolt: ActiveBolt) {
  const p = bolt.life / bolt.maxLife;
  if (p >= 1) return;
  const flicker = p < 0.25 ? 1 : (1 - p) * (0.65 + 0.35 * Math.sin(p * 42));

  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  // Pass 1: Wide outer plasma halo
  ctx.strokeStyle = bolt.color;
  for (let i = 0; i < bolt.segments.length; i++) {
    const s = bolt.segments[i];
    ctx.globalAlpha = flicker * s.alpha * 0.32;
    ctx.lineWidth = s.width * 4.2;
    ctx.beginPath();
    ctx.moveTo(s.x1, s.y1);
    ctx.lineTo(s.x2, s.y2);
    ctx.stroke();
  }

  // Pass 2: Intense mid glow
  for (let i = 0; i < bolt.segments.length; i++) {
    const s = bolt.segments[i];
    ctx.globalAlpha = flicker * s.alpha * 0.72;
    ctx.lineWidth = s.width * 1.9;
    ctx.beginPath();
    ctx.moveTo(s.x1, s.y1);
    ctx.lineTo(s.x2, s.y2);
    ctx.stroke();
  }

  // Pass 3: Blinding white core
  ctx.strokeStyle = "#ffffff";
  for (let i = 0; i < bolt.segments.length; i++) {
    const s = bolt.segments[i];
    ctx.globalAlpha = flicker * s.alpha * 0.96;
    ctx.lineWidth = Math.max(0.8, s.width * 0.75);
    ctx.beginPath();
    ctx.moveTo(s.x1, s.y1);
    ctx.lineTo(s.x2, s.y2);
    ctx.stroke();
  }
  ctx.restore();
}

/** Generate full-screen spiderweb cracks + 3D polygon shards radiating from impact (cx, cy) */
function buildShatterSystem(
  w: number,
  h: number,
  cx: number,
  cy: number,
  variant: "crimson" | "celestial"
): { veins: CrackVein[]; rings: Vec2[][]; shards: GlassShard[] } {
  const maxR = Math.hypot(w, h) * 0.68;
  const rayCount = variant === "crimson" ? 16 : 14;
  const veins: CrackVein[] = [];
  const rayAngles: number[] = [];
  const rayPaths: Vec2[][] = [];

  for (let i = 0; i < rayCount; i++) {
    const baseAngle =
      (i / rayCount) * Math.PI * 2 + (Math.random() - 0.5) * (Math.PI / rayCount) * 0.65;
    rayAngles.push(baseAngle);

    const pts: Vec2[] = [{ x: cx, y: cy }];
    const branches: Vec2[][] = [];
    const steps = 8;
    let curX = cx;
    let curY = cy;

    for (let s = 1; s <= steps; s++) {
      const frac = s / steps;
      const dist = maxR * Math.pow(frac, 1.15);
      const jitter = (Math.random() - 0.5) * 0.14 * (1 - frac * 0.35);
      const a = baseAngle + jitter;
      curX = cx + Math.cos(a) * dist;
      curY = cy + Math.sin(a) * dist;
      pts.push({ x: curX, y: curY });

      if (s >= 2 && s <= 6 && Math.random() < 0.52) {
        const bAng = a + (Math.random() < 0.5 ? 1 : -1) * (0.28 + Math.random() * 0.42);
        const bLen = maxR * (0.09 + Math.random() * 0.14);
        const midX = curX + Math.cos(bAng + 0.08) * bLen * 0.5;
        const midY = curY + Math.sin(bAng + 0.08) * bLen * 0.5;
        const endX = curX + Math.cos(bAng) * bLen;
        const endY = curY + Math.sin(bAng) * bLen;
        branches.push([
          { x: curX, y: curY },
          { x: midX, y: midY },
          { x: endX, y: endY },
        ]);
      }
    }

    rayPaths.push(pts);
    veins.push({
      points: pts,
      branches,
      width: i % 3 === 0 ? 2.4 : 1.45,
    });
  }

  // Concentric spiderweb fracture rings bridging adjacent radial rays
  const rings: Vec2[][] = [];
  const ringSteps = [1, 2, 3, 5];
  for (const rs of ringSteps) {
    const ringPts: Vec2[] = [];
    for (let i = 0; i < rayCount; i++) {
      const p = rayPaths[i][rs];
      if (p) ringPts.push(p);
    }
    if (ringPts.length > 2) rings.push(ringPts);
  }

  // Generate 3D exploding polygon shards from the fractured web cells
  const shards: GlassShard[] = [];
  const shardCount = variant === "crimson" ? 58 : 48;

  for (let i = 0; i < shardCount; i++) {
    const rayIdx = i % rayCount;
    const nextIdx = (rayIdx + 1) % rayCount;
    const ringBand = 1 + Math.floor(i / rayCount) % 4;
    const pA = rayPaths[rayIdx][ringBand];
    const pB = rayPaths[nextIdx][ringBand];
    const pC = rayPaths[nextIdx][Math.min(7, ringBand + 1)];
    const pD = rayPaths[rayIdx][Math.min(7, ringBand + 1)];

    // Build shard polygon centered around its centroid
    let sx: number;
    let sy: number;
    let poly: Vec2[];

    if (pA && pB && pC && pD && i < rayCount * 3) {
      sx = (pA.x + pB.x + pC.x + pD.x) * 0.25;
      sy = (pA.y + pB.y + pC.y + pD.y) * 0.25;
      const scaleTrim = 0.55 + Math.random() * 0.35;
      poly = [pA, pB, pC, pD].map((p) => ({
        x: (p.x - sx) * scaleTrim,
        y: (p.y - sy) * scaleTrim,
      }));
    } else {
      const ang = Math.random() * Math.PI * 2;
      const dist = 35 + Math.random() * Math.min(w, h) * 0.34;
      sx = cx + Math.cos(ang) * dist;
      sy = cy + Math.sin(ang) * dist;
      const rad = 14 + Math.random() * 34;
      const sides = Math.random() < 0.55 ? 3 : 4;
      poly = [];
      for (let k = 0; k < sides; k++) {
        const ka = (k / sides) * Math.PI * 2 + (Math.random() - 0.5) * 0.6;
        const kr = rad * (0.55 + Math.random() * 0.65);
        poly.push({ x: Math.cos(ka) * kr, y: Math.sin(ka) * kr });
      }
    }

    const outAng = Math.atan2(sy - cy, sx - cx) + (Math.random() - 0.5) * 0.35;
    const distFromCenter = Math.hypot(sx - cx, sy - cy);
    const speed =
      (variant === "crimson" ? 240 : 210) +
      Math.max(0, 320 - distFromCenter * 0.5) +
      Math.random() * 340;

    const tint =
      variant === "crimson"
        ? i % 3 === 0
          ? "rgba(42, 12, 16, 0.78)"
          : i % 3 === 1
            ? "rgba(18, 10, 14, 0.82)"
            : "rgba(96, 22, 24, 0.68)"
        : i % 3 === 0
          ? "rgba(255, 236, 178, 0.55)"
          : i % 3 === 1
            ? "rgba(154, 242, 248, 0.48)"
            : "rgba(255, 252, 240, 0.52)";

    const edgeColor =
      variant === "crimson"
        ? i % 2 === 0
          ? "rgba(255, 92, 74, 0.92)"
          : "rgba(255, 214, 196, 0.85)"
        : i % 2 === 0
          ? "rgba(255, 234, 152, 0.94)"
          : "rgba(166, 248, 255, 0.92)";

    shards.push({
      x: sx,
      y: sy,
      vx: Math.cos(outAng) * speed,
      vy: Math.sin(outAng) * speed - (variant === "crimson" ? 90 : 140),
      gravity: variant === "crimson" ? 680 + Math.random() * 320 : 240 + Math.random() * 180,
      rot: Math.random() * Math.PI * 2,
      vrot: (Math.random() - 0.5) * 7.5,
      tiltX: Math.random() * Math.PI * 2,
      tiltY: Math.random() * Math.PI * 2,
      vtiltX: (Math.random() - 0.5) * 9.5,
      vtiltY: (Math.random() - 0.5) * 8.5,
      pts: poly,
      life: 0,
      maxLife: variant === "crimson" ? 1.85 + Math.random() * 1.15 : 1.55 + Math.random() * 0.95,
      tint,
      edgeColor,
      specular: 0.5 + Math.random() * 0.5,
    });
  }

  return { veins, rings, shards };
}

/** Paint a finely sculpted Xianxia Immortal Sword (Jian) centered on its tip at (0,0) extending up along -Y */
function drawImmortalSword(
  ctx: CanvasRenderingContext2D,
  length: number,
  theme: "celestial" | "crimson",
  alpha: number,
  t: number
) {
  if (alpha <= 0.01) return;
  const bladeLen = length * 0.76;
  const guardY = -bladeLen;
  const hiltLen = length * 0.21;
  const halfW = Math.max(8, length * 0.044);

  ctx.save();
  ctx.globalAlpha = alpha;

  // 1. Radiant Sword Qi Aura Envelope around blade
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  const auraGrad = ctx.createLinearGradient(0, 12, 0, guardY - 16);
  if (theme === "celestial") {
    auraGrad.addColorStop(0, "rgba(255, 255, 255, 0.85)");
    auraGrad.addColorStop(0.28, "rgba(130, 240, 255, 0.52)");
    auraGrad.addColorStop(0.72, "rgba(248, 206, 108, 0.36)");
    auraGrad.addColorStop(1, "rgba(248, 206, 108, 0)");
  } else {
    auraGrad.addColorStop(0, "rgba(255, 232, 224, 0.88)");
    auraGrad.addColorStop(0.25, "rgba(255, 52, 42, 0.62)");
    auraGrad.addColorStop(0.72, "rgba(176, 16, 24, 0.36)");
    auraGrad.addColorStop(1, "rgba(120, 8, 16, 0)");
  }
  ctx.fillStyle = auraGrad;
  ctx.beginPath();
  ctx.moveTo(0, 18);
  ctx.quadraticCurveTo(halfW * 2.4, -bladeLen * 0.32, halfW * 1.9, guardY);
  ctx.lineTo(-halfW * 1.9, guardY);
  ctx.quadraticCurveTo(-halfW * 2.4, -bladeLen * 0.32, 0, 18);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // 2. Sculpted Double-Edged Jian Blade (Left bright bevel + Right shaded bevel)
  // Left bevel
  const leftGrad = ctx.createLinearGradient(-halfW, 0, 0, guardY);
  if (theme === "celestial") {
    leftGrad.addColorStop(0, "#ffffff");
    leftGrad.addColorStop(0.35, "#e6fbff");
    leftGrad.addColorStop(0.75, "#f3d88e");
    leftGrad.addColorStop(1, "#c59842");
  } else {
    leftGrad.addColorStop(0, "#ffe4de");
    leftGrad.addColorStop(0.25, "#ff5c4a");
    leftGrad.addColorStop(0.65, "#46151c");
    leftGrad.addColorStop(1, "#1e0a0e");
  }
  ctx.fillStyle = leftGrad;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(-halfW * 0.72, -bladeLen * 0.14);
  ctx.lineTo(-halfW, guardY);
  ctx.lineTo(0, guardY);
  ctx.closePath();
  ctx.fill();

  // Right bevel
  const rightGrad = ctx.createLinearGradient(0, 0, halfW, guardY);
  if (theme === "celestial") {
    rightGrad.addColorStop(0, "#d4f7ff");
    rightGrad.addColorStop(0.4, "#8fd6e8");
    rightGrad.addColorStop(0.8, "#b78b36");
    rightGrad.addColorStop(1, "#7c581c");
  } else {
    rightGrad.addColorStop(0, "#ff9688");
    rightGrad.addColorStop(0.3, "#981c22");
    rightGrad.addColorStop(0.72, "#240a0e");
    rightGrad.addColorStop(1, "#100407");
  }
  ctx.fillStyle = rightGrad;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(halfW * 0.72, -bladeLen * 0.14);
  ctx.lineTo(halfW, guardY);
  ctx.lineTo(0, guardY);
  ctx.closePath();
  ctx.fill();

  // Razor metallic edge highlight
  ctx.strokeStyle = theme === "celestial" ? "rgba(255, 255, 255, 0.92)" : "rgba(255, 138, 118, 0.9)";
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(-halfW * 0.72, -bladeLen * 0.14);
  ctx.lineTo(-halfW, guardY);
  ctx.moveTo(0, 0);
  ctx.lineTo(halfW * 0.72, -bladeLen * 0.14);
  ctx.lineTo(halfW, guardY);
  ctx.stroke();

  // 3. Glowing Central Spine Fuller + Engraved Xianxia Runes
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  ctx.strokeStyle = theme === "celestial" ? "#9ff6ff" : "#ff4d3b";
  ctx.lineWidth = Math.max(2, halfW * 0.24);
  ctx.beginPath();
  ctx.moveTo(0, -bladeLen * 0.12);
  ctx.lineTo(0, guardY + 6);
  ctx.stroke();

  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(0, -bladeLen * 0.12);
  ctx.lineTo(0, guardY + 6);
  ctx.stroke();

  // Pulsing carved rune ticks down the spine
  const runePulse = 0.55 + 0.45 * Math.sin(t * 10);
  ctx.strokeStyle =
    theme === "celestial"
      ? `rgba(255, 246, 200, ${runePulse.toFixed(2)})`
      : `rgba(255, 180, 148, ${runePulse.toFixed(2)})`;
  ctx.lineWidth = 1.2;
  for (let r = 1; r <= 7; r++) {
    const ry = -bladeLen * (0.2 + r * 0.092);
    const rw = halfW * 0.34;
    ctx.beginPath();
    ctx.moveTo(-rw, ry - 3);
    ctx.lineTo(0, ry);
    ctx.lineTo(rw, ry - 3);
    ctx.stroke();
  }
  ctx.restore();

  // 4. Sculpted Winged Lotus / Dragon-Fang Crossguard (Hộ Thủ)
  const guardW = halfW * 3.8;
  const guardH = halfW * 1.25;
  const guardGrad = ctx.createLinearGradient(-guardW, guardY, guardW, guardY);
  if (theme === "celestial") {
    guardGrad.addColorStop(0, "#b98a32");
    guardGrad.addColorStop(0.3, "#ffe49c");
    guardGrad.addColorStop(0.5, "#fff8dc");
    guardGrad.addColorStop(0.7, "#f0c665");
    guardGrad.addColorStop(1, "#9a6d20");
  } else {
    guardGrad.addColorStop(0, "#240a0e");
    guardGrad.addColorStop(0.3, "#8a2224");
    guardGrad.addColorStop(0.5, "#d84a3e");
    guardGrad.addColorStop(0.7, "#761a1e");
    guardGrad.addColorStop(1, "#1e070a");
  }
  ctx.fillStyle = guardGrad;
  ctx.beginPath();
  ctx.moveTo(0, guardY + guardH * 0.85);
  ctx.quadraticCurveTo(guardW * 0.55, guardY + guardH * 0.55, guardW, guardY - guardH * 0.7);
  ctx.quadraticCurveTo(guardW * 0.45, guardY - guardH * 0.2, 0, guardY - guardH * 0.9);
  ctx.quadraticCurveTo(-guardW * 0.45, guardY - guardH * 0.2, -guardW, guardY - guardH * 0.7);
  ctx.quadraticCurveTo(-guardW * 0.55, guardY + guardH * 0.55, 0, guardY + guardH * 0.85);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = theme === "celestial" ? "#fff5d2" : "#ff8672";
  ctx.lineWidth = 1.2;
  ctx.stroke();

  // Core Spirit Gem inside crossguard
  const gemR = halfW * 0.52;
  const gemGrad = ctx.createRadialGradient(0, guardY - 1, 0.5, 0, guardY, gemR);
  if (theme === "celestial") {
    gemGrad.addColorStop(0, "#ffffff");
    gemGrad.addColorStop(0.45, "#7af4ff");
    gemGrad.addColorStop(1, "#1d7a82");
  } else {
    gemGrad.addColorStop(0, "#fff2e6");
    gemGrad.addColorStop(0.4, "#ff382a");
    gemGrad.addColorStop(1, "#66080c");
  }
  ctx.fillStyle = gemGrad;
  ctx.beginPath();
  ctx.arc(0, guardY, gemR, 0, Math.PI * 2);
  ctx.fill();

  // 5. Cord-Wrapped Hilt & Pommel Ring
  const hiltW = halfW * 0.52;
  ctx.fillStyle = theme === "celestial" ? "#213c44" : "#220c10";
  ctx.fillRect(-hiltW, guardY - hiltLen, hiltW * 2, hiltLen - guardH * 0.4);
  ctx.strokeStyle = theme === "celestial" ? "#e6be68" : "#c63c34";
  ctx.lineWidth = 1.4;
  for (let w = 0; w < 5; w++) {
    const wy = guardY - guardH * 0.55 - w * ((hiltLen - guardH * 0.6) / 5);
    ctx.beginPath();
    ctx.moveTo(-hiltW, wy);
    ctx.lineTo(hiltW, wy - 5);
    ctx.stroke();
  }

  const pommelY = guardY - hiltLen - halfW * 0.4;
  ctx.fillStyle = theme === "celestial" ? "#f2cb6f" : "#c43830";
  ctx.beginPath();
  ctx.arc(0, pommelY, halfW * 0.58, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = theme === "celestial" ? "#fff6d6" : "#ff9480";
  ctx.lineWidth = 1.2;
  ctx.stroke();

  // 6. Live Flowing Silk Sword Tassel (Tua Kiếm)
  const wave1 = Math.sin(t * 7.5) * halfW * 1.4;
  const wave2 = Math.cos(t * 6.2) * halfW * 2.1;
  ctx.strokeStyle = theme === "celestial" ? "#f4cc6c" : "#e8382c";
  ctx.lineWidth = Math.max(2, halfW * 0.24);
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(0, pommelY - halfW * 0.45);
  ctx.bezierCurveTo(
    wave1,
    pommelY - hiltLen * 0.45,
    wave2,
    pommelY - hiltLen * 0.85,
    wave1 * 0.65,
    pommelY - hiltLen * 1.25
  );
  ctx.stroke();

  ctx.restore();
}

/** Draw a rotating multi-layered Sacred Golden Lotus Mandala for Success Ascension */
function drawSacredLotusMandala(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  bloom: number,
  t: number
) {
  if (bloom <= 0.01) return;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.globalCompositeOperation = "lighter";

  // Soft celestial aureole glow
  const glowR = radius * (1.25 + 0.08 * Math.sin(t * 2.4));
  const bgGrad = ctx.createRadialGradient(0, 0, 8, 0, 0, glowR);
  bgGrad.addColorStop(0, `rgba(255, 248, 214, ${(0.34 * bloom).toFixed(3)})`);
  bgGrad.addColorStop(0.45, `rgba(244, 198, 92, ${(0.18 * bloom).toFixed(3)})`);
  bgGrad.addColorStop(0.78, `rgba(126, 224, 212, ${(0.08 * bloom).toFixed(3)})`);
  bgGrad.addColorStop(1, "rgba(244, 198, 92, 0)");
  ctx.fillStyle = bgGrad;
  ctx.beginPath();
  ctx.arc(0, 0, glowR, 0, Math.PI * 2);
  ctx.fill();

  // Outer rotating celestial formation rings
  ctx.save();
  ctx.rotate(t * 0.22);
  ctx.strokeStyle = `rgba(246, 214, 130, ${(0.42 * bloom).toFixed(3)})`;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.96 * bloom, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([5, 9]);
  ctx.beginPath();
  ctx.arc(0, 0, radius * 1.06 * bloom, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();

  // Outer 12 Golden-Rose Petals
  ctx.save();
  ctx.rotate(t * 0.14);
  const outerCount = 12;
  const pLen = radius * 0.88 * bloom;
  const pW = radius * 0.23 * bloom;
  for (let i = 0; i < outerCount; i++) {
    ctx.rotate((Math.PI * 2) / outerCount);
    const pGrad = ctx.createLinearGradient(0, 0, 0, -pLen);
    pGrad.addColorStop(0, `rgba(255, 240, 186, ${(0.28 * bloom).toFixed(3)})`);
    pGrad.addColorStop(0.65, `rgba(246, 178, 192, ${(0.22 * bloom).toFixed(3)})`);
    pGrad.addColorStop(1, `rgba(255, 232, 162, ${(0.48 * bloom).toFixed(3)})`);
    ctx.fillStyle = pGrad;
    ctx.strokeStyle = `rgba(255, 228, 152, ${(0.46 * bloom).toFixed(3)})`;
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(0, -radius * 0.14 * bloom);
    ctx.bezierCurveTo(pW, -pLen * 0.45, pW * 0.72, -pLen * 0.85, 0, -pLen);
    ctx.bezierCurveTo(-pW * 0.72, -pLen * 0.85, -pW, -pLen * 0.45, 0, -radius * 0.14 * bloom);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();

  // Inner 8 Counter-Rotating Jade-Gold Petals
  ctx.save();
  ctx.rotate(-t * 0.2);
  const innerCount = 8;
  const iLen = radius * 0.58 * bloom;
  const iW = radius * 0.18 * bloom;
  for (let i = 0; i < innerCount; i++) {
    ctx.rotate((Math.PI * 2) / innerCount);
    ctx.fillStyle = `rgba(255, 238, 182, ${(0.24 * bloom).toFixed(3)})`;
    ctx.strokeStyle = `rgba(176, 246, 238, ${(0.42 * bloom).toFixed(3)})`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, -radius * 0.08 * bloom);
    ctx.bezierCurveTo(iW, -iLen * 0.45, iW * 0.65, -iLen * 0.85, 0, -iLen);
    ctx.bezierCurveTo(-iW * 0.65, -iLen * 0.85, -iW, -iLen * 0.45, 0, -radius * 0.08 * bloom);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();

  ctx.restore();
}

/** Draw rotating Heavenly Tribulation Dao Array during lightning buildup */
function drawTribulationArray(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  t: number
) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.globalCompositeOperation = "lighter";

  // Pulsing energy core
  const pulse = 0.78 + 0.22 * Math.sin(t * 9);
  const grad = ctx.createRadialGradient(0, 0, 4, 0, 0, radius * 1.1);
  grad.addColorStop(0, `rgba(255, 246, 212, ${(0.34 * pulse).toFixed(3)})`);
  grad.addColorStop(0.45, `rgba(116, 206, 255, ${(0.18 * pulse).toFixed(3)})`);
  grad.addColorStop(1, "rgba(116, 206, 255, 0)");
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(0, 0, radius * 1.1, 0, Math.PI * 2);
  ctx.fill();

  // Outer ring + 8 Bagua cardinal ticks
  ctx.save();
  ctx.rotate(t * 0.65);
  ctx.strokeStyle = "rgba(246, 208, 114, 0.58)";
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.stroke();

  ctx.setLineDash([6, 8]);
  ctx.strokeStyle = "rgba(136, 224, 255, 0.45)";
  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.86, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  for (let i = 0; i < 8; i++) {
    ctx.rotate(Math.PI / 4);
    ctx.strokeStyle = "rgba(255, 228, 146, 0.65)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, -radius * 0.86);
    ctx.lineTo(0, -radius * 1.06);
    ctx.stroke();
  }
  ctx.restore();

  // Inner counter-rotating octagon
  ctx.save();
  ctx.rotate(-t * 1.05);
  ctx.strokeStyle = "rgba(156, 232, 255, 0.42)";
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const x = Math.cos(a) * radius * 0.72;
    const y = Math.sin(a) * radius * 0.72;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.stroke();
  ctx.restore();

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

export const BreakthroughVfxCanvas = React.memo(function BreakthroughVfxCanvas({
  phase,
  runKey,
}: BreakthroughVfxCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (phase === "confirm") return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let rafId = 0;
    let width = 0;
    let height = 0;
    let dpr = 1;

    let shatter: { veins: CrackVein[]; rings: Vec2[][]; shards: GlassShard[] } | null = null;
    const bolts: ActiveBolt[] = [];
    const motes: SparkMote[] = [];
    const petals: PetalParticle[] = [];

    const resize = () => {
      width = window.innerWidth || canvas.clientWidth || 1024;
      height = window.innerHeight || canvas.clientHeight || 768;
      dpr = Math.min(window.devicePixelRatio || 1, 1.75);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    window.addEventListener("resize", resize);

    const cx = () => width * 0.5;
    const cy = () => height * 0.5;

    // Pre-seed shatter geometry for success / fail
    if (phase === "fail") {
      shatter = buildShatterSystem(width, height, cx(), cy(), "crimson");
    } else if (phase === "success") {
      shatter = buildShatterSystem(width, height, cx(), cy(), "celestial");
      // Pre-seed 36 graceful 3D peach-blossom petals
      for (let i = 0; i < 36; i++) {
        petals.push({
          x: Math.random() * width,
          y: -Math.random() * height * 0.85,
          vx: 14 + Math.random() * 26,
          vy: 42 + Math.random() * 58,
          size: 7 + Math.random() * 8,
          rot: Math.random() * Math.PI * 2,
          vrot: (Math.random() - 0.5) * 2.4,
          swayPhase: Math.random() * Math.PI * 2,
          swayFreq: 1.5 + Math.random() * 1.8,
          tilt: Math.random() * Math.PI * 2,
          vtilt: 2.2 + Math.random() * 2.5,
          colorA: i % 3 === 0 ? "#ffe2e8" : "#ffcbd8",
          colorB: i % 3 === 0 ? "#f7c978" : "#f28da8",
        });
      }
    }

    const spawnMote = (
      x: number,
      y: number,
      vx: number,
      vy: number,
      color: string,
      size: number,
      maxLife: number,
      isStar: boolean
    ) => {
      if (motes.length > 140) motes.shift();
      motes.push({
        x,
        y,
        vx,
        vy,
        size,
        life: 0,
        maxLife,
        color,
        isStar,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 3.2,
      });
    };

    let burstFired = false;
    let boltAccum = 0;
    let moteAccum = 0;
    const startMs = performance.now();
    let prevMs = startMs;

    const frame = (now: number) => {
      rafId = requestAnimationFrame(frame);
      if (document.hidden || width < 10 || height < 10) {
        prevMs = now;
        return;
      }

      const dt = Math.min(0.05, Math.max(0.001, (now - prevMs) / 1000));
      prevMs = now;
      const t = (now - startMs) / 1000;
      const midX = cx();
      const midY = cy();

      // Physical screen-shake offset on sword impact
      let shakeX = 0;
      let shakeY = 0;
      if (phase === "fail" && t >= 0.22 && t < 1.35) {
        const decay = Math.exp(-4.6 * (t - 0.22));
        const amp = 22 * decay;
        shakeX = Math.sin(t * 78) * amp + (Math.random() - 0.5) * amp * 0.7;
        shakeY = Math.cos(t * 64) * amp + (Math.random() - 0.5) * amp * 0.7;
      } else if (phase === "success" && t >= 0.26 && t < 0.95) {
        const decay = Math.exp(-6.5 * (t - 0.26));
        const amp = 12 * decay;
        shakeX = Math.sin(t * 68) * amp;
        shakeY = Math.cos(t * 58) * amp;
      } else if (phase === "lightning") {
        const amp = 2.8 * Math.min(1, t / 1.2);
        shakeX = (Math.random() - 0.5) * amp;
        shakeY = (Math.random() - 0.5) * amp;
      }

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);
      ctx.save();
      ctx.translate(shakeX, shakeY);

      // =====================================================================
      // PHASE 1: HEAVENLY LIGHTNING TRIBULATION BUILDUP
      // =====================================================================
      if (phase === "lightning") {
        // Storm cloud radial atmosphere
        const skyGrad = ctx.createRadialGradient(midX, midY * 0.55, 20, midX, midY, Math.max(width, height) * 0.75);
        skyGrad.addColorStop(0, "rgba(38, 52, 88, 0.52)");
        skyGrad.addColorStop(0.55, "rgba(12, 16, 30, 0.86)");
        skyGrad.addColorStop(1, "rgba(4, 6, 12, 0.96)");
        ctx.fillStyle = skyGrad;
        ctx.fillRect(-30, -30, width + 60, height + 60);

        // Rotating Heavenly Tribulation Dao Array at center
        drawTribulationArray(ctx, midX, midY, Math.min(width, height) * 0.28, t);

        // Spawn multi-forked heavenly lightning bolts converging toward center
        boltAccum += dt * (4.5 + t * 3.5);
        while (boltAccum >= 1) {
          boltAccum -= 1;
          const startX = midX + (Math.random() - 0.5) * width * 0.88;
          const targetX = midX + (Math.random() - 0.5) * 180;
          const targetY = midY + (Math.random() - 0.5) * 140;
          const isGold = Math.random() < 0.55;
          bolts.push(
            buildLightningBolt(
              startX,
              -10,
              targetX,
              targetY,
              isGold ? "#ffd872" : "#7ad8ff",
              2.6 + Math.random() * 1.4,
              0.38
            )
          );
          for (let k = 0; k < 4; k++) {
            const ang = Math.random() * Math.PI * 2;
            const spd = 60 + Math.random() * 140;
            spawnMote(
              targetX,
              targetY,
              Math.cos(ang) * spd,
              Math.sin(ang) * spd,
              isGold ? "#ffe494" : "#9cf0ff",
              2.5 + Math.random() * 3,
              0.45 + Math.random() * 0.35,
              true
            );
          }
        }

        // Converging spirit sparks pulled inward toward the Dao Array
        moteAccum += dt * 36;
        while (moteAccum >= 1) {
          moteAccum -= 1;
          const a = Math.random() * Math.PI * 2;
          const r = Math.min(width, height) * (0.34 + Math.random() * 0.22);
          const sx = midX + Math.cos(a) * r;
          const sy = midY + Math.sin(a) * r;
          spawnMote(
            sx,
            sy,
            -Math.cos(a) * 190,
            -Math.sin(a) * 190,
            Math.random() < 0.5 ? "#ffe38c" : "#8ae8ff",
            2.2 + Math.random() * 2.5,
            0.55 + Math.random() * 0.35,
            true
          );
        }
      }

      // =====================================================================
      // PHASE 2A: SUCCESS — CELESTIAL SWORD CLEAVES SKY & SHATTERS BOTTLENECK!
      // =====================================================================
      if (phase === "success") {
        const impactT = 0.26;

        // Warm golden-jade celestial backdrop
        const bgAlpha = 0.72 + 0.16 * easeOutCubic(t / 0.8);
        const skyGrad = ctx.createRadialGradient(midX, midY, 10, midX, midY, Math.max(width, height) * 0.75);
        skyGrad.addColorStop(0, `rgba(68, 52, 24, ${bgAlpha.toFixed(3)})`);
        skyGrad.addColorStop(0.55, `rgba(22, 24, 30, ${(bgAlpha * 0.94).toFixed(3)})`);
        skyGrad.addColorStop(1, "rgba(8, 10, 16, 0.92)");
        ctx.fillStyle = skyGrad;
        ctx.fillRect(-30, -30, width + 60, height + 60);

        // 1. Golden Heaven Light Pillar descending behind the Lotus after the sword cleaves!
        if (t >= impactT) {
          const pillarEase = easeOutCubic((t - impactT) / 0.65);
          const pillarW = Math.min(width * 0.44, 460) * (0.75 + 0.25 * pillarEase);
          ctx.save();
          ctx.globalCompositeOperation = "lighter";
          const pGrad = ctx.createLinearGradient(midX - pillarW * 0.5, 0, midX + pillarW * 0.5, 0);
          pGrad.addColorStop(0, "rgba(248, 206, 106, 0)");
          pGrad.addColorStop(0.28, `rgba(248, 206, 106, ${(0.12 * pillarEase).toFixed(3)})`);
          pGrad.addColorStop(0.5, `rgba(255, 250, 224, ${(0.22 * pillarEase).toFixed(3)})`);
          pGrad.addColorStop(0.72, `rgba(130, 234, 226, ${(0.11 * pillarEase).toFixed(3)})`);
          pGrad.addColorStop(1, "rgba(130, 234, 226, 0)");
          ctx.fillStyle = pGrad;
          ctx.fillRect(midX - pillarW * 0.5, 0, pillarW, height);
          ctx.restore();
        }

        // 2. Blooming Sacred Golden Lotus Mandala
        if (t >= impactT + 0.1) {
          const bloom = easeOutQuint((t - (impactT + 0.1)) / 0.95);
          drawSacredLotusMandala(ctx, midX, midY, Math.min(width, height) * 0.36, bloom, t);
        }

        // 3. Diagonal Celestial Sword Cleave (0 -> 0.95s)
        if (t < 1.15) {
          const slashP = clamp01(t / 0.34);
          const easeSlash = easeOutQuint(slashP);
          const swordFade = t < 0.62 ? 1 : 1 - clamp01((t - 0.62) / 0.53);
          const diagLen = Math.hypot(width, height) * 0.62;
          const slashAng = Math.PI * 0.72; // sweeping top-right -> bottom-left
          const startX = midX - Math.cos(slashAng) * diagLen * 0.56;
          const startY = midY - Math.sin(slashAng) * diagLen * 0.56;
          const endX = midX + Math.cos(slashAng) * diagLen * 0.42;
          const endY = midY + Math.sin(slashAng) * diagLen * 0.42;
          const curX = startX + (endX - startX) * easeSlash;
          const curY = startY + (endY - startY) * easeSlash;

          // Blazing Heaven-Splitting Sword Rift Line behind the blade
          if (t >= 0.08) {
            const riftAlpha = (1 - clamp01((t - 0.35) / 0.8)) * clamp01((t - 0.08) / 0.16);
            ctx.save();
            ctx.globalCompositeOperation = "lighter";
            ctx.lineCap = "round";
            const rx1 = midX - Math.cos(slashAng) * diagLen * 0.85;
            const ry1 = midY - Math.sin(slashAng) * diagLen * 0.85;
            const rx2 = midX + Math.cos(slashAng) * diagLen * 0.85;
            const ry2 = midY + Math.sin(slashAng) * diagLen * 0.85;

            ctx.strokeStyle = `rgba(126, 238, 252, ${(0.52 * riftAlpha).toFixed(3)})`;
            ctx.lineWidth = 34 * riftAlpha;
            ctx.beginPath();
            ctx.moveTo(rx1, ry1);
            ctx.lineTo(rx2, ry2);
            ctx.stroke();

            ctx.strokeStyle = `rgba(255, 224, 130, ${(0.78 * riftAlpha).toFixed(3)})`;
            ctx.lineWidth = 14 * riftAlpha;
            ctx.beginPath();
            ctx.moveTo(rx1, ry1);
            ctx.lineTo(rx2, ry2);
            ctx.stroke();

            ctx.strokeStyle = `rgba(255, 255, 255, ${(0.96 * riftAlpha).toFixed(3)})`;
            ctx.lineWidth = 4.5 * riftAlpha;
            ctx.beginPath();
            ctx.moveTo(rx1, ry1);
            ctx.lineTo(rx2, ry2);
            ctx.stroke();
            ctx.restore();
          }

          // The sculpted Celestial Immortal Sword itself!
          ctx.save();
          ctx.translate(curX, curY);
          // Tip points along slashAng: sword tip is at (0,0) pointing +Y, so rotate by slashAng - PI/2
          ctx.rotate(slashAng - Math.PI * 0.5);
          drawImmortalSword(ctx, Math.min(width, height) * 0.56, "celestial", swordFade, t);
          ctx.restore();
        }

        // 4. Golden-Crystal Bottleneck Cracks + Expanding Shockwave Rings + Exploding Shards
        if (t >= impactT && shatter) {
          const dtImpact = t - impactT;

          if (!burstFired) {
            burstFired = true;
            for (let k = 0; k < 44; k++) {
              const a = Math.random() * Math.PI * 2;
              const spd = 120 + Math.random() * 440;
              spawnMote(
                midX,
                midY,
                Math.cos(a) * spd,
                Math.sin(a) * spd,
                k % 2 === 0 ? "#ffe594" : "#98f4ff",
                3 + Math.random() * 4.5,
                0.7 + Math.random() * 0.75,
                true
              );
            }
          }

          // Glowing golden barrier fractures fading as shards fly away
          const crackAlpha = Math.max(0, 1 - dtImpact / 1.05);
          if (crackAlpha > 0.01) {
            ctx.save();
            ctx.globalCompositeOperation = "lighter";
            ctx.lineCap = "round";
            const reveal = easeOutCubic(dtImpact / 0.16);
            for (const vein of shatter.veins) {
              ctx.strokeStyle = `rgba(255, 232, 148, ${(0.65 * crackAlpha).toFixed(3)})`;
              ctx.lineWidth = vein.width * 1.6;
              ctx.beginPath();
              const maxPts = Math.max(2, Math.floor(vein.points.length * reveal));
              ctx.moveTo(vein.points[0].x, vein.points[0].y);
              for (let i = 1; i < maxPts; i++) ctx.lineTo(vein.points[i].x, vein.points[i].y);
              ctx.stroke();
            }
            ctx.restore();
          }

          // Double expanding celestial shockwave rings
          if (dtImpact < 1.1) {
            ctx.save();
            ctx.globalCompositeOperation = "lighter";
            for (let rIdx = 0; rIdx < 2; rIdx++) {
              const rp = clamp01((dtImpact - rIdx * 0.09) / 0.85);
              if (rp <= 0 || rp >= 1) continue;
              const ringR = Math.hypot(width, height) * 0.56 * easeOutCubic(rp);
              const ra = (1 - rp) * 0.85;
              ctx.strokeStyle = rIdx === 0 ? `rgba(255, 236, 168, ${ra.toFixed(3)})` : `rgba(142, 244, 255, ${(ra * 0.75).toFixed(3)})`;
              ctx.lineWidth = (1 - rp) * (rIdx === 0 ? 10 : 6);
              ctx.beginPath();
              ctx.arc(midX, midY, ringR, 0, Math.PI * 2);
              ctx.stroke();
            }
            ctx.restore();
          }

          // Update & draw 3D tumbling crystal-gold shards
          for (const sh of shatter.shards) {
            if (sh.life >= sh.maxLife) continue;
            sh.life += dt;
            const sp = sh.life / sh.maxLife;
            if (sp >= 1) continue;
            sh.x += sh.vx * dt;
            sh.y += sh.vy * dt;
            sh.vy += sh.gravity * dt;
            sh.vx *= Math.exp(-1.1 * dt);
            sh.rot += sh.vrot * dt;
            sh.tiltX += sh.vtiltX * dt;
            sh.tiltY += sh.vtiltY * dt;

            const sAlpha = Math.max(0, 1 - Math.pow(sp, 1.8));
            const sxScale = Math.max(0.18, Math.abs(Math.cos(sh.tiltX)));
            const syScale = Math.max(0.22, Math.abs(Math.cos(sh.tiltY)));
            const glint = Math.pow(Math.abs(Math.sin(sh.tiltX + sh.tiltY)), 6) * sh.specular;

            ctx.save();
            ctx.translate(sh.x, sh.y);
            ctx.rotate(sh.rot);
            ctx.scale(sxScale, syScale);
            ctx.globalAlpha = sAlpha;
            ctx.fillStyle = glint > 0.45 ? "rgba(255, 252, 236, 0.92)" : sh.tint;
            ctx.strokeStyle = sh.edgeColor;
            ctx.lineWidth = 1.4;
            ctx.beginPath();
            ctx.moveTo(sh.pts[0].x, sh.pts[0].y);
            for (let k = 1; k < sh.pts.length; k++) ctx.lineTo(sh.pts[k].x, sh.pts[k].y);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
            ctx.restore();
          }

          // Blinding heavenly flash at exact moment of cleave
          if (dtImpact < 0.42) {
            const fa = Math.pow(1 - dtImpact / 0.42, 2.2) * 0.82;
            ctx.fillStyle = `rgba(255, 250, 232, ${fa.toFixed(3)})`;
            ctx.fillRect(-30, -30, width + 60, height + 60);
          }
        }

        // 5. Continuous 3D Peach Blossom Petals & Rising Gold Stardust
        if (t > impactT + 0.15) {
          const petalAlpha = clamp01((t - (impactT + 0.15)) / 0.7);
          for (const p of petals) {
            p.y += p.vy * dt;
            p.x += (p.vx + Math.sin(t * p.swayFreq + p.swayPhase) * 28) * dt;
            p.rot += p.vrot * dt;
            p.tilt += p.vtilt * dt;
            if (p.y > height + 30) {
              p.y = -24;
              p.x = Math.random() * width;
            }
            if (p.x > width + 30) p.x = -20;

            ctx.save();
            ctx.translate(p.x, p.y);
            ctx.rotate(p.rot);
            ctx.scale(1, Math.max(0.28, Math.abs(Math.cos(p.tilt))));
            ctx.globalAlpha = 0.88 * petalAlpha;
            const g = ctx.createLinearGradient(0, -p.size, 0, p.size);
            g.addColorStop(0, p.colorA);
            g.addColorStop(1, p.colorB);
            ctx.fillStyle = g;
            ctx.beginPath();
            ctx.moveTo(0, -p.size);
            ctx.bezierCurveTo(p.size * 0.85, -p.size * 0.4, p.size * 0.65, p.size * 0.75, 0, p.size);
            ctx.bezierCurveTo(-p.size * 0.65, p.size * 0.75, -p.size * 0.85, -p.size * 0.4, 0, -p.size);
            ctx.closePath();
            ctx.fill();
            ctx.restore();
          }

          moteAccum += dt * 22;
          while (moteAccum >= 1) {
            moteAccum -= 1;
            spawnMote(
              Math.random() * width,
              height + 10,
              (Math.random() - 0.5) * 24,
              -(45 + Math.random() * 65),
              Math.random() < 0.65 ? "#ffe699" : "#a8f6ff",
              2.5 + Math.random() * 3.8,
              2.2 + Math.random() * 1.4,
              true
            );
          }
        }
      }

      // =====================================================================
      // PHASE 2B: FAIL — CRIMSON JUDGMENT SWORD IMPALES & SHATTERS SCREEN!
      // =====================================================================
      if (phase === "fail") {
        const impactT = 0.22;

        // Dark ominous blood-thunder backdrop
        const bgGrad = ctx.createRadialGradient(midX, midY, 16, midX, midY, Math.max(width, height) * 0.76);
        bgGrad.addColorStop(0, "rgba(72, 12, 16, 0.76)");
        bgGrad.addColorStop(0.5, "rgba(24, 6, 10, 0.92)");
        bgGrad.addColorStop(1, "rgba(8, 2, 4, 0.97)");
        ctx.fillStyle = bgGrad;
        ctx.fillRect(-30, -30, width + 60, height + 60);

        // 1. Permanent Full-Screen Spiderweb Glass Cracks radiating from sword impact!
        if (t >= impactT && shatter) {
          const dtImpact = t - impactT;
          const reveal = easeOutCubic(dtImpact / 0.14);

          if (!burstFired) {
            burstFired = true;
            // Massive explosion of scarlet lightning bolts + sparks at impact
            for (let b = 0; b < 5; b++) {
              const ang = (b / 5) * Math.PI * 2 + Math.random() * 0.4;
              bolts.push(
                buildLightningBolt(
                  midX,
                  midY,
                  midX + Math.cos(ang) * Math.max(width, height) * 0.55,
                  midY + Math.sin(ang) * Math.max(width, height) * 0.55,
                  "#ff3a2d",
                  3.6,
                  0.45
                )
              );
            }
            for (let k = 0; k < 56; k++) {
              const a = Math.random() * Math.PI * 2;
              const spd = 140 + Math.random() * 520;
              spawnMote(
                midX,
                midY,
                Math.cos(a) * spd,
                Math.sin(a) * spd - 60,
                k % 3 === 0 ? "#fff2e6" : k % 3 === 1 ? "#ff523d" : "#ff9b54",
                2.5 + Math.random() * 4.2,
                0.65 + Math.random() * 0.9,
                k % 3 === 0
              );
            }
          }

          // Draw spiderweb fracture veins across ENTIRE viewport (dark glass fissure + glowing crimson edge)
          ctx.save();
          ctx.lineCap = "round";
          ctx.lineJoin = "round";
          const crackPulse = 0.65 + 0.35 * Math.sin(t * 5.2);

          // Concentric glass fracture rings
          for (const ring of shatter.rings) {
            if (reveal < 0.35) continue;
            ctx.strokeStyle = `rgba(255, 118, 102, ${(0.36 * crackPulse).toFixed(3)})`;
            ctx.lineWidth = 1.25;
            ctx.beginPath();
            ctx.moveTo(ring[0].x, ring[0].y);
            for (let i = 1; i < ring.length; i++) ctx.lineTo(ring[i].x, ring[i].y);
            ctx.closePath();
            ctx.stroke();
          }

          // Radial fracture veins + side branches
          for (const vein of shatter.veins) {
            const maxPts = Math.max(2, Math.floor(vein.points.length * reveal));

            // Glowing crimson energy seeping through glass fractures
            ctx.strokeStyle = `rgba(255, 48, 36, ${(0.55 * crackPulse).toFixed(3)})`;
            ctx.lineWidth = vein.width * 2.4;
            ctx.beginPath();
            ctx.moveTo(vein.points[0].x, vein.points[0].y);
            for (let i = 1; i < maxPts; i++) ctx.lineTo(vein.points[i].x, vein.points[i].y);
            ctx.stroke();

            // Crisp razor-white glass crack specular line
            ctx.strokeStyle = "rgba(255, 224, 214, 0.85)";
            ctx.lineWidth = vein.width * 0.72;
            ctx.beginPath();
            ctx.moveTo(vein.points[0].x, vein.points[0].y);
            for (let i = 1; i < maxPts; i++) ctx.lineTo(vein.points[i].x, vein.points[i].y);
            ctx.stroke();

            // Secondary fracture branches
            if (reveal > 0.5) {
              ctx.strokeStyle = "rgba(255, 148, 130, 0.56)";
              ctx.lineWidth = 1.05;
              for (const br of vein.branches) {
                ctx.beginPath();
                ctx.moveTo(br[0].x, br[0].y);
                for (let j = 1; j < br.length; j++) ctx.lineTo(br[j].x, br[j].y);
                ctx.stroke();
              }
            }
          }
          ctx.restore();

          // Expanding crimson impact shockwaves
          if (dtImpact < 1.0) {
            ctx.save();
            ctx.globalCompositeOperation = "lighter";
            for (let rIdx = 0; rIdx < 2; rIdx++) {
              const rp = clamp01((dtImpact - rIdx * 0.08) / 0.78);
              if (rp <= 0 || rp >= 1) continue;
              const ringR = Math.hypot(width, height) * 0.6 * easeOutCubic(rp);
              const ra = (1 - rp) * 0.92;
              ctx.strokeStyle = rIdx === 0 ? `rgba(255, 72, 54, ${ra.toFixed(3)})` : `rgba(255, 220, 200, ${(ra * 0.7).toFixed(3)})`;
              ctx.lineWidth = (1 - rp) * (rIdx === 0 ? 14 : 6);
              ctx.beginPath();
              ctx.arc(midX, midY, ringR, 0, Math.PI * 2);
              ctx.stroke();
            }
            ctx.restore();
          }

          // Update & draw 58 jagged 3D tumbling shattered glass shards blasting outward!
          for (const sh of shatter.shards) {
            if (sh.life >= sh.maxLife) continue;
            sh.life += dt;
            const sp = sh.life / sh.maxLife;
            if (sp >= 1) continue;
            sh.x += sh.vx * dt;
            sh.y += sh.vy * dt;
            sh.vy += sh.gravity * dt;
            sh.vx *= Math.exp(-0.85 * dt);
            sh.rot += sh.vrot * dt;
            sh.tiltX += sh.vtiltX * dt;
            sh.tiltY += sh.vtiltY * dt;

            const sAlpha = Math.max(0, 1 - Math.pow(sp, 2.2));
            const sxScale = Math.max(0.15, Math.abs(Math.cos(sh.tiltX)));
            const syScale = Math.max(0.18, Math.abs(Math.cos(sh.tiltY)));
            const glint = Math.pow(Math.abs(Math.sin(sh.tiltX + sh.tiltY)), 5) * sh.specular;

            ctx.save();
            ctx.translate(sh.x, sh.y);
            ctx.rotate(sh.rot);
            ctx.scale(sxScale, syScale);
            ctx.globalAlpha = sAlpha;
            ctx.fillStyle = glint > 0.48 ? "rgba(255, 212, 198, 0.88)" : sh.tint;
            ctx.strokeStyle = sh.edgeColor;
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.moveTo(sh.pts[0].x, sh.pts[0].y);
            for (let k = 1; k < sh.pts.length; k++) ctx.lineTo(sh.pts[k].x, sh.pts[k].y);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
            ctx.restore();
          }
        }

        // 2. Colossal Tru Tiên Huyết Lôi Kiếm plunging straight down and impaling center!
        if (t < 2.2) {
          const plungeP = clamp01(t / impactT);
          const swordLen = Math.min(width, height) * 0.62;
          const tipY = -swordLen * 0.5 + (midY + 26 + swordLen * 0.5) * easeInExpo(plungeP);
          const swordAlpha = t < 0.9 ? 1 : 1 - clamp01((t - 0.9) / 1.25);

          // Vertical crimson descent trail beam
          if (t < 0.72) {
            const beamA = (1 - clamp01((t - 0.22) / 0.5)) * 0.78;
            ctx.save();
            ctx.globalCompositeOperation = "lighter";
            const bGrad = ctx.createLinearGradient(midX - 42, 0, midX + 42, 0);
            bGrad.addColorStop(0, "rgba(255, 42, 32, 0)");
            bGrad.addColorStop(0.5, `rgba(255, 86, 68, ${beamA.toFixed(3)})`);
            bGrad.addColorStop(1, "rgba(255, 42, 32, 0)");
            ctx.fillStyle = bGrad;
            ctx.fillRect(midX - 42, 0, 84, Math.min(height, tipY + 20));
            ctx.restore();
          }

          ctx.save();
          ctx.translate(midX, Math.min(midY + 26, tipY));
          // Slight dramatic tilt as it embeds into the shattered glass
          ctx.rotate(t >= impactT ? -0.05 : 0);
          drawImmortalSword(ctx, swordLen, "crimson", swordAlpha, t);
          ctx.restore();
        }

        // Blinding crimson-white impact flash right when blade shatters the screen
        if (t >= impactT && t < impactT + 0.36) {
          const fa = Math.pow(1 - (t - impactT) / 0.36, 2.0) * 0.88;
          ctx.fillStyle = `rgba(255, 224, 214, ${fa.toFixed(3)})`;
          ctx.fillRect(-30, -30, width + 60, height + 60);
        }

        // Ongoing scarlet lightning cracks & rising embers
        boltAccum += dt * 1.65;
        while (boltAccum >= 1) {
          boltAccum -= 1;
          const sx = Math.random() * width;
          bolts.push(
            buildLightningBolt(
              sx,
              -10,
              midX + (Math.random() - 0.5) * width * 0.45,
              midY + (Math.random() - 0.5) * height * 0.35,
              "#ff3b2e",
              2.2,
              0.3
            )
          );
        }

        moteAccum += dt * 20;
        while (moteAccum >= 1) {
          moteAccum -= 1;
          spawnMote(
            Math.random() * width,
            height + 10,
            (Math.random() - 0.5) * 32,
            -(40 + Math.random() * 75),
            Math.random() < 0.6 ? "#ff6446" : "#ffb570",
            2.0 + Math.random() * 2.8,
            1.6 + Math.random() * 1.2,
            false
          );
        }
      }

      // =====================================================================
      // SHARED: DRAW ACTIVE LIGHTNING BOLTS & SPARK MOTES
      // =====================================================================
      for (let i = bolts.length - 1; i >= 0; i--) {
        const b = bolts[i];
        b.life += dt;
        if (b.life >= b.maxLife) {
          bolts.splice(i, 1);
          continue;
        }
        drawBolt(ctx, b);
      }

      const drag = Math.exp(-1.6 * dt);
      for (let i = motes.length - 1; i >= 0; i--) {
        const m = motes[i];
        m.life += dt;
        const mp = m.life / m.maxLife;
        if (mp >= 1) {
          motes.splice(i, 1);
          continue;
        }
        m.x += m.vx * dt;
        m.y += m.vy * dt;
        m.vx *= drag;
        m.vy *= drag;
        m.rot += m.vrot * dt;

        const mAlpha = Math.sin(mp * Math.PI);
        if (m.isStar) {
          ctx.save();
          ctx.globalCompositeOperation = "lighter";
          drawFourPointStar(ctx, m.x, m.y, m.size * (0.55 + mAlpha * 0.65), m.rot, m.color, mAlpha * 0.95);
          ctx.restore();
        } else {
          ctx.save();
          ctx.globalCompositeOperation = "lighter";
          ctx.globalAlpha = mAlpha * 0.85;
          ctx.fillStyle = m.color;
          ctx.beginPath();
          ctx.arc(m.x, m.y, m.size * (0.5 + mAlpha * 0.5), 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }

      ctx.restore();
    };

    rafId = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener("resize", resize);
    };
  }, [phase, runKey]);

  if (phase === "confirm") return null;

  return (
    <canvas
      ref={canvasRef}
      className="breakthrough-vfx-canvas"
      aria-hidden="true"
    />
  );
});

"use client";

import { drawSpiritKoi } from "./spiritKoi";
import { getRealmBreakthroughTheme } from "@/lib/realmBreakthroughThemes";
import React, { useEffect, useRef } from "react";
import {
  createRealmSceneState,
  renderRealmSuccessStage,
  type RealmSceneState,
} from "./realmSuccessRenderers";

export type BreakthroughVfxPhase = "confirm" | "lightning" | "success" | "fail";

interface BreakthroughVfxCanvasProps {
  phase: BreakthroughVfxPhase;
  runKey: number;
  targetMajorIndex?: number;
  targetRealmLevel?: number;
  covered?: boolean;
}

interface Vec2 {
  x: number;
  y: number;
}

interface ActiveBolt {
  trunk: Path2D;
  forks: Path2D;
  width: number;
  length: number;
  life: number;
  maxLife: number;
  color: string;
  coreColor?: string;
  endX: number;
  endY: number;
  hasImpactFlash?: boolean;
  isMega?: boolean;
}

interface ShockwaveRing {
  x: number;
  y: number;
  maxR: number;
  life: number;
  maxLife: number;
  color: string;
  lineWidth: number;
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
  isStreak?: boolean;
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


/** Generate a high-detail fractal branched lightning bolt with secondary forks & fine plasma tendrils */
function buildLightningBolt(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  color: string,
  baseWidth = 3.6,
  branchChance = 0.42,
  options?: {
    depth?: number;
    maxLife?: number;
    hasImpactFlash?: boolean;
    isMega?: boolean;
    coreColor?: string;
    displacementScale?: number;
  }
): ActiveBolt {
  const trunk = new Path2D();
  const forks = new Path2D();
  trunk.moveTo(x1, y1);
  let length = 0;
  const depthInit = options?.depth ?? 5;
  const dispScale = options?.displacementScale ?? 0.16;

  const subdivide = (
    ax: number,
    ay: number,
    bx: number,
    by: number,
    depth: number,
    disp: number,
    isMain: boolean
  ) => {
    if (depth <= 0) {
      if (isMain) {
        trunk.lineTo(bx, by);
        length += Math.hypot(bx - ax, by - ay);
      } else {
        forks.moveTo(ax, ay);
        forks.lineTo(bx, by);
      }
      return;
    }
    const mx = (ax + bx) * 0.5;
    const my = (ay + by) * 0.5;
    const dx = bx - ax;
    const dy = by - ay;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;
    // Slight angular kink bias makes bolts look sharp & electric rather than wavy
    const offset = (Math.random() - 0.5) * 2 * disp;
    const px = mx + nx * offset;
    const py = my + ny * offset;

    subdivide(ax, ay, px, py, depth - 1, disp * 0.54, isMain);
    subdivide(px, py, bx, by, depth - 1, disp * 0.54, isMain);

    // Major secondary forks + fine tertiary tendrils
    if (depth >= 2 && Math.random() < (isMain ? branchChance : branchChance * 0.58)) {
      const side = Math.random() < 0.5 ? 1 : -1;
      const spread = isMain ? 0.3 + Math.random() * 0.62 : 0.35 + Math.random() * 0.72;
      const ang = Math.atan2(dy, dx) + side * spread;
      const bLen = len * (isMain ? 0.42 + Math.random() * 0.45 : 0.34 + Math.random() * 0.38);
      subdivide(
        px,
        py,
        px + Math.cos(ang) * bLen,
        py + Math.sin(ang) * bLen,
        Math.max(1, depth - 2),
        disp * 0.46,
        false
      );
    }
  };

  const dist = Math.hypot(x2 - x1, y2 - y1);
  subdivide(x1, y1, x2, y2, depthInit, dist * dispScale, true);

  return {
    trunk, forks, length, width: baseWidth,
    life: 0,
    maxLife: options?.maxLife ?? (0.28 + Math.random() * 0.24),
    color,
    coreColor: options?.coreColor ?? "#ffffff",
    endX: x2,
    endY: y2,
    hasImpactFlash: options?.hasImpactFlash ?? true,
    isMega: options?.isMega ?? false,
  };
}

/** 4-pass additive plasma lightning renderer with realistic multi-pulse return-stroke re-strike */
function drawBolt(ctx: CanvasRenderingContext2D, bolt: ActiveBolt) {
  const p = bolt.life / bolt.maxLife;
  if (p >= 1) return;

  // Physics-inspired return-stroke envelope: blinding initial flash -> brief dip -> sharp 2nd re-strike -> ionized fade
  let intensity = 1;
  if (p < 0.14) {
    intensity = 1.0;
  } else if (p < 0.25) {
    intensity = 0.52;
  } else if (p < 0.37) {
    intensity = bolt.isMega ? 1.08 : 0.92;
  } else {
    const tail = (p - 0.37) / 0.63;
    intensity = Math.pow(1 - tail, 1.55) * (0.72 + 0.28 * Math.sin(p * 62));
  }
  intensity = Math.max(0, Math.min(1.15, intensity));

  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  // Grow a leader down the cached channel, then light its branches on contact.
  const reveal = clamp01(p / 0.115);
  const w = bolt.width;
  const stroke = (path: Path2D, width: number, opacity: number) => {
    ctx.lineWidth = width;
    ctx.globalAlpha = clamp01(intensity * opacity);
    ctx.stroke(path);
  };
  ctx.strokeStyle = bolt.color;
  if (reveal < 1) ctx.setLineDash([bolt.length * reveal, bolt.length + 1]);
  stroke(bolt.trunk, w * 8, 0.08);
  stroke(bolt.trunk, w * 3.4, 0.24);
  stroke(bolt.trunk, w * 1.45, 0.7);
  ctx.strokeStyle = bolt.coreColor || "#fff";
  stroke(bolt.trunk, Math.max(0.8, w * 0.56), 0.98);
  if (reveal === 1) {
    ctx.strokeStyle = bolt.color;
    stroke(bolt.forks, w * 0.94, 0.33);
    ctx.strokeStyle = "#eefaff";
    stroke(bolt.forks, Math.max(0.65, w * 0.19), 0.76);
  }

  // Impact contact plasma flare right where the lightning strikes
  if (bolt.hasImpactFlash && reveal === 1 && p < 0.42) {
    const flareP = (0.42 - p) / 0.305;
    const flareR = (bolt.isMega ? 150 : 54) * (0.45 + 0.65 * flareP);
    const fGrad = ctx.createRadialGradient(
      bolt.endX,
      bolt.endY,
      2,
      bolt.endX,
      bolt.endY,
      flareR
    );
    fGrad.addColorStop(0, `rgba(255, 255, 255, ${(0.95 * flareP).toFixed(3)})`);
    fGrad.addColorStop(0.28, bolt.color);
    fGrad.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.globalAlpha = flareP * 0.85;
    ctx.fillStyle = fGrad;
    ctx.beginPath();
    ctx.arc(bolt.endX, bolt.endY, flareR, 0, Math.PI * 2);
    ctx.fill();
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

const BAGUA_TRIGRAMS = ["☰", "☱", "☲", "☳", "☴", "☵", "☶", "☷"];

/** Render ominous rolling Nine-Heavens Thunderclouds (Kiếp Vân) & overhead swirling Tribulation Sky Eye (Lôi Nhãn) */
function drawTribulationSkyVortex(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  midX: number,
  eyeY: number,
  t: number,
  flashBoost: number
) {
  ctx.save();

  // 1. Abyssal storm sky backdrop that reacts dynamically to internal sheet-lightning flashes
  const skyGrad = ctx.createRadialGradient(
    midX,
    eyeY,
    18,
    midX,
    height * 0.48,
    Math.max(width, height) * 0.85
  );
  const f = clamp01(flashBoost);
  skyGrad.addColorStop(
    0,
    `rgba(${Math.round(92 + f * 125)}, ${Math.round(52 + f * 120)}, ${Math.round(168 + f * 82)}, ${(0.62 + f * 0.3).toFixed(3)})`
  );
  skyGrad.addColorStop(
    0.34,
    `rgba(${Math.round(28 + f * 58)}, ${Math.round(20 + f * 54)}, ${Math.round(62 + f * 84)}, 0.88)`
  );
  skyGrad.addColorStop(0.7, "rgba(8, 10, 22, 0.94)");
  skyGrad.addColorStop(1, "rgba(3, 4, 10, 0.98)");
  ctx.fillStyle = skyGrad;
  ctx.fillRect(-35, -35, width + 70, height + 70);

  // 2. Layered tempest cloud banks rolling across upper heavens (lit from underneath by lightning!)
  const cloudCount = 9;
  for (let i = 0; i < cloudCount; i++) {
    const frac = i / (cloudCount - 1);
    const drift = Math.sin(t * (0.45 + (i % 3) * 0.16) + i * 1.9) * 34;
    const cx = width * (frac * 1.16 - 0.08) + drift;
    const cy = height * (0.04 + (i % 3) * 0.065);
    const rx = width * (0.16 + (i % 4) * 0.045);
    const ry = height * (0.085 + (i % 3) * 0.032);
    const cGrad = ctx.createRadialGradient(cx, cy + ry * 0.25, rx * 0.08, cx, cy, rx);
    const rimAlpha = (0.16 + f * 0.38).toFixed(3);
    cGrad.addColorStop(0, `rgba(18, 14, 34, 0.92)`);
    cGrad.addColorStop(0.62, `rgba(${Math.round(46 + f * 110)}, ${Math.round(32 + f * 96)}, ${Math.round(96 + f * 120)}, ${rimAlpha})`);
    cGrad.addColorStop(1, "rgba(8, 10, 22, 0)");
    ctx.fillStyle = cGrad;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // 3. Swirling Celestial Tribulation Eye (Thiên Kiếp Lôi Nhãn) opening overhead
  const vortexOpen = easeOutCubic(clamp01(t / 0.55));
  const vortexR = Math.min(width, height) * 0.23 * vortexOpen;
  if (vortexR > 6) {
    ctx.save();
    ctx.translate(midX, eyeY);
    ctx.scale(1.65, 0.54); // Perspective foreshortening looking up into the sky rift!
    ctx.globalCompositeOperation = "lighter";

    // Luminous violet-gold storm funnel aura
    const eyeGlow = ctx.createRadialGradient(0, 0, vortexR * 0.08, 0, 0, vortexR * 1.65);
    eyeGlow.addColorStop(0, `rgba(255, 252, 232, ${(0.82 + f * 0.18).toFixed(3)})`);
    eyeGlow.addColorStop(0.24, `rgba(196, 138, 255, ${(0.56 + f * 0.34).toFixed(3)})`);
    eyeGlow.addColorStop(0.55, `rgba(74, 184, 255, ${(0.28 + f * 0.24).toFixed(3)})`);
    eyeGlow.addColorStop(1, "rgba(40, 20, 90, 0)");
    ctx.fillStyle = eyeGlow;
    ctx.beginPath();
    ctx.arc(0, 0, vortexR * 1.65, 0, Math.PI * 2);
    ctx.fill();

    // Counter-rotating swirling spiral vortex arms inside the rift
    for (let arm = 0; arm < 5; arm++) {
      const baseA = (arm / 5) * Math.PI * 2 + t * 2.4;
      ctx.strokeStyle = arm % 2 === 0 ? "rgba(216, 174, 255, 0.55)" : "rgba(253, 224, 118, 0.5)";
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      for (let step = 0; step <= 18; step++) {
        const u = step / 18;
        const r = vortexR * (0.16 + u * 1.15);
        const a = baseA + u * 2.55;
        const px = Math.cos(a) * r;
        const py = Math.sin(a) * r;
        if (step === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }

    // Concentric crackling rift halo rings
    ctx.save();
    ctx.rotate(-t * 1.4);
    ctx.strokeStyle = `rgba(255, 234, 156, ${(0.62 + f * 0.35).toFixed(3)})`;
    ctx.lineWidth = 2;
    ctx.setLineDash([10, 8]);
    ctx.beginPath();
    ctx.arc(0, 0, vortexR * 0.92, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    ctx.restore();
  }

  ctx.restore();
}

/** Draw rotating 3-Tier Nine-Heavens Bagua Thunder Dao Array with live crawling plasma arcs */
function drawTribulationArray(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  t: number,
  chargeRatio: number,
  flashBoost: number
) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.globalCompositeOperation = "lighter";

  const charge = clamp01(chargeRatio);
  const pulse = 0.78 + 0.22 * Math.sin(t * (10 + charge * 8)) + flashBoost * 0.38;

  // 1. Charged central plasma core
  const grad = ctx.createRadialGradient(0, 0, 4, 0, 0, radius * 1.25);
  grad.addColorStop(0, `rgba(255, 252, 235, ${Math.min(0.95, 0.36 * pulse + charge * 0.32).toFixed(3)})`);
  grad.addColorStop(0.32, `rgba(182, 128, 255, ${Math.min(0.75, 0.24 * pulse + charge * 0.22).toFixed(3)})`);
  grad.addColorStop(0.65, `rgba(82, 198, 255, ${(0.16 * pulse).toFixed(3)})`);
  grad.addColorStop(1, "rgba(82, 198, 255, 0)");
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(0, 0, radius * 1.25, 0, Math.PI * 2);
  ctx.fill();

  // 2. Outer Bagua Rune Ring + 8 Trigrams rotating majestically
  ctx.save();
  ctx.rotate(t * (0.55 + charge * 0.55));
  ctx.strokeStyle = `rgba(250, 214, 118, ${Math.min(1, 0.62 + flashBoost * 0.35).toFixed(3)})`;
  ctx.lineWidth = 2.0;
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = "rgba(196, 146, 255, 0.56)";
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.arc(0, 0, radius * 1.1, 0, Math.PI * 2);
  ctx.stroke();

  ctx.setLineDash([7, 9]);
  ctx.strokeStyle = "rgba(125, 224, 255, 0.58)";
  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.84, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  // Render glowing 8 Bagua Trigram glyphs between outer rings
  const glyphSize = Math.max(13, Math.round(radius * 0.12));
  ctx.font = `700 ${glyphSize}px serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = `rgba(255, 236, 168, ${Math.min(1, 0.72 + flashBoost * 0.28).toFixed(3)})`;
  for (let i = 0; i < 8; i++) {
    ctx.save();
    ctx.rotate((i / 8) * Math.PI * 2);
    ctx.fillText(BAGUA_TRIGRAMS[i], 0, -radius * 0.92);
    ctx.strokeStyle = "rgba(255, 226, 138, 0.65)";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(0, -radius * 1.0);
    ctx.lineTo(0, -radius * 1.12);
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();

  // 3. Inner counter-rotating Twin Sacred Octagram Star
  ctx.save();
  ctx.rotate(-t * (0.95 + charge * 0.85));
  for (let s = 0; s < 2; s++) {
    ctx.save();
    ctx.rotate((s * Math.PI) / 4);
    ctx.strokeStyle = s === 0 ? "rgba(156, 232, 255, 0.56)" : "rgba(216, 162, 255, 0.52)";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      const x = Math.cos(a) * radius * 0.74;
      const y = Math.sin(a) * radius * 0.74;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();

  // 4. Live high-voltage plasma arcs crawling dynamically around the Bagua circumference
  const arcCount = 3 + Math.floor(charge * 3);
  for (let aIdx = 0; aIdx < arcCount; aIdx++) {
    const startA = t * (2.6 + aIdx * 0.7) + aIdx * 2.1;
    const spanA = 0.55 + 0.35 * Math.sin(t * 7 + aIdx);
    const steps = 8;
    ctx.strokeStyle = aIdx % 2 === 0 ? "rgba(186, 238, 255, 0.86)" : "rgba(232, 184, 255, 0.86)";
    ctx.lineWidth = 1.8 + charge * 1.1;
    ctx.beginPath();
    for (let s = 0; s <= steps; s++) {
      const ang = startA + (s / steps) * spanA;
      const jitterR = radius * (0.98 + (Math.random() - 0.5) * 0.14);
      const px = Math.cos(ang) * jitterR;
      const py = Math.sin(ang) * jitterR;
      if (s === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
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

export const BreakthroughVfxCanvas = React.memo(function BreakthroughVfxCanvas({
  phase,
  runKey,
  targetMajorIndex = 10,
  targetRealmLevel = 46,
  covered = false,
}: BreakthroughVfxCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const coveredRef = useRef(false);
  useEffect(() => {
    coveredRef.current = covered && phase === "success";
  }, [covered, phase]);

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
    let realmScene: RealmSceneState | null = null;
    const bolts: ActiveBolt[] = [];
    const motes: SparkMote[] = [];
    const shockwaves: ShockwaveRing[] = [];

    const lite = document.documentElement.classList.contains("perf-lite") || ["low","medium"].includes(document.documentElement.dataset.v15Quality || "");
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const tier = Math.max(1,Math.min(10,targetMajorIndex));
    const power = .48 + tier * .052;
    const realmColor = getRealmBreakthroughTheme(tier).accentHex;
    let budget = ({low:480000,medium:920000,high:1500000,ultra:2200000} as Record<string,number>)[document.documentElement.dataset.v15Quality||"high"]||1500000;
    let slowFrames = 0;
    const resize = () => {
      width = window.innerWidth || canvas.clientWidth || 1024;
      height = window.innerHeight || canvas.clientHeight || 768;
      dpr = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(budget / (width * height)));
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    window.addEventListener("resize", resize);

    const cx = () => width * 0.5;
    const cy = () => height * 0.5;

    // Pre-seed shatter geometry and per-realm scene state
    if (phase === "fail") {
      shatter = buildShatterSystem(width, height, cx(), cy(), "crimson");
    } else if (phase === "success") {
      if ([4, 6, 9].includes(targetMajorIndex)) {
        shatter = buildShatterSystem(width, height, cx(), cy(), "celestial");
      }
      realmScene = createRealmSceneState(targetMajorIndex, targetRealmLevel, width, height);
    }

    const spawnMote = (
      x: number,
      y: number,
      vx: number,
      vy: number,
      color: string,
      size: number,
      maxLife: number,
      isStar: boolean,
      isStreak = false
    ) => {
      if (calm) return;
      if (motes.length >= (lite ? 64 : 140)) motes.shift();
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
        isStreak,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 3.2,
      });
    };

    const spawnShockwave = (
      x: number,
      y: number,
      maxR: number,
      color: string,
      maxLife = 0.55,
      lineWidth = 6
    ) => {
      if (shockwaves.length > 18) shockwaves.shift();
      shockwaves.push({ x, y, maxR, life: 0, maxLife, color, lineWidth });
    };

    let burstFired = false;
    let megaStrikeFired = false;
    let volley = 0;
    // Bake a softly lit cloud bank once, then drift it across both lower flanks.
    const mist = document.createElement("canvas");
    if (phase === "lightning") {
      mist.width=512; mist.height=192;
      const m=mist.getContext("2d");
      if (m) for(let i=0;i<56;i++){
        const x=60+Math.random()*392, y=74+Math.random()*57;
        const r=26+Math.random()*43;
        const g=m.createRadialGradient(x,y,0,x,y,r);
        g.addColorStop(0,"rgba(18,24,53,.62)");
        g.addColorStop(.65,"rgba(79,91,145,.21)");
        g.addColorStop(1,"rgba(114,133,184,0)");
        m.fillStyle=g; m.fillRect(x-r,y-r,2*r,2*r);
      }
    }
    let boltAccum = 0;
    let sheetAccum = 0;
    let moteAccum = 0;
    let skyFlash = 0;
    let impactShake = 0;
    const startMs = performance.now();
    let prevMs = startMs;

    const frame = (now: number) => {
      rafId = requestAnimationFrame(frame);
      if (document.hidden || width < 10 || height < 10) {
        prevMs = now;
        return;
      }

      const elapsed = now - prevMs;
      const behindCard = coveredRef.current;
      if (elapsed < (behindCard ? 40 : lite || calm ? 31 : 15)) return;
      if (elapsed > 26 && !lite && !calm && !behindCard) slowFrames++;
      else slowFrames = Math.max(0, slowFrames - 1);
      if (slowFrames >= 10 && width * height * dpr * dpr > 1100000) {
        budget = 1050000;
        resize();
        slowFrames = 0;
      }
      const dt = Math.min(0.05, Math.max(0.001, (now - prevMs) / 1000));
      prevMs = now;
      const t = calm && phase === "success" ? 2.85 : (now - startMs) / 1000;
      const midX = cx();
      const midY = cy();

      skyFlash *= Math.exp(-6.2 * dt);
      impactShake *= Math.exp(-5.4 * dt);

      // Physical screen-shake offset on lightning strikes & sword impacts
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
        const baseAmp = 2.4 * Math.min(1, t / 1.1) + impactShake;
        shakeX = Math.sin(t * 92) * baseAmp * 0.6 + (Math.random() - 0.5) * baseAmp * 1.1;
        shakeY = Math.cos(t * 84) * baseAmp * 0.6 + (Math.random() - 0.5) * baseAmp * 1.1;
      }

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);
      ctx.save();
      const cameraEnabled =
        !calm &&
        document.documentElement.dataset.motion !== "off" &&
        document.documentElement.dataset.camera !== "off";
      if (cameraEnabled) {
        const camZoom =
          phase === "lightning"
            ? 1 + 0.045 * Math.min(1, t / 4.8)
            : phase === "success"
              ? 1 + 0.035 * Math.sin(Math.min(1, t / 3.2) * Math.PI * 0.5)
              : 1;
        const camDriftX =
          phase === "success" ? Math.sin(t * 0.65) * 8 : Math.sin(t * 1.1) * 4;
        const camDriftY =
          phase === "success" ? Math.cos(t * 0.55) * 5 : Math.cos(t * 0.9) * 3;
        ctx.translate(midX + shakeX * 0.48 + camDriftX, midY + shakeY * 0.48 + camDriftY);
        ctx.scale(camZoom, camZoom);
        ctx.translate(-midX, -midY);
      } else if (!calm) {
        ctx.translate(shakeX * 0.45, shakeY * 0.45);
      }

      // =====================================================================
      // PHASE 1: CỬU THIÊN LÔI KIẾP — 3-ACT HEAVENLY LIGHTNING TRIBULATION!
      // =====================================================================
      if (phase === "lightning") {
        const eyeY = height * 0.14;
        const arrayY = height * 0.53;
        const arrayR = Math.min(width, height) * (0.21 + tier * .005);
        const chargeRatio = clamp01(t / 4.75);

        // 1. Storm clouds & swirling Celestial Tribulation Eye reacting dynamically to every flash
        drawTribulationSkyVortex(ctx, width, height, midX, eyeY, calm ? 0 : t, calm ? 0 : skyFlash);

        ctx.save();
        ctx.globalAlpha = calm ? .45 : .52 + skyFlash*.22;
        for (const side of [-1,1]) {
          const drift=calm ? 0 : .072*Math.sin(t*.85+side);
          ctx.drawImage(mist,width*(.12+side*(.42-drift)),height*(.43+side*.1),width*.76,height*.47);
        }
        ctx.globalAlpha=1;
        ctx.fillStyle="rgba(1,3,14,"+(calm ? .24:.72*(1-clamp01(t/.95))+.39*clamp01((t-4.15)/.53)*(1-clamp01((t-4.76)/.12)))+")";
        ctx.fillRect(-30,-30,width+60,height+60);
        ctx.restore();

        // 2. Rotating 3-Tier Bagua Thunder Dao Array with live perimeter plasma arcs
        drawTribulationArray(ctx, midX, arrayY, arrayR, calm ? 0 : t, chargeRatio, calm ? 0 : skyFlash);
        // Realm-specific outer seal and gathering qi; no added full-screen flashing.
        ctx.save();ctx.translate(midX,arrayY);ctx.strokeStyle=realmColor;ctx.globalAlpha=.28+chargeRatio*.32;
        ctx.lineWidth=1.5;ctx.rotate(calm?0:t*.13);ctx.setLineDash([8,12]);ctx.beginPath();ctx.arc(0,0,arrayR*1.22,0,Math.PI*2);ctx.stroke();ctx.setLineDash([]);
        for(let i=0;i<8+tier;i++){const a=i*Math.PI*2/(8+tier);ctx.save();ctx.rotate(a);ctx.strokeRect(arrayR*1.17,-3,6,6);ctx.restore()}
        // Residual ionized electric arcs (điện dư) crackling between Dao array nodes after volleys
        if (!calm && (skyFlash > 0.14 || t > 1.2) && Math.random() < 0.42 + chargeRatio * 0.35) {
          ctx.globalCompositeOperation = "lighter";
          const a1 = Math.random() * Math.PI * 2;
          const a2 = a1 + 0.45 + Math.random() * 0.7;
          ctx.strokeStyle = Math.random() < 0.5 ? realmColor : "#e9d5ff";
          ctx.globalAlpha = 0.45 + skyFlash * 0.45;
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          const steps = 6;
          for (let s = 0; s <= steps; s++) {
            const ang = a1 + ((a2 - a1) * s) / steps;
            const rr = arrayR * (1.16 + (Math.random() - 0.5) * 0.16);
            const px = Math.cos(ang) * rr;
            const py = Math.sin(ang) * rr;
            if (s === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.stroke();
        }
        ctx.restore();

        // Horizontal cloud-to-cloud sheet lightning tearing across the upper storm sky
        sheetAccum += calm ? 0 : dt * power * (lite ? 1.2 : 1.5 + chargeRatio * 2.5);
        while (sheetAccum >= 1) {
          sheetAccum -= 1;
          const sx1 = width * (0.06 + Math.random() * 0.38);
          const sx2 = sx1 + width * (0.22 + Math.random() * 0.36);
          const sy1 = height * (0.04 + Math.random() * 0.14);
          const sy2 = height * (0.04 + Math.random() * 0.16);
          const col = Math.random() < 0.7 ? realmColor : "#7dd3fc";
          if (bolts.length > 26) bolts.shift();
          bolts.push(
            buildLightningBolt(sx1, sy1, sx2, sy2, col, 2.2 + Math.random() * 1.4, 0.45, {
              depth: 4,
              maxLife: 0.22 + Math.random() * 0.16,
              hasImpactFlash: false,
            })
          );
          skyFlash = Math.max(skyFlash, 0.34);
        }

        // Act II Escalation Volley at t = 0.72s: Twin Violet-Gold Tribulation Bolts flank the Dao Array
        if (!calm && volley < (tier < 4 ? 2 : tier < 8 ? 3 : 4) && t >= [1.15,2.15,3.15,3.96][volley]) {
          volley++;
          skyFlash = .32 * power;
          impactShake = Math.max(impactShake, 7 * power);
          const flanks = [-1, 1];
          for (const dir of flanks) {
            const tx = midX + dir * arrayR * 0.62;
            const ty = arrayY + (Math.random() - 0.5) * 32;
            bolts.push(
              buildLightningBolt(
                midX + dir * width * 0.22,
                eyeY * 0.4,
                tx,
                ty,
                dir < 0 ? realmColor : "#fde047",
                5.4,
                0.52,
                { depth: 5, maxLife: 0.46, hasImpactFlash: true }
              )
            );
            spawnShockwave(tx, ty, arrayR * 1.15, dir < 0 ? realmColor : "#fde047", 0.5, 5.5);
            for (let k = 0; k < 18; k++) {
              const ang = Math.random() * Math.PI * 2;
              const spd = 160 + Math.random() * 340;
              spawnMote(
                tx,
                ty,
                Math.cos(ang) * spd,
                Math.sin(ang) * spd - 40,
                k % 2 === 0 ? "#f5d0fe" : "#fef08a",
                2.2 + Math.random() * 2.4,
                0.42 + Math.random() * 0.36,
                false,
                true
              );
            }
          }
        }

        // Act III CLIMAX at t = 4.76s: COLOSSAL SKY-SPLITTING TRIPLE-BRAIDED JUDGMENT PILLAR!
        if (!calm && !megaStrikeFired && t >= 4.76) {
          megaStrikeFired = true;
          skyFlash = .48 * power;
          impactShake = 14 * power;

          // Primary blinding Judgment Pillar dead-center from Tribulation Eye -> Dao Array Core
          bolts.push(
            buildLightningBolt(midX, eyeY, midX, arrayY, realmColor, 5.2 + 4 * power, 0.58, {
              depth: 5,
              maxLife: 0.72,
              hasImpactFlash: true,
              isMega: true,
              displacementScale: 0.085,
            })
          );
          // Braided Twin Violet-Cyan Helical Pillars wrapping around the main Judgment Bolt
          bolts.push(
            buildLightningBolt(midX - 46, eyeY - 10, midX + 12, arrayY, "#c084fc", 6.0, 0.55, {
              depth: 5,
              maxLife: 0.68,
              hasImpactFlash: true,
              isMega: true,
              displacementScale: 0.14,
            })
          );
          bolts.push(
            buildLightningBolt(midX + 46, eyeY - 10, midX - 12, arrayY, "#38bdf8", 5.2, 0.52, {
              depth: 5,
              maxLife: 0.64,
              hasImpactFlash: false,
              isMega: true,
              displacementScale: 0.15,
            })
          );

          // 6 Ground-Crawling Radial Electric Shock-Veins exploding outward from impact to viewport edges!
          for (let r = 0; r < (tier >= 8 ? 6 : 3); r++) {
            const ang = (r / (tier >= 8 ? 6 : 3)) * Math.PI * 2 + (Math.random() - 0.5) * 0.32;
            const reach = Math.hypot(width, height) * (0.34 + Math.random() * 0.16);
            bolts.push(
              buildLightningBolt(
                midX,
                arrayY,
                midX + Math.cos(ang) * reach,
                arrayY + Math.sin(ang) * reach,
                r % 3 === 0 ? "#fde047" : r % 3 === 1 ? "#c084fc" : "#38bdf8",
                3.4,
                0.48,
                { depth: 4, maxLife: 0.56, hasImpactFlash: false }
              )
            );
          }

          // Triple expanding electric shockwave rings
          spawnShockwave(midX, arrayY, Math.hypot(width, height) * 0.56, "#ffffff", 0.62, 10);
          spawnShockwave(midX, arrayY, Math.hypot(width, height) * 0.48, "#c084fc", 0.72, 7);
          spawnShockwave(midX, arrayY, Math.hypot(width, height) * 0.36, "#fde047", 0.54, 5.5);

          // Massive shower of high-speed molten plasma spark streaks
          for (let k = 0; k < Math.round(64 * power); k++) {
            const ang = Math.random() * Math.PI * 2;
            const spd = 220 + Math.random() * 620;
            spawnMote(
              midX,
              arrayY,
              Math.cos(ang) * spd,
              Math.sin(ang) * spd - 60,
              k % 3 === 0 ? "#ffffff" : k % 3 === 1 ? "#e9d5ff" : "#fde047",
              2.2 + Math.random() * 3.0,
              0.48 + Math.random() * 0.45,
              k % 5 === 0,
              k % 5 !== 0
            );
          }
        }

        // Ongoing escalating multi-forked Heavenly Lightning Barrage from Sky Vortex -> Bagua Array
        const boltRate = calm || t < 1.1 || t > 5.15 ? 0 : power * (lite ? 3 : t < 4.42 ? 3 + chargeRatio*5 : t < 4.76 ? 0 : 5);
        boltAccum += dt * boltRate;
        while (boltAccum >= 1) {
          boltAccum -= 1;
          const fromVortex = Math.random() < 0.72;
          const startX = fromVortex
            ? midX + (Math.random() - 0.5) * Math.min(width * 0.42, 320)
            : midX + (Math.random() - 0.5) * width * 0.92;
          const startY = fromVortex ? eyeY + (Math.random() - 0.5) * 24 : -12;
          const hitRim = Math.random() < 0.55;
          const hitAng = Math.random() * Math.PI * 2;
          const targetX = hitRim
            ? midX + Math.cos(hitAng) * arrayR * (0.72 + Math.random() * 0.32)
            : midX + (Math.random() - 0.5) * arrayR * 0.85;
          const targetY = hitRim
            ? arrayY + Math.sin(hitAng) * arrayR * (0.72 + Math.random() * 0.32)
            : arrayY + (Math.random() - 0.5) * arrayR * 0.72;

          const paletteRoll = Math.random();
          const boltCol =
            paletteRoll < 0.55 ? realmColor : paletteRoll < 0.76 ? "#fde047" : "#38bdf8";
          const bw = 3.0 + chargeRatio * 2.2 + Math.random() * 1.4;

          if (bolts.length > 28) bolts.shift();
          bolts.push(
            buildLightningBolt(startX, startY, targetX, targetY, boltCol, bw, 0.46, {
              depth: 5,
              maxLife: 0.28 + Math.random() * 0.22,
              hasImpactFlash: true,
            })
          );

          skyFlash = Math.max(skyFlash, 0.18 + chargeRatio * 0.14);
          impactShake = Math.max(impactShake, 1.5 + chargeRatio * 2.5);

          if (Math.random() < 0.62) {
            spawnShockwave(targetX, targetY, arrayR * (0.42 + Math.random() * 0.35), boltCol, 0.36, 3.6);
          }

          for (let k = 0; k < 8; k++) {
            const ang = Math.random() * Math.PI * 2;
            const spd = 110 + Math.random() * 280;
            spawnMote(
              targetX,
              targetY,
              Math.cos(ang) * spd,
              Math.sin(ang) * spd - 30,
              boltCol,
              2.0 + Math.random() * 2.6,
              0.35 + Math.random() * 0.32,
              k % 4 === 0,
              k % 4 !== 0
            );
          }
        }

        // Converging high-voltage spirit sparks pulled inward toward the Dao Array core
        moteAccum += calm ? 0 : dt * power * (lite ? 20 : 36 + chargeRatio * 24);
        while (moteAccum >= 1) {
          moteAccum -= 1;
          const a = Math.random() * Math.PI * 2;
          const r = Math.min(width, height) * (0.32 + Math.random() * 0.24);
          const sx = midX + Math.cos(a) * r;
          const sy = arrayY + Math.sin(a) * r;
          spawnMote(
            sx,
            sy,
            -Math.cos(a) * (210 + chargeRatio * 140),
            -Math.sin(a) * (210 + chargeRatio * 140),
            Math.random() < 0.38 ? "#fde047" : Math.random() < 0.72 ? "#d8b4fe" : "#7dd3fc",
            2.1 + Math.random() * 2.4,
            0.48 + Math.random() * 0.32,
            true,
            false
          );
        }

        // Blinding chromatic lightning impact flash at Act III Mega-Strike (t = 4.76s)
        if (!calm && t >= 4.76 && t < 5.20) {
          const fp = (t - 4.76) / 0.44;
          const fa = Math.pow(1 - fp, 2.2) * 0.18 * power;
          const flashGrad = ctx.createRadialGradient(
            midX,
            arrayY,
            20,
            midX,
            arrayY,
            Math.hypot(width, height) * 0.72
          );
          flashGrad.addColorStop(0, `rgba(255, 255, 255, ${fa.toFixed(3)})`);
          flashGrad.addColorStop(0.45, `rgba(220, 180, 255, ${(fa * 0.72).toFixed(3)})`);
          flashGrad.addColorStop(1, `rgba(253, 224, 71, ${(fa * 0.28).toFixed(3)})`);
          ctx.save();
          ctx.globalCompositeOperation = "lighter";
          ctx.fillStyle = flashGrad;
          ctx.fillRect(-35, -35, width + 70, height + 70);
          ctx.restore();
        }
      }

      // =====================================================================
      // PHASE 2A: SUCCESS — 10-REALM UNIQUE XIANXIA ASCENSION STAGE!
      // =====================================================================
      if (phase === "success" && realmScene) {
        renderRealmSuccessStage(ctx, width, height, dpr, midX, midY, t, dt, realmScene, shatter, {
          drawFourPointStar,
          spawnMote,
          spawnBolt: (x1, y1, x2, y2, color, boltW) => {
            if (calm) return;
            if (bolts.length > 24) bolts.shift();
            bolts.push(
              buildLightningBolt(x1, y1, x2, y2, color, boltW, 0.44, {
                depth: 5,
                hasImpactFlash: true,
              })
            );
          },
        });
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
      // SHARED: DRAW ELECTRIC SHOCKWAVES, LIGHTNING BOLTS & SPARK STREAKS
      // =====================================================================
      if (shockwaves.length > 0) {
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        for (let i = shockwaves.length - 1; i >= 0; i--) {
          const sw = shockwaves[i];
          sw.life += dt;
          const sp = sw.life / sw.maxLife;
          if (sp >= 1) {
            shockwaves.splice(i, 1);
            continue;
          }
          const curR = sw.maxR * easeOutCubic(sp);
          const alpha = Math.pow(1 - sp, 1.45);
          // Outer colored plasma ring
          ctx.globalAlpha = alpha * 0.72;
          ctx.strokeStyle = sw.color;
          ctx.lineWidth = Math.max(1.2, sw.lineWidth * (1 - sp * 0.72));
          ctx.beginPath();
          ctx.arc(sw.x, sw.y, curR, 0, Math.PI * 2);
          ctx.stroke();

          // Inner white crisp electric edge
          ctx.globalAlpha = alpha * 0.88;
          ctx.strokeStyle = "#ffffff";
          ctx.lineWidth = Math.max(0.7, sw.lineWidth * 0.34 * (1 - sp * 0.7));
          ctx.beginPath();
          ctx.arc(sw.x, sw.y, curR, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.restore();
      }

      for (let i = bolts.length - 1; i >= 0; i--) {
        const b = bolts[i];
        b.life += dt;
        if (b.life >= b.maxLife) {
          bolts.splice(i, 1);
          continue;
        }
        if (!calm || b.isMega) drawBolt(ctx, b);
      }

      if (phase === "success" && targetMajorIndex === 2) drawSpiritKoi(ctx, width, height, t, calm);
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
        if (m.isStreak) {
          const tailScale = 0.042;
          const tx = m.x - m.vx * tailScale;
          const ty = m.y - m.vy * tailScale;
          ctx.save();
          ctx.globalCompositeOperation = "lighter";
          ctx.lineCap = "round";
          ctx.strokeStyle = m.color;
          ctx.globalAlpha = mAlpha * 0.9;
          ctx.lineWidth = Math.max(1.2, m.size * 0.85);
          ctx.beginPath();
          ctx.moveTo(tx, ty);
          ctx.lineTo(m.x, m.y);
          ctx.stroke();
          ctx.strokeStyle = "#ffffff";
          ctx.globalAlpha = mAlpha * 0.95;
          ctx.lineWidth = Math.max(0.7, m.size * 0.36);
          ctx.beginPath();
          ctx.moveTo((tx + m.x) * 0.5, (ty + m.y) * 0.5);
          ctx.lineTo(m.x, m.y);
          ctx.stroke();
          ctx.restore();
        } else if (m.isStar) {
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
  }, [phase, runKey, targetMajorIndex, targetRealmLevel]);

  if (phase === "confirm") return null;

  return (
    <canvas
      ref={canvasRef}
      className="breakthrough-vfx-canvas"
      aria-hidden="true"
    />
  );
});

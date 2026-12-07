"use client";

import React, { useEffect, useRef } from "react";

interface ThienDaoAuraCanvasProps {
  mode: "title" | "popup";
  className?: string;
}

interface SparkParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  life: number;
  maxLife: number;
  hue: "gold" | "ivory" | "jade";
}

interface SpineNode {
  x: number;
  y: number;
  ang: number;
}

interface DragonPalette {
  aura: string;
  belly: string;
  underside: string;
  mid: string;
  bright: string;
  specular: string;
  finDark: string;
  finMid: string;
  finTip: string;
  outline: string;
  eyeCore: string;
  pearlInner: string;
  pearlOuter: string;
  sparkHue: "gold" | "jade";
}

const GOLD_PALETTE_DARK: DragonPalette = {
  aura: "rgba(235, 186, 78, 0.34)",
  belly: "#fff3c8",
  underside: "#4d2f09",
  mid: "#c9922b",
  bright: "#f7d97e",
  specular: "#fffbe6",
  finDark: "#8f4d0e",
  finMid: "#e3a83c",
  finTip: "#fff5cc",
  outline: "rgba(56, 32, 6, 0.72)",
  eyeCore: "#fffef5",
  pearlInner: "#ffffff",
  pearlOuter: "rgba(246, 198, 84, 0)",
  sparkHue: "gold",
};

const GOLD_PALETTE_LIGHT: DragonPalette = {
  aura: "rgba(212, 158, 46, 0.24)",
  belly: "#fbe7b0",
  underside: "#3b2205",
  mid: "#a87216",
  bright: "#e3b34b",
  specular: "#fff5d2",
  finDark: "#703907",
  finMid: "#c98b24",
  finTip: "#ffebb0",
  outline: "rgba(44, 24, 4, 0.8)",
  eyeCore: "#fffef2",
  pearlInner: "#fffef4",
  pearlOuter: "rgba(222, 166, 48, 0)",
  sparkHue: "gold",
};

const JADE_PALETTE_DARK: DragonPalette = {
  aura: "rgba(120, 214, 194, 0.28)",
  belly: "#e8fff8",
  underside: "#123831",
  mid: "#3d9482",
  bright: "#9ce6d4",
  specular: "#f2fffa",
  finDark: "#246658",
  finMid: "#7ecab8",
  finTip: "#fff2cc",
  outline: "rgba(12, 42, 36, 0.72)",
  eyeCore: "#fffbe8",
  pearlInner: "#f5fffb",
  pearlOuter: "rgba(130, 224, 202, 0)",
  sparkHue: "jade",
};

function isDarkTheme(): boolean {
  if (typeof document === "undefined") return true;
  const theme = document.documentElement.getAttribute("data-theme") || "ink";
  return theme === "night" || theme === "crimson";
}

function buildDragonSpine(
  nodes: SpineNode[],
  count: number,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  phase0: number,
  dTheta: number,
  dir: number,
  t: number,
  waveBase: number,
  waveFreq: number,
  wavePhase: number
) {
  for (let i = 0; i < count; i++) {
    const u = i / (count - 1);
    const theta = phase0 - dir * i * dTheta;
    const cosT = Math.cos(theta);
    const sinT = Math.sin(theta);

    const bx = cx + rx * cosT;
    const by = cy + ry * sinT;

    // Unit tangent and outward normal along the ellipse
    const tx = -dir * rx * sinT;
    const ty = dir * ry * cosT;
    const tLen = Math.hypot(tx, ty) || 1;
    const nx = -ty / tLen;
    const ny = tx / tLen;

    // Propagating serpentine undulation: gentle at head, strong graceful S-curves down torso & tail
    const ampEnvelope = 0.24 + 0.92 * Math.sin(Math.min(1, u * 1.12) * Math.PI);
    const tailWhip = u > 0.72 ? (u - 0.72) * 1.2 : 0;
    const wave =
      (Math.sin(i * 0.42 - t * waveFreq + wavePhase) +
        0.34 * Math.sin(i * 0.21 - t * (waveFreq * 0.58) + wavePhase * 1.7)) *
      waveBase *
      (ampEnvelope + tailWhip);

    nodes[i].x = bx + nx * wave;
    nodes[i].y = by + ny * wave;
  }

  // Exact tangent angle at every vertebra so scales, fins, claws, and head follow every curve
  for (let i = 0; i < count; i++) {
    const prev = nodes[Math.max(0, i - 1)];
    const next = nodes[Math.min(count - 1, i + 1)];
    nodes[i].ang = Math.atan2(prev.y - next.y, prev.x - next.x);
  }
}

function dragonBodyRadius(u: number, maxRadius: number): number {
  if (u < 0.08) {
    // Taper smoothly behind head into arched neck
    return maxRadius * (0.72 + (u / 0.08) * 0.22);
  }
  if (u < 0.25) {
    // Muscular chest / shoulders
    return maxRadius * (0.94 + Math.sin(((u - 0.08) / 0.17) * Math.PI) * 0.14);
  }
  if (u < 0.74) {
    // Sinuous tapering torso
    const p = (u - 0.25) / 0.49;
    return maxRadius * (0.94 - p * 0.48);
  }
  // Slender whip tail
  const p = (u - 0.74) / 0.26;
  return maxRadius * Math.max(0.11, 0.46 * (1 - p * 0.78));
}

function drawDragonClaw(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  ang: number,
  side: 1 | -1,
  scale: number,
  swing: number,
  pal: DragonPalette
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(ang + side * (1.05 + swing * 0.24));

  // Upper limb & forearm
  ctx.strokeStyle = pal.outline;
  ctx.lineWidth = 3.2 * scale;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(6 * scale, side * 5 * scale, 14 * scale, side * 2 * scale);
  ctx.stroke();

  ctx.strokeStyle = pal.bright;
  ctx.lineWidth = 1.9 * scale;
  ctx.stroke();

  // Elbow flame tuft
  ctx.fillStyle = pal.finMid;
  ctx.beginPath();
  ctx.moveTo(5 * scale, side * 4 * scale);
  ctx.quadraticCurveTo(2 * scale, side * 11 * scale, -4 * scale, side * 10 * scale);
  ctx.quadraticCurveTo(2 * scale, side * 7 * scale, 8 * scale, side * 3 * scale);
  ctx.closePath();
  ctx.fill();

  // 3 sharp curved golden talons
  ctx.strokeStyle = pal.specular;
  ctx.lineWidth = 1.2 * scale;
  for (const spread of [-0.48, 0, 0.48]) {
    ctx.beginPath();
    ctx.moveTo(13.5 * scale, side * 2 * scale);
    ctx.quadraticCurveTo(
      17 * scale,
      side * (2 + spread * 4) * scale,
      19.5 * scale,
      side * (2.5 + spread * 6.8) * scale
    );
    ctx.stroke();
  }

  ctx.restore();
}

function drawSlitheringDragon(
  ctx: CanvasRenderingContext2D,
  nodes: SpineNode[],
  count: number,
  maxRadius: number,
  t: number,
  pal: DragonPalette,
  darkSurface: boolean,
  alphaScale = 1
) {
  ctx.save();
  ctx.globalAlpha = alphaScale;

  // 1. Soft volumetric spiritual qi aura ribbon following the sinuous spine
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(nodes[0].x, nodes[0].y);
  for (let i = 1; i < count; i++) {
    ctx.lineTo(nodes[i].x, nodes[i].y);
  }
  ctx.strokeStyle = pal.aura;
  ctx.lineWidth = maxRadius * 3.1;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  if (darkSurface) {
    ctx.globalCompositeOperation = "lighter";
  }
  ctx.stroke();
  ctx.restore();

  // 2. Multi-plume flaming tail fan whipping behind the tail tip
  const tail = nodes[count - 1];
  const tailScale = maxRadius / 9.5;
  ctx.save();
  ctx.translate(tail.x, tail.y);
  ctx.rotate(tail.ang + Math.PI);
  for (let p = -2; p <= 2; p++) {
    const sway = Math.sin(t * 9.2 + p * 1.1) * 4.5 * tailScale;
    const len = (24 - Math.abs(p) * 4.2) * tailScale;
    const spread = p * 5.2 * tailScale;
    const grad = ctx.createLinearGradient(0, 0, len, spread);
    grad.addColorStop(0, pal.finDark);
    grad.addColorStop(0.55, pal.finMid);
    grad.addColorStop(1, pal.finTip);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(len * 0.52, spread * 0.55 + sway, len, spread + sway * 1.25);
    ctx.quadraticCurveTo(len * 0.48, spread * 0.15 + sway * 0.4, 0, 1.5 * tailScale);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // 3. Draw 4 articulated legs/claws slightly behind the body
  const foreIdx = Math.min(count - 4, Math.round(count * 0.22));
  const hindIdx = Math.min(count - 4, Math.round(count * 0.62));
  const clawScale = maxRadius / 9.5;
  const foreSwing = Math.sin(t * 6.8 - foreIdx * 0.42);
  const hindSwing = Math.sin(t * 6.8 - hindIdx * 0.42 + 1.4);
  drawDragonClaw(ctx, nodes[foreIdx].x, nodes[foreIdx].y, nodes[foreIdx].ang, 1, clawScale, foreSwing, pal);
  drawDragonClaw(ctx, nodes[foreIdx].x, nodes[foreIdx].y, nodes[foreIdx].ang, -1, clawScale, -foreSwing, pal);
  drawDragonClaw(ctx, nodes[hindIdx].x, nodes[hindIdx].y, nodes[hindIdx].ang, 1, clawScale * 0.9, hindSwing, pal);
  drawDragonClaw(ctx, nodes[hindIdx].x, nodes[hindIdx].y, nodes[hindIdx].ang, -1, clawScale * 0.9, -hindSwing, pal);

  // 4. Articulated 3D overlapping metallic scale segments (Tail -> Neck)
  for (let i = count - 1; i >= 1; i--) {
    const n = nodes[i];
    const u = i / (count - 1);
    const r = dragonBodyRadius(u, maxRadius);
    const finWave = Math.sin(t * 8.4 - i * 0.48);

    ctx.save();
    ctx.translate(n.x, n.y);
    ctx.rotate(n.ang);

    // Flowing dorsal ridge flame-spines every 2nd vertebra
    if (i % 2 === 0 && i < count - 2) {
      const finLen = r * (1.28 + (1 - u) * 0.42);
      const finGrad = ctx.createLinearGradient(0, -r * 0.5, -finLen, -r * 1.8);
      finGrad.addColorStop(0, pal.finDark);
      finGrad.addColorStop(0.55, pal.finMid);
      finGrad.addColorStop(1, pal.finTip);
      ctx.fillStyle = finGrad;
      ctx.beginPath();
      ctx.moveTo(r * 0.35, -r * 0.68);
      ctx.quadraticCurveTo(
        -finLen * 0.45,
        -r * 1.45 + finWave * 1.6,
        -finLen * 1.12,
        -r * 1.68 + finWave * 2.4
      );
      ctx.quadraticCurveTo(-finLen * 0.25, -r * 0.85, -r * 0.5, -r * 0.45);
      ctx.closePath();
      ctx.fill();
    }

    // 3D cylindrical shaded torso ring
    const segGrad = ctx.createLinearGradient(0, -r, 0, r);
    segGrad.addColorStop(0, pal.specular);
    segGrad.addColorStop(0.24, pal.bright);
    segGrad.addColorStop(0.62, pal.mid);
    segGrad.addColorStop(1, pal.underside);

    ctx.fillStyle = segGrad;
    ctx.strokeStyle = pal.outline;
    ctx.lineWidth = Math.max(0.65, r * 0.11);
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 1.24, r, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Overlapping curved metallic scales across each ring
    if (r > 2.2) {
      ctx.strokeStyle = pal.specular;
      ctx.globalAlpha = alphaScale * 0.58;
      ctx.lineWidth = Math.max(0.55, r * 0.1);
      for (const rowOffset of [-0.46, 0, 0.46]) {
        ctx.beginPath();
        ctx.arc(-r * 0.12, rowOffset * r, r * 0.42, -0.85, 0.85);
        ctx.stroke();
      }

      // Luminous ventral belly plate ridge
      ctx.fillStyle = pal.belly;
      ctx.globalAlpha = alphaScale * 0.52;
      ctx.beginPath();
      ctx.ellipse(r * 0.1, r * 0.66, r * 0.55, r * 0.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = alphaScale;
    }

    ctx.restore();
  }

  // 5. Sculpted 3D Imperial Eastern Dragon Head at nodes[0]
  const head = nodes[0];
  const hs = maxRadius / 9.0;
  ctx.save();
  ctx.translate(head.x, head.y);
  ctx.rotate(head.ang);

  // Flowing golden mane tendrils streaming behind the cheeks & crown
  for (let m = -3; m <= 3; m++) {
    const mWave = Math.sin(t * 7.8 + m * 0.9) * 3.2 * hs;
    const mLen = (23 - Math.abs(m) * 2.1) * hs;
    const mSpread = m * 3.5 * hs;
    const mGrad = ctx.createLinearGradient(0, 0, -mLen, mSpread);
    mGrad.addColorStop(0, pal.finMid);
    mGrad.addColorStop(0.6, pal.bright);
    mGrad.addColorStop(1, pal.finTip);
    ctx.fillStyle = mGrad;
    ctx.beginPath();
    ctx.moveTo(2 * hs, mSpread * 0.45);
    ctx.quadraticCurveTo(-mLen * 0.5, mSpread * 0.95 + mWave, -mLen, mSpread * 1.15 + mWave * 1.3);
    ctx.quadraticCurveTo(-mLen * 0.42, mSpread * 0.5 + mWave * 0.4, 2 * hs, mSpread * 0.2);
    ctx.closePath();
    ctx.fill();
  }

  // Swept branched stag antlers
  ctx.strokeStyle = pal.finTip;
  ctx.lineWidth = 1.9 * hs;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  for (const s of [-1, 1] as const) {
    ctx.beginPath();
    ctx.moveTo(-2 * hs, s * 4.5 * hs);
    ctx.quadraticCurveTo(-11 * hs, s * 10.5 * hs, -22 * hs, s * 13 * hs);
    ctx.moveTo(-10 * hs, s * 8.6 * hs);
    ctx.lineTo(-14.5 * hs, s * 14.5 * hs);
    ctx.moveTo(-15 * hs, s * 11 * hs);
    ctx.lineTo(-19.5 * hs, s * 16.5 * hs);
    ctx.stroke();
  }

  // Lower jaw (slightly roaring open)
  const jawGrad = ctx.createLinearGradient(-4 * hs, 0, 18 * hs, 6 * hs);
  jawGrad.addColorStop(0, pal.underside);
  jawGrad.addColorStop(0.6, pal.mid);
  jawGrad.addColorStop(1, pal.bright);
  ctx.fillStyle = jawGrad;
  ctx.strokeStyle = pal.outline;
  ctx.lineWidth = 0.9 * hs;
  ctx.beginPath();
  ctx.moveTo(-3 * hs, 2 * hs);
  ctx.lineTo(15 * hs, 6.2 * hs);
  ctx.quadraticCurveTo(10 * hs, 9.2 * hs, -1 * hs, 7 * hs);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Upper sculpted dragon head & flared snout
  const headGrad = ctx.createLinearGradient(0, -8 * hs, 0, 7 * hs);
  headGrad.addColorStop(0, pal.specular);
  headGrad.addColorStop(0.32, pal.bright);
  headGrad.addColorStop(0.75, pal.mid);
  headGrad.addColorStop(1, pal.underside);
  ctx.fillStyle = headGrad;
  ctx.beginPath();
  ctx.moveTo(-7 * hs, -5.5 * hs);
  ctx.quadraticCurveTo(3 * hs, -9.8 * hs, 11 * hs, -5.5 * hs);
  ctx.lineTo(20.5 * hs, -3.2 * hs);
  ctx.quadraticCurveTo(23.2 * hs, -0.5 * hs, 20 * hs, 2.2 * hs);
  ctx.lineTo(8 * hs, 2.5 * hs);
  ctx.quadraticCurveTo(0, 5.4 * hs, -7 * hs, 3.8 * hs);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Sharp ivory fangs
  ctx.fillStyle = "#fffef4";
  ctx.beginPath();
  ctx.moveTo(15.2 * hs, 1.8 * hs);
  ctx.lineTo(16.6 * hs, 4.9 * hs);
  ctx.lineTo(17.8 * hs, 1.6 * hs);
  ctx.closePath();
  ctx.fill();

  // Fierce glowing dragon eye
  ctx.save();
  ctx.shadowColor = pal.bright;
  ctx.shadowBlur = 7 * hs;
  ctx.fillStyle = pal.eyeCore;
  ctx.beginPath();
  ctx.ellipse(6.8 * hs, -3.6 * hs, 2.7 * hs, 1.45 * hs, -0.18, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = "#261202";
  ctx.beginPath();
  ctx.arc(7.3 * hs, -3.6 * hs, 0.85 * hs, 0, Math.PI * 2);
  ctx.fill();

  // Two long dynamically undulating whiskers streaming from the snout
  ctx.strokeStyle = pal.specular;
  ctx.lineWidth = 1.15 * hs;
  ctx.lineCap = "round";
  for (const s of [-1, 1] as const) {
    const w1 = Math.sin(t * 7.2 + s) * 4.5 * hs;
    const w2 = Math.cos(t * 6.4 - s) * 6.2 * hs;
    ctx.beginPath();
    ctx.moveTo(19.5 * hs, s * 0.6 * hs);
    ctx.bezierCurveTo(
      26 * hs,
      s * 7 * hs + w1,
      8 * hs,
      s * 14 * hs + w2,
      -10 * hs,
      s * 16.5 * hs - w1
    );
    ctx.stroke();
  }

  // Glowing Flaming Dragon Pearl (Long Châu) floating ahead of the snout
  const pearlDist = (31 + Math.sin(t * 4.5) * 3) * hs;
  const pearlY = Math.sin(t * 5.2) * 3.5 * hs;
  const pearlR = (8.5 + Math.sin(t * 6) * 1.4) * hs;
  const pGrad = ctx.createRadialGradient(pearlDist, pearlY, 0.5, pearlDist, pearlY, pearlR);
  pGrad.addColorStop(0, pal.pearlInner);
  pGrad.addColorStop(0.32, pal.bright);
  pGrad.addColorStop(0.7, pal.aura);
  pGrad.addColorStop(1, pal.pearlOuter);
  ctx.fillStyle = pGrad;
  ctx.beginPath();
  ctx.arc(pearlDist, pearlY, pearlR, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.arc(pearlDist, pearlY, 2.7 * hs, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
  ctx.restore();
}

function drawFlappingPhoenix(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  phase0: number,
  dir: number,
  t: number,
  scale: number,
  darkSurface: boolean
) {
  // Compute phoenix head/body position & trailing history for 5 sinuous ribbon tail plumes
  const tailSteps = 22;
  const dTheta = 0.048;
  const trailX = new Float32Array(tailSteps);
  const trailY = new Float32Array(tailSteps);

  for (let i = 0; i < tailSteps; i++) {
    const th = phase0 - dir * i * dTheta;
    const bx = cx + rx * Math.cos(th);
    const by = cy + ry * Math.sin(th);
    const tx = -dir * rx * Math.sin(th);
    const ty = dir * ry * Math.cos(th);
    const tLen = Math.hypot(tx, ty) || 1;
    const nx = -ty / tLen;
    const ny = tx / tLen;
    const glide = Math.sin(i * 0.34 - t * 6.4) * (2.6 + i * 0.42) * scale;
    trailX[i] = bx + nx * glide;
    trailY[i] = by + ny * glide;
  }

  const px = trailX[0];
  const py = trailY[0];
  const ang = Math.atan2(trailY[0] - trailY[2], trailX[0] - trailX[2]);
  const flap = Math.sin(t * 7.6);

  ctx.save();

  // 1. 5 Flowing Sinuous Tail Plumes trailing & curving along her flight arc
  for (let p = -2; p <= 2; p++) {
    const isJade = p === -1 || p === 1;
    const plumeGrad = ctx.createLinearGradient(
      trailX[0],
      trailY[0],
      trailX[tailSteps - 1],
      trailY[tailSteps - 1]
    );
    if (isJade) {
      plumeGrad.addColorStop(0, "rgba(255, 246, 214, 0.92)");
      plumeGrad.addColorStop(0.45, "rgba(154, 224, 208, 0.86)");
      plumeGrad.addColorStop(1, "rgba(232, 188, 92, 0.12)");
    } else {
      plumeGrad.addColorStop(0, "rgba(255, 250, 232, 0.96)");
      plumeGrad.addColorStop(0.5, "rgba(236, 194, 98, 0.85)");
      plumeGrad.addColorStop(1, "rgba(218, 162, 54, 0.08)");
    }

    ctx.strokeStyle = plumeGrad;
    ctx.lineWidth = (2.8 - Math.abs(p) * 0.42) * scale;
    ctx.lineCap = "round";
    ctx.beginPath();
    let tipX = trailX[tailSteps - 1];
    let tipY = trailY[tailSteps - 1];
    for (let i = 1; i < tailSteps; i++) {
      const f = i / (tailSteps - 1);
      const tx = trailX[i - 1] - trailX[i];
      const ty = trailY[i - 1] - trailY[i];
      const len = Math.hypot(tx, ty) || 1;
      const nx = -ty / len;
      const ny = tx / len;
      const spread = (p * 5.8 * f + Math.sin(t * 7.2 - i * 0.45 + p * 1.1) * 3.8 * f) * scale;
      const qx = trailX[i] + nx * spread;
      const qy = trailY[i] + ny * spread;
      if (i === 1) ctx.moveTo(trailX[0], trailY[0]);
      ctx.lineTo(qx, qy);
      if (i === tailSteps - 1) {
        tipX = qx;
        tipY = qy;
      }
    }
    ctx.stroke();

    // Shimmering peacock-gold eye-feather at each plume tip
    ctx.fillStyle = isJade ? "#b9f2e4" : "#ffe7a3";
    ctx.beginPath();
    ctx.arc(tipX, tipY, (2.3 - Math.abs(p) * 0.25) * scale, 0, Math.PI * 2);
    ctx.fill();
  }

  // 2. Phoenix Torso, Actively Flapping Multi-Feather Wings & Crowned Head
  ctx.translate(px, py);
  ctx.rotate(ang);

  if (darkSurface) {
    ctx.shadowColor = "rgba(242, 206, 120, 0.65)";
    ctx.shadowBlur = 12 * scale;
  } else {
    ctx.shadowColor = "rgba(154, 114, 34, 0.35)";
    ctx.shadowBlur = 6 * scale;
  }

  // Draw left & right articulated feathered wings flapping dynamically
  for (const side of [-1, 1] as const) {
    ctx.save();
    // Dynamic 3D wing foreshortening & sweep angle from flap phase
    const wingLift = 0.66 + flap * 0.34;
    const sweepBack = -0.18 - flap * 0.22;
    ctx.scale(1, side);
    ctx.rotate(sweepBack);
    ctx.scale(1, wingLift);

    // 7 layered primary flight feathers fanning outward
    for (let f = 0; f < 7; f++) {
      const frac = f / 6;
      const fLen = (36 - frac * 14) * scale;
      const fBaseX = (4 - frac * 11) * scale;
      const fTipX = (-5 - frac * 16) * scale;
      const fTipY = (fLen * (0.96 - frac * 0.12));

      const fGrad = ctx.createLinearGradient(fBaseX, 2 * scale, fTipX, fTipY);
      fGrad.addColorStop(0, "#fffbf0");
      fGrad.addColorStop(0.55, f % 2 === 0 ? "#edd08a" : "#ccece4");
      fGrad.addColorStop(1, "#c98524");

      ctx.fillStyle = fGrad;
      ctx.strokeStyle = "rgba(74, 48, 12, 0.45)";
      ctx.lineWidth = 0.65 * scale;
      ctx.beginPath();
      ctx.moveTo(fBaseX + 2.2 * scale, 1.5 * scale);
      ctx.quadraticCurveTo(
        (fBaseX + fTipX) * 0.5 + 4.8 * scale,
        fTipY * 0.56,
        fTipX,
        fTipY
      );
      ctx.quadraticCurveTo(
        (fBaseX + fTipX) * 0.5 - 2.4 * scale,
        fTipY * 0.52,
        fBaseX - 2 * scale,
        2.5 * scale
      );
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // Inner bright pearl covert feathers
    ctx.fillStyle = "#fff6dc";
    ctx.beginPath();
    ctx.moveTo(6 * scale, 1 * scale);
    ctx.quadraticCurveTo(0, 15 * scale, -12 * scale, 12 * scale);
    ctx.quadraticCurveTo(-5 * scale, 5 * scale, -10 * scale, 1 * scale);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // Slender luminous phoenix body, arched neck & head
  const bodyGrad = ctx.createLinearGradient(-14 * scale, 0, 20 * scale, 0);
  bodyGrad.addColorStop(0, "#c8963c");
  bodyGrad.addColorStop(0.45, "#f7e3b0");
  bodyGrad.addColorStop(1, "#fffcf2");
  ctx.fillStyle = bodyGrad;
  ctx.strokeStyle = "rgba(72, 46, 12, 0.5)";
  ctx.lineWidth = 0.8 * scale;
  ctx.beginPath();
  ctx.moveTo(-14 * scale, 0);
  ctx.quadraticCurveTo(-2 * scale, -5.8 * scale, 10 * scale, -2.5 * scale);
  ctx.quadraticCurveTo(16 * scale, -3.5 * scale, 21.5 * scale, 0);
  ctx.quadraticCurveTo(15 * scale, 3.2 * scale, 9 * scale, 2.8 * scale);
  ctx.quadraticCurveTo(-2 * scale, 5.8 * scale, -14 * scale, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Golden beak & 3-plume imperial crest
  ctx.fillStyle = "#e8b444";
  ctx.beginPath();
  ctx.moveTo(20.5 * scale, -1.2 * scale);
  ctx.lineTo(26 * scale, 0.3 * scale);
  ctx.lineTo(20.5 * scale, 1.5 * scale);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = "#ffe9a8";
  ctx.lineWidth = 1.2 * scale;
  ctx.lineCap = "round";
  for (const cOff of [-1, 0, 1]) {
    ctx.beginPath();
    ctx.moveTo(15.5 * scale, -1.5 * scale);
    ctx.quadraticCurveTo(
      11 * scale,
      (-6.5 + cOff * 2.4) * scale,
      5 * scale,
      (-7.2 + cOff * 3.2 + Math.sin(t * 8 + cOff) * 1.4) * scale
    );
    ctx.stroke();
  }

  // Glowing eye
  ctx.fillStyle = "#2b1604";
  ctx.beginPath();
  ctx.arc(17.5 * scale, -0.7 * scale, 1 * scale, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();

  return { x: px, y: py };
}

function drawSwirlingHaloRibbons(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  t: number,
  darkSurface: boolean
) {
  ctx.save();
  if (darkSurface) {
    ctx.globalCompositeOperation = "lighter";
  }

  const ribbons = [
    {
      rx: rx * 1.03,
      ry: ry * 1.06,
      start: t * 0.72,
      span: Math.PI * 0.88,
      width: 3.2,
      color: darkSurface ? "rgba(244, 206, 114, 0.42)" : "rgba(196, 146, 44, 0.34)",
    },
    {
      rx: rx * 0.96,
      ry: ry * 0.94,
      start: t * 0.72 + Math.PI,
      span: Math.PI * 0.82,
      width: 2.6,
      color: darkSurface ? "rgba(136, 218, 200, 0.34)" : "rgba(62, 134, 118, 0.26)",
    },
    {
      rx: rx * 1.1,
      ry: ry * 1.14,
      start: -t * 0.48,
      span: Math.PI * 0.65,
      width: 1.8,
      color: darkSurface ? "rgba(255, 240, 192, 0.3)" : "rgba(210, 162, 58, 0.24)",
    },
  ];

  for (const rb of ribbons) {
    const steps = 36;
    for (let i = 0; i < steps; i++) {
      const f0 = i / steps;
      const f1 = (i + 1) / steps;
      const a0 = rb.start + f0 * rb.span;
      const a1 = rb.start + f1 * rb.span;
      const fade = Math.sin(f0 * Math.PI);
      ctx.strokeStyle = rb.color;
      ctx.globalAlpha = fade * 0.95;
      ctx.lineWidth = rb.width * (0.35 + fade * 0.85);
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(cx + rb.rx * Math.cos(a0), cy + rb.ry * Math.sin(a0));
      ctx.lineTo(cx + rb.rx * Math.cos(a1), cy + rb.ry * Math.sin(a1));
      ctx.stroke();
    }
  }

  ctx.restore();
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

    let rafId = 0;
    let width = 0;
    let height = 0;
    let dpr = 1;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      if (rect.width < 10 || rect.height < 10) return;
      width = rect.width;
      height = rect.height;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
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

    const mainCount = mode === "popup" ? 64 : 54;
    const jadeCount = 52;
    const mainNodes: SpineNode[] = Array.from({ length: mainCount }, () => ({ x: 0, y: 0, ang: 0 }));
    const jadeNodes: SpineNode[] = Array.from({ length: jadeCount }, () => ({ x: 0, y: 0, ang: 0 }));

    const maxParticles = mode === "popup" ? 90 : 52;
    const particles: SparkParticle[] = Array.from({ length: maxParticles }, () => ({
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      size: 1.5,
      alpha: 0,
      life: 0,
      maxLife: 1,
      hue: "gold",
    }));
    let nextParticle = 0;

    const spawnSpark = (x: number, y: number, hue: "gold" | "ivory" | "jade") => {
      const p = particles[nextParticle];
      nextParticle = (nextParticle + 1) % maxParticles;
      const a = Math.random() * Math.PI * 2;
      const spd = 8 + Math.random() * 26;
      p.x = x + (Math.random() - 0.5) * 10;
      p.y = y + (Math.random() - 0.5) * 10;
      p.vx = Math.cos(a) * spd;
      p.vy = Math.sin(a) * spd - 12;
      p.size = 1.1 + Math.random() * (mode === "popup" ? 2.5 : 1.9);
      p.life = 0;
      p.maxLife = 0.55 + Math.random() * 0.75;
      p.alpha = 0.95;
      p.hue = hue;
    };

    const startTime = performance.now();
    let prevTime = startTime;

    const frame = (now: number) => {
      rafId = requestAnimationFrame(frame);
      if (
        document.hidden ||
        document.documentElement.classList.contains("perf-lite") ||
        width < 10 ||
        height < 10
      ) {
        prevTime = now;
        return;
      }

      const dt = Math.min(0.05, Math.max(0.001, (now - prevTime) / 1000));
      prevTime = now;
      const t = (now - startTime) / 1000;

      ctx.clearRect(0, 0, width, height);

      const darkSurface = mode === "popup" ? true : isDarkTheme();
      const goldPal = darkSurface ? GOLD_PALETTE_DARK : GOLD_PALETTE_LIGHT;

      const cx = width * 0.5;
      const cy = height * 0.5;
      const rx = mode === "popup" ? Math.min(width * 0.39, 320) : Math.min(width * 0.39, 205);
      const ry = mode === "popup" ? Math.min(height * 0.33, 118) : Math.min(height * 0.34, 62);

      // 1. Swirling golden-jade energy halo ribbons framing the text
      drawSwirlingHaloRibbons(ctx, cx, cy, rx, ry, t, darkSurface);

      // 2. Main Imperial Golden Dragon slithering 360° clockwise around the text
      const mainSpeed = mode === "popup" ? 1.12 : 0.88;
      const mainPhase = t * mainSpeed - Math.PI * 0.55;
      const mainDTheta = mode === "popup" ? 0.044 : 0.046;
      const mainRadius = mode === "popup" ? Math.max(7.2, Math.min(10.8, width * 0.0125)) : Math.max(5.8, Math.min(8.2, width * 0.0145));
      const mainWave = mode === "popup" ? 14 : 9.5;

      buildDragonSpine(
        mainNodes,
        mainCount,
        cx,
        cy,
        rx,
        ry,
        mainPhase,
        mainDTheta,
        1,
        t,
        mainWave,
        7.2,
        0
      );

      // 3. Secondary Jade-Gold Celestial Dragon on pop-up weaving counter-clockwise in outer arc
      if (mode === "popup") {
        const jadePhase = -t * 0.86 + Math.PI * 0.65;
        buildDragonSpine(
          jadeNodes,
          jadeCount,
          cx,
          cy,
          rx * 1.11,
          ry * 1.14,
          jadePhase,
          0.045,
          -1,
          t,
          12,
          6.4,
          2.1
        );
        drawSlitheringDragon(
          ctx,
          jadeNodes,
          jadeCount,
          mainRadius * 0.82,
          t,
          JADE_PALETTE_DARK,
          true,
          0.9
        );
        if (Math.random() < 0.45) {
          spawnSpark(jadeNodes[0].x, jadeNodes[0].y, "jade");
          spawnSpark(jadeNodes[jadeCount - 1].x, jadeNodes[jadeCount - 1].y, "jade");
        }
      }

      // 4. Flapping Celestial Phoenix (Tiên Phượng) gliding 180° opposite the main Golden Dragon
      const phoenixScale = mode === "popup" ? Math.max(0.82, Math.min(1.15, width / 760)) : Math.max(0.68, Math.min(0.92, width / 560));
      const phoenixPos = drawFlappingPhoenix(
        ctx,
        cx,
        cy,
        rx * 0.98,
        ry * 1.02,
        mainPhase + Math.PI,
        1,
        t,
        phoenixScale,
        darkSurface
      );

      // 5. Render Main Imperial Golden Dragon on top for maximum regal presence
      drawSlitheringDragon(ctx, mainNodes, mainCount, mainRadius, t, goldPal, darkSurface, 1);

      // 6. Emit golden/ivory/jade stardust off head, tail flames, and phoenix wings
      if (Math.random() < (mode === "popup" ? 0.85 : 0.6)) {
        spawnSpark(mainNodes[0].x, mainNodes[0].y, "ivory");
        spawnSpark(mainNodes[mainCount - 1].x, mainNodes[mainCount - 1].y, "gold");
      }
      if (Math.random() < (mode === "popup" ? 0.65 : 0.42)) {
        spawnSpark(phoenixPos.x, phoenixPos.y, Math.random() < 0.45 ? "jade" : "gold");
      }

      // 7. Update & render twinkling stardust particles
      ctx.save();
      if (darkSurface) {
        ctx.globalCompositeOperation = "lighter";
      }
      for (let i = 0; i < maxParticles; i++) {
        const p = particles[i];
        if (p.life >= p.maxLife) continue;
        p.life += dt;
        const progress = p.life / p.maxLife;
        if (progress >= 1) continue;

        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vx *= 0.97;
        p.vy *= 0.97;

        const fade = Math.sin(progress * Math.PI);
        const color =
          p.hue === "jade"
            ? `rgba(154, 232, 214, ${(fade * 0.88).toFixed(3)})`
            : p.hue === "ivory"
              ? `rgba(255, 250, 230, ${(fade * 0.92).toFixed(3)})`
              : `rgba(244, 198, 92, ${(fade * 0.9).toFixed(3)})`;

        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (0.45 + fade * 0.65), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    };

    rafId = requestAnimationFrame(frame);

    return () => {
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

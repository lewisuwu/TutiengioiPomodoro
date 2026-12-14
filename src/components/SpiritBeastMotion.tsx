"use client";

import React, { useEffect, useRef } from "react";
import { getSpiritBeast, type SpiritBeastDef } from "@/lib/spiritBeasts";

export type SpiritBeastSize = "card" | "perch" | "preview" | "oracle";
export type SpiritBeastMood =
  | "idle"
  | "focus"
  | "rest"
  | "sleep"
  | "cheer"
  | "lightning"
  | "success"
  | "fail"
  | "burst";

interface SpiritBeastMotionProps {
  art: string;
  size?: SpiritBeastSize;
  mood?: SpiritBeastMood | string;
  className?: string;
  interactive?: boolean;
}

interface FxParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  life: number;
  maxLife: number;
  phase: number;
  hue: number;
}

function drawFourPointSpark(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  rot: number
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.beginPath();
  ctx.moveTo(0, -r);
  ctx.quadraticCurveTo(r * 0.2, -r * 0.2, r, 0);
  ctx.quadraticCurveTo(r * 0.2, r * 0.2, 0, r);
  ctx.quadraticCurveTo(-r * 0.2, r * 0.2, -r, 0);
  ctx.quadraticCurveTo(-r * 0.2, -r * 0.2, 0, -r);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawMiniLightning(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  color: string,
  alpha: number
) {
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  ctx.lineCap = "round";
  const steps = 6;
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;

  const pts: Array<[number, number]> = [[x1, y1]];
  for (let i = 1; i < steps; i++) {
    const f = i / steps;
    const jitter = (Math.random() - 0.5) * len * 0.22;
    pts.push([x1 + dx * f + nx * jitter, y1 + dy * f + ny * jitter]);
  }
  pts.push([x2, y2]);

  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.strokeStyle = color;
  ctx.globalAlpha = alpha * 0.55;
  ctx.lineWidth = 3.2;
  ctx.stroke();

  ctx.strokeStyle = "#ffffff";
  ctx.globalAlpha = alpha * 0.92;
  ctx.lineWidth = 1.1;
  ctx.stroke();
  ctx.restore();
}

/**
 * Lightweight, zero-React-rerender Canvas aura & species-specific FX layer
 * rendered behind/over animated Spirit Beasts in perch, preview, and oracle stages.
 */
const BeastAuraCanvas = React.memo(function BeastAuraCanvas({
  beast,
  size,
  mood,
  burstTick,
}: {
  beast: SpiritBeastDef;
  size: SpiritBeastSize;
  mood: string;
  burstTick: number;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const burstRef = useRef(0);

  useEffect(() => {
    if (burstTick > 0) burstRef.current = 1;
  }, [burstTick]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const root = document.documentElement;
    const reduced =
      root.dataset.motion === "off" ||
      root.dataset.v15Quality === "low" ||
      (typeof window !== "undefined" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches);
    if (reduced) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      return;
    }

    const dim = size === "preview" ? 220 : size === "oracle" ? 148 : 132;
    const dpr = Math.min(window.devicePixelRatio || 1, size === "preview" ? 1.75 : 1.35);
    canvas.width = Math.round(dim * dpr);
    canvas.height = Math.round(dim * dpr);

    const particles: FxParticle[] = [];
    const maxParticles = size === "preview" ? 24 : 13;
    const cx = dim * 0.5;
    const cy = dim * 0.5;
    const minFrameMs = size === "preview" ? 20 : 34;

    const spawn = (burst = false) => {
      if (particles.length >= maxParticles + (burst ? 12 : 0)) return;
      const a = Math.random() * Math.PI * 2;
      const rad = dim * (burst ? 0.08 : 0.16 + Math.random() * 0.24);
      const kind = beast.particleKind;
      let vx = Math.cos(a) * (burst ? 58 + Math.random() * 64 : 8 + Math.random() * 14);
      let vy = Math.sin(a) * (burst ? 58 + Math.random() * 64 : 8 + Math.random() * 14);
      let x = cx + Math.cos(a) * rad;
      let y = cy + Math.sin(a) * rad;

      if (kind === "ember") {
        x = cx + (Math.random() - 0.5) * dim * 0.62;
        y = cy + dim * 0.22 + Math.random() * dim * 0.14;
        vx = (Math.random() - 0.5) * 24;
        vy = -(28 + Math.random() * 38);
      } else if (kind === "snowflake") {
        x = cx + (Math.random() - 0.5) * dim * 0.72;
        y = dim * 0.08 + Math.random() * dim * 0.18;
        vx = (Math.random() - 0.5) * 16;
        vy = 18 + Math.random() * 24;
      } else if (kind === "jade_feather" || kind === "sakura_wisp") {
        x = cx + (Math.random() - 0.5) * dim * 0.66;
        y = cy + (Math.random() - 0.5) * dim * 0.45;
        vx = (Math.random() - 0.5) * 18;
        vy = -(10 + Math.random() * 20);
      } else if (kind === "wind_slash") {
        x = cx - dim * 0.34;
        y = cy + (Math.random() - 0.5) * dim * 0.55;
        vx = 55 + Math.random() * 42;
        vy = (Math.random() - 0.5) * 16;
      }

      particles.push({
        x,
        y,
        vx,
        vy,
        r: (size === "preview" ? 2.4 : 1.9) + Math.random() * 2.5,
        life: 0,
        maxLife: burst ? 0.65 + Math.random() * 0.45 : 1.1 + Math.random() * 1.2,
        phase: Math.random() * Math.PI * 2,
        hue: Math.random() * 360,
      });
    };

    let raf = 0;
    let last = performance.now();
    let spawnAcc = 0;
    const t0 = last;

    const render = (now: number) => {
      raf = requestAnimationFrame(render);
      if (document.hidden) {
        last = now;
        return;
      }
      if (now - last < minFrameMs) return;
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const t = (now - t0) / 1000;
      const excited =
        mood === "focus" ||
        mood === "cheer" ||
        mood === "success" ||
        mood === "lightning" ||
        mood === "burst";

      if (burstRef.current > 0) {
        for (let k = 0; k < 10; k++) spawn(true);
        burstRef.current = 0;
      }

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, dim, dim);

      // 1. Subtle rotating celestial aura ring behind the beast
      ctx.save();
      ctx.translate(cx, cy);
      ctx.globalCompositeOperation = "lighter";

      const ringR = dim * 0.39;
      const pulse = 0.72 + 0.28 * Math.sin(t * (excited ? 3.8 : 2.1));

      // Soft ambient spirit halo
      const halo = ctx.createRadialGradient(0, 0, ringR * 0.12, 0, 0, ringR * 1.18);
      halo.addColorStop(0, beast.glowRgba);
      halo.addColorStop(0.55, "rgba(0, 0, 0, 0)");
      ctx.globalAlpha = (size === "preview" ? 0.55 : 0.36) * pulse;
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(0, 0, ringR * 1.18, 0, Math.PI * 2);
      ctx.fill();

      // Species-specific sacred geometry ring
      if (beast.particleKind === "water_rune") {
        // Huyền Vũ: slow defensive octagonal water-rune barrier
        ctx.save();
        ctx.rotate(t * 0.35);
        ctx.strokeStyle = beast.primaryColor;
        ctx.globalAlpha = 0.36 * pulse;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        for (let i = 0; i <= 8; i++) {
          const a = (i / 8) * Math.PI * 2;
          const px = Math.cos(a) * ringR;
          const py = Math.sin(a) * ringR;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();
        ctx.restore();
      } else if (beast.particleKind === "prismatic_mote") {
        // Kỳ Lân: auspicious 5-color prismatic rotating ring
        const prism = ["#fde047", "#34d399", "#38bdf8", "#f472b6", "#c084fc"];
        ctx.save();
        ctx.rotate(t * 0.55);
        for (let i = 0; i < 5; i++) {
          ctx.strokeStyle = prism[i];
          ctx.globalAlpha = 0.42 * pulse;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(0, 0, ringR * 0.96, (i * Math.PI * 2) / 5, ((i + 0.72) * Math.PI * 2) / 5);
          ctx.stroke();
        }
        ctx.restore();
      } else if (beast.particleKind === "constellation" || beast.particleKind === "sakura_wisp") {
        // Hồ Ly / Cửu Vĩ Hồ: luminous flowing spirit ribbon orbit
        ctx.save();
        ctx.rotate(t * 0.48);
        ctx.scale(1, 0.46);
        ctx.strokeStyle = beast.primaryColor;
        ctx.globalAlpha = 0.45 * pulse;
        ctx.lineWidth = 1.6;
        ctx.setLineDash([12, 10]);
        ctx.beginPath();
        ctx.arc(0, dim * 0.2, ringR * 1.05, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
      } else {
        // Standard delicate Dao halo arc
        ctx.save();
        ctx.rotate(t * 0.42);
        ctx.strokeStyle = beast.primaryColor;
        ctx.globalAlpha = (size === "preview" ? 0.38 : 0.24) * pulse;
        ctx.lineWidth = 1.25;
        ctx.setLineDash([14, 16]);
        ctx.beginPath();
        ctx.arc(0, 0, ringR, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
      }

      // Orbiting spirit pearl for Linh Xà & Hồ Ly
      if (beast.particleKind === "jade_orb" || beast.particleKind === "sakura_wisp") {
        const oa = t * 1.75;
        const ox = Math.cos(oa) * ringR * 0.84;
        const oy = Math.sin(oa) * ringR * 0.38;
        const og = ctx.createRadialGradient(ox, oy, 0.5, ox, oy, 8);
        og.addColorStop(0, "#ffffff");
        og.addColorStop(0.4, beast.primaryColor);
        og.addColorStop(1, "rgba(0,0,0,0)");
        ctx.globalAlpha = 0.86;
        ctx.fillStyle = og;
        ctx.beginPath();
        ctx.arc(ox, oy, 8, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();

      // 2. Crackling electric arcs for Thanh Long (or lightning mood)
      if (
        (beast.particleKind === "lightning" || mood === "lightning") &&
        Math.random() < dt * (excited ? 4.8 : 2.1)
      ) {
        const a1 = Math.random() * Math.PI * 2;
        const a2 = a1 + (Math.random() - 0.5) * 1.4;
        const r1 = dim * (0.22 + Math.random() * 0.16);
        const r2 = dim * (0.3 + Math.random() * 0.16);
        drawMiniLightning(
          ctx,
          cx + Math.cos(a1) * r1,
          cy + Math.sin(a1) * r1,
          cx + Math.cos(a2) * r2,
          cy + Math.sin(a2) * r2,
          mood === "lightning" ? "#c084fc" : beast.primaryColor,
          0.9
        );
      }

      // 3. Species-specific particle emitter
      spawnAcc += dt * (excited ? 11 : 6.2);
      while (spawnAcc >= 1) {
        spawnAcc -= 1;
        spawn(false);
      }

      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.life += dt;
        if (p.life >= p.maxLife) {
          particles.splice(i, 1);
          continue;
        }
        const prog = p.life / p.maxLife;
        const alpha = Math.sin(prog * Math.PI) * 0.88;
        p.x += (p.vx + Math.sin(t * 3 + p.phase) * 8) * dt;
        p.y += p.vy * dt;

        ctx.globalAlpha = alpha;
        if (beast.particleKind === "wind_slash") {
          ctx.strokeStyle = i % 2 === 0 ? beast.primaryColor : beast.secondaryColor;
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(p.x - 10, p.y);
          ctx.quadraticCurveTo(p.x, p.y - 3, p.x + 12, p.y + 1);
          ctx.stroke();
        } else if (beast.particleKind === "prismatic_mote") {
          ctx.fillStyle = `hsl(${(p.hue + t * 90) % 360}, 95%, 76%)`;
          drawFourPointSpark(ctx, p.x, p.y, p.r * 1.45, t * 2 + p.phase);
        } else if (
          beast.particleKind === "snowflake" ||
          beast.particleKind === "constellation"
        ) {
          ctx.fillStyle = i % 2 === 0 ? "#ffffff" : beast.primaryColor;
          drawFourPointSpark(ctx, p.x, p.y, p.r * 1.35, t * 1.6 + p.phase);
        } else {
          ctx.fillStyle = i % 2 === 0 ? beast.primaryColor : beast.secondaryColor;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.r * (1 - prog * 0.35), 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
    };

    raf = requestAnimationFrame(render);
    return () => cancelAnimationFrame(raf);
  }, [beast, size, mood]);

  return <canvas ref={canvasRef} className="beast-aura-canvas" aria-hidden="true" />;
});

/**
 * Animated Donghua Spirit Beast visual component.
 * Uses GPU-accelerated CSS species animations + optional Canvas spirit aura
 * without causing React re-renders per frame.
 */
export const SpiritBeastMotion = React.memo(function SpiritBeastMotion({
  art,
  size = "perch",
  mood = "idle",
  className = "",
  interactive = false,
}: SpiritBeastMotionProps) {
  const beast = getSpiritBeast(art);
  const [burstTick, setBurstTick] = React.useState(0);

  if (!beast) return null;

  const showCanvas = size !== "card";

  return (
    <span
      className={`spirit-beast-stage beast-size-${size} beast-motion-${beast.motionStyle} beast-mood-${mood} ${className}`}
      style={
        {
          "--beast-primary": beast.primaryColor,
          "--beast-secondary": beast.secondaryColor,
          "--beast-glow": beast.glowRgba,
        } as React.CSSProperties
      }
      onClick={
        interactive
          ? () => setBurstTick((n) => n + 1)
          : undefined
      }
      title={interactive ? `${beast.title} — Nhấn để kích hoạt linh khí` : undefined}
    >
      {/* Grounded / Levitating Mystic Shadow */}
      <span className="beast-shadow" aria-hidden="true" />

      {/* Rotating Back Halo Glow */}
      <span className="beast-halo-ring" aria-hidden="true" />

      {/* Live Canvas Aura & Species Particles (only for perch/preview/oracle) */}
      {showCanvas && (
        <BeastAuraCanvas
          beast={beast}
          size={size}
          mood={mood}
          burstTick={burstTick}
        />
      )}

      {/* Animated Layered Subject Wrapper */}
      <span className="beast-rig" aria-hidden="true">
        <img
          src={beast.image}
          alt={beast.name}
          className="beast-sprite-img"
          draggable={false}
          loading={size === "card" ? "lazy" : "eager"}
        />
        {/* Subtle Luminous Spirit Eye Glints */}
        {size !== "card" &&
          beast.eyes.map(([ex, ey], idx) => (
            <i
              key={idx}
              className="beast-eye-glint"
              style={{
                left: `${ex * 100}%`,
                top: `${ey * 100}%`,
              }}
            />
          ))}
        {/* Traveling Qi Shimmer Sweep */}
        <span className="beast-qi-sweep" />
      </span>
    </span>
  );
});

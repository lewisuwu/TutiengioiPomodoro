"use client";

export type OrnateSwordStyle =
  | "azure_immortal"
  | "imperial_gold"
  | "violet_thunder"
  | "jade_bamboo"
  | "crimson_sun";

interface SwordPalette {
  auraOuter: string;
  auraMid: string;
  bladeLeftTop: string;
  bladeLeftMid: string;
  bladeLeftBase: string;
  bladeRightTop: string;
  bladeRightMid: string;
  bladeRightBase: string;
  edgeHighlight: string;
  spineGlow: string;
  runeColor: string;
  guardDark: string;
  guardMid: string;
  guardBright: string;
  guardRim: string;
  gemCore: string;
  gemMid: string;
  gemEdge: string;
  hiltWrap: string;
  hiltCord: string;
  tasselColor: string;
}

const SWORD_PALETTES: Record<OrnateSwordStyle, SwordPalette> = {
  azure_immortal: {
    auraOuter: "rgba(56, 189, 248, 0)",
    auraMid: "rgba(125, 211, 252, 0.5)",
    bladeLeftTop: "#ffffff",
    bladeLeftMid: "#dcf6ff",
    bladeLeftBase: "#7ac6e8",
    bladeRightTop: "#c8f0ff",
    bladeRightMid: "#4d98c4",
    bladeRightBase: "#1e4b73",
    edgeHighlight: "#f0fcff",
    spineGlow: "#67e8f9",
    runeColor: "#fef08a",
    guardDark: "#3c5472",
    guardMid: "#b8d6f0",
    guardBright: "#fff5cc",
    guardRim: "#fde68a",
    gemCore: "#ffffff",
    gemMid: "#38bdf8",
    gemEdge: "#0c4a6e",
    hiltWrap: "#142942",
    hiltCord: "#f3cf7a",
    tasselColor: "#7dd3fc",
  },
  imperial_gold: {
    auraOuter: "rgba(250, 204, 21, 0)",
    auraMid: "rgba(253, 224, 71, 0.55)",
    bladeLeftTop: "#fffef5",
    bladeLeftMid: "#fef08a",
    bladeLeftBase: "#d49b2a",
    bladeRightTop: "#fde68a",
    bladeRightMid: "#b87a1c",
    bladeRightBase: "#6b3e0a",
    edgeHighlight: "#fffbeb",
    spineGlow: "#fde047",
    runeColor: "#ffffff",
    guardDark: "#6a420c",
    guardMid: "#eab308",
    guardBright: "#fff7cc",
    guardRim: "#ffffff",
    gemCore: "#ffffff",
    gemMid: "#fb7185",
    gemEdge: "#881337",
    hiltWrap: "#451a03",
    hiltCord: "#fde047",
    tasselColor: "#f59e0b",
  },
  violet_thunder: {
    auraOuter: "rgba(168, 85, 247, 0)",
    auraMid: "rgba(192, 132, 252, 0.55)",
    bladeLeftTop: "#faf5ff",
    bladeLeftMid: "#d8b4fe",
    bladeLeftBase: "#6b21a8",
    bladeRightTop: "#c084fc",
    bladeRightMid: "#4c1d95",
    bladeRightBase: "#1e0b3a",
    edgeHighlight: "#f3e8ff",
    spineGlow: "#fde047",
    runeColor: "#e9d5ff",
    guardDark: "#2e1065",
    guardMid: "#9333ea",
    guardBright: "#f3e8ff",
    guardRim: "#fde047",
    gemCore: "#ffffff",
    gemMid: "#c084fc",
    gemEdge: "#3b0764",
    hiltWrap: "#1e0b36",
    hiltCord: "#fde047",
    tasselColor: "#c084fc",
  },
  jade_bamboo: {
    auraOuter: "rgba(52, 211, 153, 0)",
    auraMid: "rgba(110, 231, 183, 0.5)",
    bladeLeftTop: "#f0fdf9",
    bladeLeftMid: "#a7f3d0",
    bladeLeftBase: "#10b981",
    bladeRightTop: "#6ee7b7",
    bladeRightMid: "#059669",
    bladeRightBase: "#064e3b",
    edgeHighlight: "#ecfdf5",
    spineGlow: "#67e8f9",
    runeColor: "#fef08a",
    guardDark: "#064e3b",
    guardMid: "#34d399",
    guardBright: "#fef9c3",
    guardRim: "#a7f3d0",
    gemCore: "#ffffff",
    gemMid: "#2dd4bf",
    gemEdge: "#115e59",
    hiltWrap: "#052e26",
    hiltCord: "#fde68a",
    tasselColor: "#5eead4",
  },
  crimson_sun: {
    auraOuter: "rgba(249, 115, 22, 0)",
    auraMid: "rgba(251, 146, 60, 0.55)",
    bladeLeftTop: "#fff7ed",
    bladeLeftMid: "#fed7aa",
    bladeLeftBase: "#ea580c",
    bladeRightTop: "#fdba74",
    bladeRightMid: "#b91c1c",
    bladeRightBase: "#450a0a",
    edgeHighlight: "#ffedd5",
    spineGlow: "#fde047",
    runeColor: "#fffbeb",
    guardDark: "#5c1310",
    guardMid: "#ea580c",
    guardBright: "#fde047",
    guardRim: "#fed7aa",
    gemCore: "#ffffff",
    gemMid: "#facc15",
    gemEdge: "#9a3412",
    hiltWrap: "#3b0d0c",
    hiltCord: "#fbbf24",
    tasselColor: "#fb923c",
  },
};

export interface CachedSwordBitmap {
  canvas: HTMLCanvasElement;
  w: number;
  h: number;
  /** Y coordinate of the sword tip in canvas pixels (points +Y downward) */
  tipY: number;
  /** Y coordinate of the sword center of gravity */
  centerY: number;
}

const swordSpriteCache = new Map<OrnateSwordStyle, CachedSwordBitmap>();

/**
 * Forge & cache an ultra-ornate Xianxia Immortal Sword bitmap (180x680px) ONCE per style.
 * Tip points downward (+Y) at (w/2, tipY), hilt & lotus pommel extend upward toward y=0.
 */
export function getOrnateSwordBitmap(style: OrnateSwordStyle): CachedSwordBitmap | null {
  if (typeof document === "undefined") return null;
  const cached = swordSpriteCache.get(style);
  if (cached) return cached;

  const w = 180;
  const h = 680;
  const cx = w * 0.5;
  const tipY = h - 26;
  const bladeLen = 468;
  const guardY = tipY - bladeLen; // ~186
  const hiltLen = 112;
  const pommelY = guardY - hiltLen; // ~74
  const halfW = 19;

  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  const p = SWORD_PALETTES[style];

  // 1. Soft Luminous Sword-Qi Aura Envelope
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  const auraGrad = ctx.createRadialGradient(cx, tipY - bladeLen * 0.45, 6, cx, tipY - bladeLen * 0.45, 76);
  auraGrad.addColorStop(0, p.auraMid);
  auraGrad.addColorStop(1, p.auraOuter);
  ctx.fillStyle = auraGrad;
  ctx.beginPath();
  ctx.moveTo(cx, tipY + 18);
  ctx.quadraticCurveTo(cx + halfW * 2.9, tipY - bladeLen * 0.35, cx + halfW * 2.2, guardY);
  ctx.lineTo(cx - halfW * 2.2, guardY);
  ctx.quadraticCurveTo(cx - halfW * 2.9, tipY - bladeLen * 0.35, cx, tipY + 18);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // 2. Sculpted Tapered Double-Edged Xianxia Jian Blade (Subtle leaf-waist taper + sharp fuller!)
  // Left bright bevel
  const leftGrad = ctx.createLinearGradient(cx - halfW, tipY, cx, guardY);
  leftGrad.addColorStop(0, p.bladeLeftTop);
  leftGrad.addColorStop(0.34, p.bladeLeftMid);
  leftGrad.addColorStop(1, p.bladeLeftBase);
  ctx.fillStyle = leftGrad;
  ctx.beginPath();
  ctx.moveTo(cx, tipY);
  ctx.lineTo(cx - halfW * 0.62, tipY - bladeLen * 0.12);
  ctx.quadraticCurveTo(cx - halfW * 0.86, tipY - bladeLen * 0.56, cx - halfW * 1.12, guardY);
  ctx.lineTo(cx, guardY);
  ctx.closePath();
  ctx.fill();

  // Right shaded bevel
  const rightGrad = ctx.createLinearGradient(cx, tipY, cx + halfW, guardY);
  rightGrad.addColorStop(0, p.bladeRightTop);
  rightGrad.addColorStop(0.38, p.bladeRightMid);
  rightGrad.addColorStop(1, p.bladeRightBase);
  ctx.fillStyle = rightGrad;
  ctx.beginPath();
  ctx.moveTo(cx, tipY);
  ctx.lineTo(cx + halfW * 0.62, tipY - bladeLen * 0.12);
  ctx.quadraticCurveTo(cx + halfW * 0.86, tipY - bladeLen * 0.56, cx + halfW * 1.12, guardY);
  ctx.lineTo(cx, guardY);
  ctx.closePath();
  ctx.fill();

  // Inner metallic fuller channels flanking center spine
  ctx.fillStyle = "rgba(255, 255, 255, 0.22)";
  ctx.beginPath();
  ctx.moveTo(cx, tipY - bladeLen * 0.16);
  ctx.lineTo(cx - halfW * 0.32, guardY + 10);
  ctx.lineTo(cx, guardY + 10);
  ctx.closePath();
  ctx.fill();

  // Razor edge highlights
  ctx.strokeStyle = p.edgeHighlight;
  ctx.lineWidth = 2.1;
  ctx.beginPath();
  ctx.moveTo(cx, tipY);
  ctx.lineTo(cx - halfW * 0.62, tipY - bladeLen * 0.12);
  ctx.quadraticCurveTo(cx - halfW * 0.86, tipY - bladeLen * 0.56, cx - halfW * 1.12, guardY);
  ctx.moveTo(cx, tipY);
  ctx.lineTo(cx + halfW * 0.62, tipY - bladeLen * 0.12);
  ctx.quadraticCurveTo(cx + halfW * 0.86, tipY - bladeLen * 0.56, cx + halfW * 1.12, guardY);
  ctx.stroke();

  // 3. Glowing Spirit-Vein Central Spine + Carved Ancient Dao Runes + Star Motifs
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  ctx.strokeStyle = p.spineGlow;
  ctx.lineWidth = 4.6;
  ctx.beginPath();
  ctx.moveTo(cx, tipY - bladeLen * 0.1);
  ctx.lineTo(cx, guardY + 14);
  ctx.stroke();

  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(cx, tipY - bladeLen * 0.08);
  ctx.lineTo(cx, guardY + 12);
  ctx.stroke();

  // Engraved geometric Dao runes + seven-star Big Dipper dots (Thất Tinh Kiếm Văn!)
  ctx.strokeStyle = p.runeColor;
  ctx.fillStyle = p.runeColor;
  ctx.lineWidth = 1.6;
  for (let i = 0; i < 9; i++) {
    const ry = tipY - bladeLen * (0.2 + i * 0.082);
    const rw = halfW * (0.34 + i * 0.025);
    ctx.beginPath();
    ctx.moveTo(cx - rw, ry - 6);
    ctx.lineTo(cx, ry + 3);
    ctx.lineTo(cx + rw, ry - 6);
    ctx.stroke();

    if (i % 2 === 0) {
      ctx.beginPath();
      ctx.arc(cx, ry - 12, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();

  // 4. Ornate Sculpted Dragon/Phoenix Wing Crossguard (Hộ Thủ Hoa Văn)
  const gW = 70;
  const gH = 34;
  const guardGrad = ctx.createLinearGradient(cx - gW, guardY, cx + gW, guardY);
  guardGrad.addColorStop(0, p.guardDark);
  guardGrad.addColorStop(0.24, p.guardMid);
  guardGrad.addColorStop(0.5, p.guardBright);
  guardGrad.addColorStop(0.76, p.guardMid);
  guardGrad.addColorStop(1, p.guardDark);

  // Sweeping upper phoenix/dragon guard wings
  ctx.fillStyle = guardGrad;
  ctx.strokeStyle = p.guardRim;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cx, guardY + gH * 1.15); // lower collar point hugging blade
  ctx.bezierCurveTo(cx + 20, guardY + gH * 0.55, cx + gW * 0.72, guardY + gH * 0.35, cx + gW, guardY - gH * 0.55);
  ctx.bezierCurveTo(cx + gW * 0.64, guardY - gH * 0.08, cx + 28, guardY - gH * 0.55, cx + 14, guardY - gH * 0.85);
  ctx.lineTo(cx, guardY - gH * 0.52);
  ctx.lineTo(cx - 14, guardY - gH * 0.85);
  ctx.bezierCurveTo(cx - 28, guardY - gH * 0.55, cx - gW * 0.64, guardY - gH * 0.08, cx - gW, guardY - gH * 0.55);
  ctx.bezierCurveTo(cx - gW * 0.72, guardY + gH * 0.35, cx - 20, guardY + gH * 0.55, cx, guardY + gH * 1.15);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Secondary lower guard flourishes (layered filigree wings)
  ctx.fillStyle = p.guardMid;
  for (const s of [-1, 1] as const) {
    ctx.beginPath();
    ctx.moveTo(cx + s * 16, guardY + 12);
    ctx.quadraticCurveTo(cx + s * 44, guardY + 28, cx + s * 52, guardY + 46);
    ctx.quadraticCurveTo(cx + s * 32, guardY + 22, cx + s * 12, guardY + 26);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // Faceted Luminous Spirit Gem set in Crossguard Core
  const gemR = 13;
  const gemGrad = ctx.createRadialGradient(cx - 2, guardY - 2, 1.5, cx, guardY, gemR);
  gemGrad.addColorStop(0, p.gemCore);
  gemGrad.addColorStop(0.45, p.gemMid);
  gemGrad.addColorStop(1, p.gemEdge);
  ctx.fillStyle = gemGrad;
  ctx.beginPath();
  ctx.moveTo(cx, guardY - gemR * 1.25);
  ctx.lineTo(cx + gemR * 0.92, guardY);
  ctx.lineTo(cx, guardY + gemR * 1.25);
  ctx.lineTo(cx - gemR * 0.92, guardY);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 1.6;
  ctx.stroke();

  // 5. Silk-Wrapped Grip with Crisscross Gold Cord + Metal Rings
  const hiltW = 10.5;
  ctx.fillStyle = p.hiltWrap;
  ctx.beginPath();
  ctx.roundRect(cx - hiltW, pommelY + 10, hiltW * 2, hiltLen - 22, 4);
  ctx.fill();

  ctx.strokeStyle = p.hiltCord;
  ctx.lineWidth = 2.4;
  for (let k = 0; k < 6; k++) {
    const wy = guardY - 22 - k * 14;
    ctx.beginPath();
    ctx.moveTo(cx - hiltW, wy);
    ctx.lineTo(cx + hiltW, wy - 9);
    ctx.moveTo(cx + hiltW, wy);
    ctx.lineTo(cx - hiltW, wy - 9);
    ctx.stroke();
  }

  // 6. Sculpted Lotus-Ring Celestial Pommel (Kiếm Thủ)
  ctx.fillStyle = guardGrad;
  ctx.strokeStyle = p.guardRim;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, pommelY, 18, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = gemGrad;
  ctx.beginPath();
  ctx.arc(cx, pommelY, 9, 0, Math.PI * 2);
  ctx.fill();

  // Flowing decorative tassel finial above pommel
  const tGrad = ctx.createLinearGradient(cx, pommelY - 18, cx, 8);
  tGrad.addColorStop(0, p.tasselColor);
  tGrad.addColorStop(1, "rgba(255, 255, 255, 0)");
  ctx.strokeStyle = tGrad;
  ctx.lineWidth = 4;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(cx, pommelY - 18);
  ctx.quadraticCurveTo(cx + 16, pommelY - 40, cx - 6, 12);
  ctx.stroke();

  const bitmap: CachedSwordBitmap = {
    canvas,
    w,
    h,
    tipY,
    centerY: h * 0.54,
  };
  swordSpriteCache.set(style, bitmap);
  return bitmap;
}

/**
 * Draw an Ornate Forged Immortal Sword centered at `(x, y)` (or anchored at tip if `anchor="tip"`).
 * `angleRad = 0` points the sword tip straight DOWN (+Y); `-PI/2` points RIGHT; `PI` points UP.
 */
export function drawOrnateSword(
  ctx: CanvasRenderingContext2D,
  style: OrnateSwordStyle,
  x: number,
  y: number,
  lengthPx: number,
  angleRad: number,
  alpha = 1,
  anchor: "center" | "tip" = "center",
  additiveGlow = 0.25
) {
  if (alpha <= 0.015 || lengthPx < 10) return;
  const bmp = getOrnateSwordBitmap(style);
  if (!bmp) return;

  const sc = lengthPx / bmp.h;
  const dw = bmp.w * sc;
  const dh = bmp.h * sc;
  const offY = anchor === "tip" ? -bmp.tipY * sc : -bmp.centerY * sc;

  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angleRad);
  ctx.globalAlpha = alpha;
  ctx.drawImage(bmp.canvas, -dw * 0.5, offY, dw, dh);

  if (additiveGlow > 0.02) {
    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha = alpha * additiveGlow;
    ctx.drawImage(bmp.canvas, -dw * 0.5, offY, dw, dh);
  }
  ctx.restore();
}

export interface SkySwordRainItem {
  xFrac: number;
  startDelay: number;
  speed: number;
  lengthScale: number;
  tilt: number;
  style: OrnateSwordStyle;
  depth: number; // 0.5..1.15
}

export function createSkySwordArmada(
  count: number,
  styles: OrnateSwordStyle[]
): SkySwordRainItem[] {
  const list: SkySwordRainItem[] = [];
  for (let i = 0; i < count; i++) {
    list.push({
      xFrac: 0.05 + ((i * 0.6180339) % 0.9),
      startDelay: 0.15 + (i % 14) * 0.16 + Math.random() * 0.25,
      speed: 520 + (i % 7) * 145 + Math.random() * 110,
      lengthScale: 0.55 + (i % 5) * 0.18,
      tilt: (Math.random() - 0.5) * 0.16,
      style: styles[i % styles.length],
      depth: 0.55 + (i % 4) * 0.19,
    });
  }
  return list;
}

/**
 * Render an EPIC "Vạn Kiếm Quy Tông Trên Bầu Trời" (Ten-Thousand Swords Returning in the Sky):
 * 1. Tilted 3D Overhead Heavenly Sword Portal Array glowing high in the clouds
 * 2. Suspended Circle of Ornate Forged Immortal Swords hovering vertically in the heavens
 * 3. Sweeping Rain of Ornate Swords streaking across the sky with blazing sword-qi comet trails!
 */
export function drawWanJianSkyPortalAndRain(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  t: number,
  armada: SkySwordRainItem[],
  portalColorA: string,
  portalColorB: string,
  trailColor: string,
  hoverStyleA: OrnateSwordStyle,
  hoverStyleB: OrnateSwordStyle
) {
  const minDim = Math.min(width, height);
  const midX = width * 0.5;
  const portalY = height * 0.19;
  const openP = Math.min(1, 1 - Math.pow(1 - Math.min(1, t / 0.85), 4));

  // 1. Monumental 3D Perspective Overhead Sky Sword Formation (Cửu Thiên Kiếm Trận)
  ctx.save();
  ctx.translate(midX, portalY);
  ctx.globalCompositeOperation = "lighter";

  const rx = Math.min(width * 0.44, 520) * openP;
  const ry = rx * 0.23;

  // Radiant portal glow dome
  const dome = ctx.createRadialGradient(0, 0, 8, 0, 0, rx * 1.12);
  dome.addColorStop(0, "rgba(255, 255, 255, 0.72)");
  dome.addColorStop(0.32, portalColorA);
  dome.addColorStop(0.68, portalColorB);
  dome.addColorStop(1, "rgba(0, 0, 0, 0)");
  ctx.fillStyle = dome;
  ctx.save();
  ctx.scale(1, 0.34);
  ctx.beginPath();
  ctx.arc(0, 0, rx * 1.12, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Concentric spinning 3D perspective formation rings
  ctx.save();
  ctx.scale(1, 0.25);
  ctx.rotate(t * 0.45);
  ctx.strokeStyle = portalColorA;
  ctx.lineWidth = 4.5;
  ctx.beginPath();
  ctx.arc(0, 0, rx, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = portalColorB;
  ctx.lineWidth = 3;
  ctx.setLineDash([14, 12]);
  ctx.beginPath();
  ctx.arc(0, 0, rx * 0.82, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  // 16 radiant rune spokes around the sky array
  for (let i = 0; i < 16; i++) {
    ctx.rotate((Math.PI * 2) / 16);
    ctx.strokeStyle = i % 2 === 0 ? "#ffffff" : portalColorA;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(0, -rx * 0.62);
    ctx.lineTo(0, -rx * 1.03);
    ctx.stroke();
  }
  ctx.restore();
  ctx.restore();

  // 2. Ornate Forged Immortal Swords HOVERING VERTICALLY IN A 3D SKY RING (ready to descend!)
  const ringCount = width < 650 ? 8 : 14;
  const hoverItems: Array<{ x: number; y: number; depth: number; idx: number }> = [];
  for (let i = 0; i < ringCount; i++) {
    const a = (i / ringCount) * Math.PI * 2 + t * 0.32;
    const depth = 0.62 + 0.38 * ((Math.sin(a) + 1) * 0.5);
    const sx = midX + Math.cos(a) * rx * 0.96;
    const sy = portalY + Math.sin(a) * ry * 1.15 + Math.sin(t * 3.4 + i * 0.7) * 9;
    hoverItems.push({ x: sx, y: sy, depth, idx: i });
  }
  // Depth-sort back-to-front for real 3D overlap!
  hoverItems.sort((a, b) => a.depth - b.depth);
  for (const hItem of hoverItems) {
    const sLen = minDim * 0.27 * hItem.depth * openP;
    const style = hItem.idx % 3 === 0 ? hoverStyleB : hoverStyleA;
    // Slight inward dramatic convergence angle toward bottom center
    const convergeTilt = (midX - hItem.x) * 0.00028;
    drawOrnateSword(
      ctx,
      style,
      hItem.x,
      hItem.y + sLen * 0.35,
      sLen,
      convergeTilt,
      0.86 * openP * (0.65 + 0.35 * hItem.depth),
      "center",
      0.28
    );
  }

  // 3. Cascading Rain of Ornate Swords Streaking Across the Heavens with Blazing Sword-Qi Trails!
  const rainFade = Math.min(1, Math.max(0, (t - 0.32) / 0.5));
  if (rainFade > 0.02) {
    for (const item of armada) {
      const elapsed = t - item.startDelay;
      if (elapsed <= 0) continue;
      const cycleDur = (height + 380) / item.speed;
      const localT = elapsed % cycleDur;
      const dist = localT * item.speed;

      const baseX = item.xFrac * width;
      const angle = item.tilt; // 0 = straight down (+Y)
      const curX = baseX - Math.sin(angle) * dist;
      const curY = -120 + Math.cos(angle) * dist;
      const sLen = minDim * 0.25 * item.lengthScale * item.depth;
      if (curY < 0 || curY > height + 2 * sLen || curX < -sLen || curX > width + sLen) continue;

      // Blazing Sword-Qi Comet Tail behind each descending sword
      const trailLen = sLen * 1.45;
      const tailX = curX + Math.sin(angle) * trailLen;
      const tailY = curY - Math.cos(angle) * trailLen;

      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      const tg = ctx.createLinearGradient(curX, curY, tailX, tailY);
      tg.addColorStop(0, "rgba(255, 255, 255, 0.85)");
      tg.addColorStop(0.32, trailColor);
      tg.addColorStop(1, "rgba(255, 255, 255, 0)");
      ctx.strokeStyle = tg;
      ctx.lineWidth = Math.max(2.5, sLen * 0.055);
      ctx.lineCap = "round";
      ctx.globalAlpha = rainFade * 0.72 * item.depth;
      ctx.beginPath();
      ctx.moveTo(curX, curY);
      ctx.lineTo(tailX, tailY);
      ctx.stroke();
      ctx.restore();

      drawOrnateSword(
        ctx,
        item.style,
        curX,
        curY,
        sLen,
        angle,
        rainFade * (0.72 + 0.28 * item.depth),
        "tip",
        0.34
      );
    }
  }
}

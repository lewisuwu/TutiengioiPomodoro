"use client";
import { useEffect, useRef } from "react";
import {
  drawMythicRealmDragon,
  drawFlappingMythicBird,
} from "./mythicCreaturesRenderer";
import { tone16 } from "@/lib/sound16";

const tau = Math.PI * 2,
  gold = "#ffdc8c",
  jade = "#92f6e5";
type C = CanvasRenderingContext2D;
const styles = ["low", "medium", "high", "ultra"];
function path(c: C, d: string, fill: string, line = gold) {
  const p = new Path2D(d);
  c.fillStyle = fill;
  c.strokeStyle = line;
  c.fill(p);
  c.stroke(p);
}
function sword(c: C) {
  path(
    c,
    "M0 -79 L6 -52 4 7 22 1 12 14 3 12 2 34 -2 34 -3 12 -12 14 -22 1 -4 7 -6 -52Z",
    "#edfff9",
  );
  path(c, "M0 -76 L4 -42 1 6 -2 7Z", "#339ca0", jade);
  path(c, "M-6 9L0 0 6 9 0 16Z", "#075648");
}
const sprites = new Map<string, HTMLImageElement>();
function sprite(name: string) {
  let image = sprites.get(name);
  if (!image) {
    image = new Image();
    image.src = "/images/realms/" + name + ".webp";
    sprites.set(name, image);
  }
  return image.complete && image.naturalWidth ? image : null;
}
function gate(c: C, p: number) {
  const arch = sprite("gate"),
    door = sprite("door");
  if (arch && door) {
    const gap = Math.max(0.024, Math.min(1, 1.38 - 1.85 * p)),
      w = 82 * gap;
    c.save();
    c.scale(1, 0.85 + 0.15 * Math.min(1, p * 4));
    const light = c.createLinearGradient(0, -100, 0, 140);
    light.addColorStop(0, "#fffadb");
    light.addColorStop(1, "#a6f7ff28");
    c.fillStyle = light;
    c.fillRect(-80, -100, 160, 245);
    for (const s of [-1, 1]) {
      c.save();
      c.scale(s, 1);
      c.drawImage(door, 80 - w, -103, w, 249);
      const cloud = c.createRadialGradient(
        85 + p * 145,
        140,
        2,
        85 + p * 145,
        140,
        96,
      );
      cloud.addColorStop(0, "#ffe4abcc");
      cloud.addColorStop(1, "#fff5de00");
      c.fillStyle = cloud;
      c.fillRect(-20, 43, 380, 200);
      c.restore();
    }
    c.drawImage(arch, -220, -214, 440, 371);
    c.restore();
    return;
  }
  c.save();
  c.scale(1, Math.min(1, 0.25 + p * 3));
  const r = 100 * Math.max(0.01, Math.min(1, 1.32 - 1.8 * p));
  const light = c.createLinearGradient(0, -140, 0, 140);
  light.addColorStop(0, "#fffde4");
  light.addColorStop(1, "#65d8ef42");
  c.fillStyle = light;
  c.fillRect(-100, -131, 200, 261);
  for (const sign of [-1, 1]) {
    c.save();
    c.scale(sign, 1);
    path(c, "M0 -197 Q65 -146 163 -171 L129 -144 H0Z", "#144657");
    path(c, "M0 -177 Q90 -123 186 -149 L146 -116 H0Z", "#0c2b38");
    path(
      c,
      "M96 -119H129L123 118H101Z M86 119H136L149 137H72Z M86 -117H140L132 -98H91Z",
      "#802e27",
    );
    c.translate(98, 0);
    c.scale(r / 100, 1);
    path(c, "M0 -114H-98V120H0Z M-8 -99H-88V104H-8Z", "#163942");
    c.fillStyle = gold;
    c.font = "bold 25px serif";
    c.fillText("天", -58, -29);
    c.fillText("門", -58, 23);
    c.restore();
  }
  c.restore();
}
function seal(c: C, t: number, layers: number) {
  for (let i = 0; i < layers; i++) {
    c.save();
    c.rotate(((i % 2 ? -1 : 1) * t) / (i + 1));
    const r = 112 + i * 23;
    c.strokeStyle = i % 2 ? jade : gold;
    c.fillStyle = c.strokeStyle;
    c.font = "15px serif";
    c.beginPath();
    c.arc(0, 0, r, 0, tau);
    c.stroke();
    for (let j = 0; j < 16; j++) {
      c.rotate(tau / 16);
      if (i % 2) c.fillText("乾坤震巽坎離艮兌"[j % 8], -7, 17 - r);
      else {
        c.beginPath();
        c.moveTo(0, r);
        c.lineTo(r * 0.707, r * 0.707);
        c.stroke();
        c.fillRect(-1, r - 10, 2, 10);
      }
    }
    c.restore();
  }
}
function beasts(c: C, t: number) {
  const tiger = sprite("tiger"),
    turtle = sprite("tortoise");
  if (tiger && turtle) {
    c.save();
    c.translate(
      -177 + Math.sin(t * 1.6) * 41 - 100 * Math.max(0, 1 - t * 2),
      Math.cos(t * 2) * 26,
    );
    c.rotate(0.12 * Math.sin(t * 3));
    c.shadowColor = "#aeefff";
    c.drawImage(tiger, -106, -60, 212, 124);
    c.restore();
    c.save();
    c.translate(184, 34 + Math.cos(t) * 18 + 99 * Math.max(0, 1.3 - t));
    c.rotate(0.07 * Math.cos(t * 2));
    c.shadowColor = "#44ffc7";
    c.drawImage(turtle, -94, -57, 188, 115);
    c.restore();
  } else {
    // White tiger mask and black tortoise with a curling serpent.
    c.save();
    c.translate(-151, Math.cos(t * 3) * 13);
    c.rotate(Math.sin(t * 2) * 0.18);
    path(
      c,
      "M0 -39L-49 -55 -42 -16 -55 11 -30 33 0 52 30 33 55 11 42 -16 49 -55Z",
      "#e6f4ff",
    );
    for (const sign of [-1, 1]) {
      c.save();
      c.scale(sign, 1);
      path(
        c,
        "M2 -36L29 -29 5 -23 25 -16 0 -5Z M40 -14L34 10 10 17Z M42 16L15 21 22 28Z",
        "#102f48",
        "#283749",
      );
      path(c, "M7 3L30 -4 19 9Z", "#76f5ff");
      c.restore();
    }
    path(c, "M-9 20H9L0 29Z", "#132138");
    c.restore();
    c.save();
    c.translate(151, Math.sin(t * 3) * 14);
    path(
      c,
      "M-44 4Q-30 -79 32 -28Q54 -8 48 14L65 27 30 22 21 37 9 21 -21 21 -42 33 -34 15 -65 12Z",
      "#093f4e",
      jade,
    );
    path(
      c,
      "M-38 -9L-14 -11 0 -37 16 -12 44 -6 14 -6 5 12 -14 -11Z",
      "#1d7979",
      jade,
    );
    c.rotate(Math.sin(t * 3) * 0.27);
    path(
      c,
      "M-40 9Q-78 -2 -60 -46L-72 -53 -51 -62 -44 -46Q-67 -17 -34 0Z",
      "#136953",
      jade,
    );
    c.restore();
  }
  drawFlappingMythicBird(c, {
    x: 0,
    y: 115,
    t,
    angleRad: 0.3 * Math.sin(t),
    kind: "phoenix-fire",
    wingspanPx: 170,
  });
}
function fracture(c: C, p: number) {
  c.save();
  c.scale(0.1 + p, 0.1 + p);
  for (let k = 0; k < 10; k++) {
    c.rotate(0.628);
    c.save();
    c.translate(0, p * k * 5);
    path(
      c,
      "M0 0L11 66 4 83 52 157 82 370 38 152 -9 80 4 62Z",
      "#110d24c9",
      "#ffa691",
    );
    c.translate(22, 170 * p);
    c.rotate(k * p);
    path(c, "M0 0L25 15 7 53Z", "#41305685", "#fff2ed");
    c.restore();
  }
  c.restore();
}
function draw(
  c: C,
  idx: number,
  p: number,
  q: number,
  fail: boolean,
  dim: boolean,
) {
  const t = p * 4;
  c.lineWidth = 1.3;
  c.shadowColor = fail ? "#ee4660" : "#ffc658";
  c.shadowBlur = dim ? 0 : [0, 1, 5, 9][q];
  if (idx === 1 || idx === 5) {
    c.save();
    c.rotate(t * 0.28);
    c.strokeStyle = jade;
    for (let j = 0; j < 5; j++) {
      c.rotate(tau / 5);
      c.beginPath();
      c.ellipse(0, 0, 36, 145 * (1 - 0.54 * p), 0, 0, tau);
      c.stroke();
    }
    if (idx === 5)
      drawFlappingMythicBird(c, {
        x: 60 * Math.sin(t),
        y: 60 * Math.cos(t),
        t,
        angleRad: t * 0.5,
        kind: "phoenix-frost",
        wingspanPx: 205,
      });
    c.restore();
  }
  if (idx === 4) {
    c.fillStyle = "#140820ad";
    c.fillRect(-800, -800, 1600, 1600);
    c.fillStyle = "#d55b5c";
    c.beginPath();
    c.arc(0, -40, 109, 0, tau);
    c.fill();
    c.save();
    c.globalAlpha = Math.max(0, 1 - p ** 5);
    path(
      c,
      "M0 -90Q35 -90 20 -35L59 -5 108 99 40 64 66 154H-66L-40 64 -108 99 -59 -5 -20 -35Q-35 -90 0 -90Z",
      "#120c23",
      "#743e56",
    );
    c.restore();
  }
  c.save();
  c.globalAlpha *= idx === 4 ? 0.35 : 0.68;
  if (fail) c.scale(1 + p * p, 1 - p * 0.65);
  seal(c, t * (0.4 + p), q + 1);
  c.restore();
  if (idx === 7 || idx === 11) {
    const n = idx === 11 ? 1 : 6 + q * 4;
    for (let j = 0; j < n; j++) {
      c.save();
      if (idx === 11) {
        c.translate(740 * p - 370, 65 * Math.sin(tau * p));
        c.rotate(1.5 + 0.42 * Math.cos(p * tau));
      } else {
        c.rotate((tau * j) / n + p * 1.8);
        c.translate(
          0,
          Math.max(86, 470 - p * 910) - Math.max(0, p - 0.73) * 1080,
        );
        c.scale(0.65, 0.85);
      }
      c.fillStyle = "#aefff477";
      c.fillRect(-2, 26, 4, 82);
      sword(c);
      c.restore();
    }
  }
  if (idx === 10 || idx === 12) gate(c, p);
  if (idx === 8) beasts(c, t);
  if (idx === 8 || idx === 12 || (idx === 10 && q === 0)) {
    drawMythicRealmDragon(c, {
      width: 500,
      height: 500,
      dpr: 1,
      t,
      alpha: 1,
      palette: idx === 12 ? "gold" : "emerald",
      bodyHeightPx: 21,
      samplePath: (u) => {
        const a = t * 1.65 - u * 4.7;
        return {
          x: 178 * Math.sin(a),
          y: 97 * Math.cos(a) - 60 + 17 * Math.sin(a * 3),
          scale: 1 + 0.26 * Math.cos(a),
        };
      },
    });
  }
  if (idx === 3 || idx === 10 || idx === 12) {
    for (let j = -4; j <= 4; j++) {
      c.save();
      c.translate(0, 146);
      c.rotate(j * 0.36 * p);
      c.scale(0.8, p * 0.85 + 0.1);
      path(c, "M0 0Q-39 -36 0 -93Q39 -36 0 0Z", "#f6ad68d9");
      c.restore();
    }
  }
  if (idx === 6 || fail) fracture(c, fail ? p * p : Math.sin(p * Math.PI));
  if (idx === 2) {
    c.rotate(t);
    path(
      c,
      "M0 -76L45 -10 0 68 -45 -10Z M0 -76V66L45 -10H-45Z",
      "#3cd8bd90",
      jade,
    );
  }
  if (idx === 9) {
    for (let j = -1; j <= 1; j++) {
      c.save();
      c.translate(j * 104, Math.sin(5 * t + j) * 21);
      path(c, "M20 -226L-38 -35H-9L-26 51 31 -62H0Z", "#ebeaff", "#af91ff");
      c.restore();
    }
  }
  if (p > 0.68 && !fail) {
    c.save();
    c.globalAlpha *=
      Math.sin(((p - 0.68) * Math.PI) / 0.32) * (dim ? 0.12 : 0.45);
    c.strokeStyle = gold;
    c.beginPath();
    c.arc(0, 0, (p - 0.68) * 860, 0, tau);
    c.stroke();
    c.fillStyle = "#ffeaab66";
    for (let j = -4; j <= 4; j++) {
      c.rotate(0.04);
      c.fillRect(j * 34 - 40, -340, 14, 650);
    }
    c.restore();
  }
  c.shadowBlur = 0;
  c.fillStyle = fail ? "#ff9696" : gold;
  for (let j = 0; j < [12, 26, 56, 96][q]; j++) {
    const a = j * 2.4 + t,
      r = 16 + 270 * ((j * 0.68 + (fail ? p : 1 - p)) % 1);
    c.fillRect(Math.sin(a) * r, Math.cos(a) * r, 2, (j % 6) + 2);
  }
}
export function Cinema16({
  idx,
  fail = false,
  duration,
  sound = true,
}: {
  idx: number;
  fail?: boolean;
  duration: number;
  sound?: boolean;
}) {
  const canvas = useRef<HTMLCanvasElement>(null),
    label = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = canvas.current,
      c = el?.getContext("2d");
    if (!el || !c) return;
    const d = document.documentElement.dataset;
    const q = Math.max(0, styles.indexOf(d.v15Quality || "high")),
      still =
        d.motion === "off" ||
        matchMedia("(prefers-reduced-motion:reduce)").matches;
    if (idx === 8) {
      sprite("tiger");
      sprite("tortoise");
    } else if (idx >= 10) {
      sprite("gate");
      sprite("door");
    }
    const start = performance.now(),
      clean: (() => void)[] = [];
    let frame = 0,
      last = -1;
    const stop = () => {
      cancelAnimationFrame(frame);
      clean.splice(0).forEach((fn) => fn());
    };
    const render = (now: number) => {
      const p = still ? 0.6 : Math.max(0, (now - start) / duration);
      if (p >= 1 || document.hidden) {
        stop();
        el.hidden = true;
        if (label.current) label.current.hidden = true;
        return;
      }
      const stage = Math.floor(p * 5);
      if (stage !== last) {
        last = stage;
        if (label.current)
          label.current.textContent = [
            "Thiên Địa Cảm Ứng",
            "Ngưng Tụ Đạo Tâm",
            "Thiên Kiếp Giáng Lâm",
            "Sinh Tử Nhất Niệm",
            fail ? "Kiếp Bại" : "Phá Cảnh",
          ][stage];
        if (sound && !still) {
          const end = tone16(
            "cinema",
            [294, 440, idx === 7 ? 1200 : 110, 164, fail ? 77 : 880][stage],
            stage === 4 ? 0.8 : 0.53,
            stage === 2 ? 0.28 : 1,
          );
          if (end) clean.push(end);
        }
      }
      const ratio = Math.min(
        devicePixelRatio,
        [0.65, 0.9, 1.25, 1.7][q],
        Math.sqrt(2400000 / (innerWidth * innerHeight)),
      );
      const w = Math.ceil(innerWidth * ratio),
        h = Math.ceil(innerHeight * ratio);
      if (el.width !== w || el.height !== h) {
        el.width = w;
        el.height = h;
      }
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.clearRect(0, 0, w, h);
      const move = !still && d.camera !== "off",
        s = (Math.min(w, h) / 530) * (move ? 1 + 0.11 * p : 1);
      c.translate(
        w * 0.5 + (move ? Math.sin(p * tau) * w * 0.025 : 0),
        h * 0.5 + (move && p > 0.65 && p < 0.78 ? Math.sin(p * 102) * 3 : 0),
      );
      c.scale(s, s);
      c.globalAlpha = Math.min(1, p * 9, (1 - p) * 8);
      try {
        draw(c, idx, p, q, fail, d.flash === "off");
      } catch {
        stop();
        el.hidden = true;
        return;
      }
      if (!still) frame = requestAnimationFrame(render);
    };
    frame = requestAnimationFrame(render);
    const hide = () => {
      if (document.hidden) {
        stop();
        el.hidden = true;
        if (label.current) label.current.hidden = true;
      }
    };
    document.addEventListener("visibilitychange", hide);
    return () => {
      stop();
      document.removeEventListener("visibilitychange", hide);
    };
  }, [idx, fail, duration, sound]);
  return (
    <>
      <canvas aria-hidden className="film16" ref={canvas} />
      <div className="stage16" ref={label} />
    </>
  );
}

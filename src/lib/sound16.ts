export const mixDefault = {
  music: 0,
  ambient: 25,
  cinema: 45,
  ui: 22,
  bell: 70,
  mute: false,
  land: "off",
};
export type Mix = typeof mixDefault;
let ctx: AudioContext | undefined,
  mix = mixDefault;
export function volume16(k: "music" | "ambient" | "cinema" | "ui" | "bell") {
  return mix.mute ? 0 : Math.max(0, Math.min(1, mix[k] / 100));
}
export function tone16(
  bus: "music" | "cinema" | "ui" | "bell",
  frequency: number,
  length = 0.6,
  fall = 1,
) {
  const c = ctx,
    v = volume16(bus);
  if (!v || !c || c.state !== "running") return;
  const osc = c.createOscillator(),
    g = c.createGain(),
    t = c.currentTime;
  osc.type = frequency < 160 ? "triangle" : "sine";
  osc.frequency.setValueAtTime(frequency, t);
  osc.frequency.exponentialRampToValueAtTime(frequency * fall, t + length);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(v * 0.18, t + 0.018);
  g.gain.exponentialRampToValueAtTime(0.0001, t + length);
  osc.connect(g).connect(c.destination);
  osc.start();
  osc.stop(t + length);
  const clear = () => {
    osc.disconnect();
    g.disconnect();
  };
  osc.onended = clear;
  return () => {
    try {
      osc.stop();
    } catch {}
    clear();
  };
}
let ambientBuffer: AudioBuffer | null = null;
let ambientSrc: AudioBufferSourceNode | null = null;
let ambientFilter: BiquadFilterNode | null = null;
let ambientGain: GainNode | null = null;
let musicTimer = 0;
let musicBeat = 0;
let audioUnlockAttached = false;
let activeRefs = 0;

const LAND_FREQ: Record<string, number> = {
  rain: 1450,
  wind: 260,
  stream: 840,
  bamboo: 490,
};

function stopAmbientChain() {
  if (ambientSrc) {
    try { ambientSrc.stop(); } catch {}
    try { ambientSrc.disconnect(); } catch {}
    ambientSrc = null;
  }
  if (ambientFilter) {
    try { ambientFilter.disconnect(); } catch {}
    ambientFilter = null;
  }
  if (ambientGain) {
    try { ambientGain.disconnect(); } catch {}
    ambientGain = null;
  }
}

function stopMusicLoop() {
  if (musicTimer) {
    clearInterval(musicTimer);
    musicTimer = 0;
  }
}

function syncAudio16Graph() {
  if (mix.mute) {
    stopAmbientChain();
    stopMusicLoop();
    return;
  }
  if (!ctx && typeof window !== "undefined" && window.AudioContext) {
    ctx = new AudioContext();
  }
  const c = ctx;
  if (!c) return;
  if (c.state === "suspended") {
    void c.resume().catch(() => {});
  }

  // Update or start ambient chain in-place without recreating AudioContext or PCM buffer
  if (mix.land !== "off" && mix.ambient > 0) {
    const targetFreq = LAND_FREQ[mix.land] || 350;
    const targetGain = volume16("ambient") * 0.8;
    if (ambientSrc && ambientFilter && ambientGain) {
      const t = c.currentTime;
      ambientFilter.frequency.setTargetAtTime(targetFreq, t, 0.04);
      ambientGain.gain.setTargetAtTime(targetGain, t, 0.04);
    } else {
      if (!ambientBuffer || ambientBuffer.sampleRate !== c.sampleRate) {
        const b = c.createBuffer(1, c.sampleRate * 5, c.sampleRate);
        const data = b.getChannelData(0);
        let previous = 0;
        for (let i = 0; i < data.length; i++) {
          previous = 0.88 * previous + (Math.random() - 0.5) * 0.12;
          data[i] = previous;
        }
        ambientBuffer = b;
      }
      const src = c.createBufferSource();
      const g = c.createGain();
      const filter = c.createBiquadFilter();
      src.buffer = ambientBuffer;
      src.loop = true;
      filter.type = "bandpass";
      filter.frequency.value = targetFreq;
      g.gain.value = targetGain;
      src.connect(filter).connect(g).connect(c.destination);
      src.start();
      ambientSrc = src;
      ambientFilter = filter;
      ambientGain = g;
    }
  } else {
    stopAmbientChain();
  }

  const wantsLoop = Boolean(mix.music || mix.land === "bamboo" || mix.land === "stream");
  if (wantsLoop && !musicTimer) {
    musicTimer = window.setInterval(() => {
      if (document.hidden || !ctx || ctx.state !== "running" || mix.mute) return;
      const f = [
        293.66, 440, 493.88, 587.33, 0, 659.25, 587.33, 440, 392, 293.66, 0,
        220, 293.66, 392, 440, 0,
      ][musicBeat++ % 16];
      if (f && mix.music > 0) {
        tone16("music", f, 2.8);
        tone16("music", f * 2, 0.42);
        if (musicBeat % 4 === 1) tone16("music", f / 2, 4);
      }
      if (mix.land === "bamboo" || mix.land === "stream") {
        const osc = ctx.createOscillator(),
          g = ctx.createGain();
        osc.connect(g).connect(ctx.destination);
        const t = ctx.currentTime;
        osc.frequency.value =
          mix.land === "bamboo" ? 310 : 760 + Math.random() * 350;
        g.gain.setValueAtTime(0.024 * volume16("ambient"), t);
        g.gain.linearRampToValueAtTime(0, t + 0.22);
        osc.start();
        osc.stop(t + 0.22);
        osc.onended = () => {
          osc.disconnect();
          g.disconnect();
        };
      }
    }, 840);
  } else if (!wantsLoop) {
    stopMusicLoop();
  }
}

function handleUserGestureUnlock() {
  syncAudio16Graph();
  if (ctx && ctx.state === "running") {
    detachUnlockListeners();
  }
}

function detachUnlockListeners() {
  if (!audioUnlockAttached) return;
  window.removeEventListener("pointerdown", handleUserGestureUnlock);
  window.removeEventListener("keydown", handleUserGestureUnlock);
  audioUnlockAttached = false;
}

export function audio16(p: Mix) {
  mix = p;
  activeRefs++;
  if (typeof window !== "undefined") {
    if (navigator.userActivation?.hasBeenActive || ctx) {
      syncAudio16Graph();
    } else if (!audioUnlockAttached) {
      window.addEventListener("pointerdown", handleUserGestureUnlock, { passive: true });
      window.addEventListener("keydown", handleUserGestureUnlock, { passive: true });
      audioUnlockAttached = true;
    }
  }
  return () => {
    activeRefs = Math.max(0, activeRefs - 1);
    if (activeRefs === 0) {
      // Defer full teardown to microtask so mix-change re-runs reuse the live graph seamlessly
      queueMicrotask(() => {
        if (activeRefs > 0) return;
        detachUnlockListeners();
        stopAmbientChain();
        stopMusicLoop();
        ambientBuffer = null;
        void ctx?.close();
        ctx = undefined;
        mix = mixDefault;
      });
    }
  };
}

export function breakthroughSound(
  phase: "lightning" | "success" | "fail",
  majorIndex = 1,
  subStage = 0
) {
  const audio = ctx;
  const volume = volume16("cinema");
  if (!audio || !volume || audio.state === "closed") return;
  void audio.resume().catch(() => {});

  const start = audio.currentTime;
  const stoppables: Array<{ stop: () => void; disconnect: () => void }> = [];
  const cleanNodes: AudioNode[] = [];
  const tier = Math.max(1, Math.min(10, Math.round(majorIndex || 1)));
  const grandeur = 0.8 + tier * 0.045 + Math.min(3, subStage) * 0.04;

  const track = <T extends AudioNode>(node: T): T => {
    cleanNodes.push(node);
    return node;
  };

  const cleanup = () => {
    for (const s of stoppables) {
      try {
        s.stop();
      } catch {
        // already stopped
      }
      try {
        s.disconnect();
      } catch {
        // ignore
      }
    }
    for (const n of cleanNodes) {
      try {
        n.disconnect();
      } catch {
        // ignore
      }
    }
  };

  if (phase === "success") {
    // 1. Deep resonant Temple Bell / Dao Gong foundation
    const baseHz = tier >= 8 ? 110 : tier >= 5 ? 130.81 : 146.83;
    const gongPartials = [1, 2.01, 2.98, 4.18];
    gongPartials.forEach((ratio, idx) => {
      const osc = audio.createOscillator();
      const g = track(audio.createGain());
      osc.type = idx === 0 ? "triangle" : "sine";
      osc.frequency.setValueAtTime(baseHz * ratio, start);
      const amp = (volume * 0.14 * grandeur) / (idx * 1.15 + 1);
      const dur = Math.max(1.2, 3.2 - idx * 0.55);
      g.gain.setValueAtTime(0.0001, start);
      g.gain.linearRampToValueAtTime(amp, start + 0.035);
      g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
      osc.connect(g).connect(audio.destination);
      osc.start(start);
      osc.stop(start + dur + 0.05);
      stoppables.push(osc);
    });

    // 2. Pentatonic Guzheng / Celestial Chime ascending cascade tailored per realm
    const scales: Record<string, number[]> = {
      jade: [293.66, 329.63, 440, 587.33, 659.25, 880],
      fire: [329.63, 392, 493.88, 659.25, 783.99, 987.77],
      sword: [349.23, 440, 523.25, 698.46, 880, 1046.5],
      cosmic: [261.63, 329.63, 392, 523.25, 659.25, 783.99, 1046.5],
      immortal: [293.66, 369.99, 440, 587.33, 739.99, 880, 1174.66],
    };
    const scaleKey =
      tier <= 2
        ? "jade"
        : tier === 3 || tier === 7
          ? "fire"
          : tier === 4
            ? "sword"
            : tier >= 9
              ? "immortal"
              : "cosmic";
    const notes = scales[scaleKey];
    notes.forEach((freq, idx) => {
      const osc = audio.createOscillator();
      const shimmer = audio.createOscillator();
      const g = track(audio.createGain());
      const at = start + 0.08 + idx * 0.095;
      osc.type = tier === 4 ? "triangle" : "sine";
      osc.frequency.setValueAtTime(freq, at);
      shimmer.type = "sine";
      shimmer.frequency.setValueAtTime(freq * 2, at);
      const peak = volume * (0.095 + (idx / notes.length) * 0.04);
      g.gain.setValueAtTime(0.0001, at);
      g.gain.linearRampToValueAtTime(peak, at + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, at + 1.65);
      osc.connect(g);
      shimmer.connect(g);
      g.connect(audio.destination);
      osc.start(at);
      shimmer.start(at);
      osc.stop(at + 1.7);
      shimmer.stop(at + 1.7);
      stoppables.push(osc, shimmer);
    });

    // 3. Ethereal Rising Wind-Whoosh / Qi Burst Sweep
    const sweepLen = 1.65;
    const sweepBuf = audio.createBuffer(
      1,
      Math.floor(sweepLen * audio.sampleRate),
      audio.sampleRate
    );
    const sd = sweepBuf.getChannelData(0);
    let lp = 0;
    for (let i = 0; i < sd.length; i++) {
      const p = i / sd.length;
      lp += 0.08 * (Math.random() * 2 - 1 - lp);
      sd[i] = lp * Math.sin(p * Math.PI) * (0.75 + 0.25 * Math.sin(p * 34));
    }
    const sweepSrc = audio.createBufferSource();
    const sweepFilter = track(audio.createBiquadFilter());
    const sweepGain = track(audio.createGain());
    sweepSrc.buffer = sweepBuf;
    sweepFilter.type = "bandpass";
    sweepFilter.Q.value = 2.2;
    sweepFilter.frequency.setValueAtTime(280, start);
    sweepFilter.frequency.exponentialRampToValueAtTime(1950, start + 0.85);
    sweepFilter.frequency.exponentialRampToValueAtTime(520, start + sweepLen);
    sweepGain.gain.value = volume * 0.28 * grandeur;
    sweepSrc.connect(sweepFilter).connect(sweepGain).connect(audio.destination);
    sweepSrc.start(start);
    stoppables.push(sweepSrc);

    return cleanup;
  }

  if (phase === "lightning") {
    // Synchronized 5.4s Heavenly Lightning Tribulation score
    const totalDur = 5.4;
    const buf = audio.createBuffer(
      1,
      Math.floor(totalDur * audio.sampleRate),
      audio.sampleRate
    );
    const samples = buf.getChannelData(0);
    let bass = 0;
    let mid = 0;
    const strikes = [1.15, 2.15, 3.15, 3.96, 4.76];
    for (let i = 0; i < samples.length; i++) {
      const t = i / audio.sampleRate;
      const noise = Math.random() * 2 - 1;
      bass += 0.015 * (noise - bass);
      mid += 0.14 * (noise - mid);

      // Rolling ominous storm clouds base
      const cloudBed = bass * (0.65 + 0.45 * (t / totalDur)) * (0.75 + 0.25 * Math.sin(t * 2.4));

      // Volley cracks & climax thunderbolt boom
      let strikeSum = 0;
      for (let s = 0; s < strikes.length; s++) {
        const dt = t - strikes[s];
        if (dt >= 0 && dt < 1.35) {
          const isClimax = s === strikes.length - 1;
          const power = isClimax ? 1.55 : 0.72 + s * 0.12;
          const whip = noise * Math.exp(-dt * 34) * 0.68 * power;
          const crackle = mid * Math.exp(-dt * 11) * (0.55 + 0.45 * Math.sin(dt * 92)) * 0.42 * power;
          const rumble = bass * 3.1 * Math.exp(-dt * (isClimax ? 1.5 : 2.6)) * power;
          strikeSum += whip + crackle + rumble;
        }
      }
      samples[i] = Math.tanh((cloudBed + strikeSum) * 0.72);
    }

    const src = audio.createBufferSource();
    const g = track(audio.createGain());
    src.buffer = buf;
    g.gain.value = volume * Math.min(0.88, 0.58 * grandeur);
    src.connect(g).connect(audio.destination);
    src.start(start);
    stoppables.push(src);

    // Rising Dao tension drone building up to t=4.76s
    const drone = audio.createOscillator();
    const dg = track(audio.createGain());
    drone.type = "triangle";
    drone.frequency.setValueAtTime(72, start);
    drone.frequency.exponentialRampToValueAtTime(148 + tier * 6, start + 4.72);
    dg.gain.setValueAtTime(0.0001, start);
    dg.gain.linearRampToValueAtTime(volume * 0.11, start + 3.8);
    dg.gain.linearRampToValueAtTime(volume * 0.16, start + 4.74);
    dg.gain.exponentialRampToValueAtTime(0.0001, start + 5.35);
    drone.connect(dg).connect(audio.destination);
    drone.start(start);
    drone.stop(start + 5.38);
    stoppables.push(drone);

    return cleanup;
  }

  // FAIL (V14 Classic Tru Tiên Kiếm impale + enhanced thunder & glass shatter)
  const length = 1.45;
  const buffer = audio.createBuffer(
    1,
    Math.floor(length * audio.sampleRate),
    audio.sampleRate
  );
  const samples = buffer.getChannelData(0);
  let bass = 0;
  for (let index = 0; index < samples.length; index++) {
    const time = index / audio.sampleRate;
    const noise = Math.random() * 2 - 1;
    bass += 0.018 * (noise - bass);
    const impact = time - 0.22;
    const sweep =
      impact < 0 ? noise * time * 1.9 * Math.sin(time * 3100) : 0;
    const crack = impact >= 0 ? noise * Math.exp(-impact * 28) * 0.72 : 0;
    const glass =
      impact >= 0
        ? (0.28 * Math.sin(impact * 2680) +
            0.18 * Math.sin(impact * 4120) +
            0.22 * noise) *
          Math.exp(-impact * 6.2)
        : 0;
    const thunderTail =
      impact >= 0 ? 2.4 * bass * Math.exp(-impact * 2.2) : 0;
    samples[index] = Math.tanh(sweep + crack + glass + thunderTail);
  }
  const source = audio.createBufferSource();
  const gain = track(audio.createGain());
  gain.gain.value = volume * 0.76;
  source.buffer = buffer;
  source.connect(gain).connect(audio.destination);
  source.start(start);
  stoppables.push(source);
  return cleanup;
}

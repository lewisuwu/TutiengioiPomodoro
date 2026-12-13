"use client";
import {volume16} from "./sound16";

export interface SubtitleLine {
  /** Optional exact start time in seconds inside /daohuu.mp3 (if omitted, auto-divided evenly by audio duration) */
  startSec?: number;
  /** Fallback duration in ms if audio duration is unavailable */
  durationMs: number;
  original: string;
  translation: string;
}

export const DAOHUU_SUBTITLES: SubtitleLine[] = [
  {
    durationMs: 3600,
    original: "Đạo hữu xin dừng bước — Hữu duyên thiên lý năng tương ngộ.",
    translation: "Chào mừng đạo hữu bước qua Tiên Môn, tiến nhập Động Phủ tĩnh tu.",
  },
  {
    durationMs: 3800,
    original: "Tâm tĩnh tắc linh đài thanh, khí định tắc vạn pháp sinh.",
    translation: "Tâm tĩnh thì thần trí sáng suốt, giữ vững định lực ắt thành đại sự.",
  },
  {
    durationMs: 3800,
    original: "Nhất niệm đoạn hồng trần, nhất phiên tiến tiên lộ.",
    translation: "Gác lại tạp niệm thế gian, mỗi phiên bế quan là một bước gần hơn tới đại đạo.",
  },
  {
    durationMs: 4000,
    original: "Nguyện đạo hữu đạo tâm kiên định, sớm ngày đột phá phi thăng!",
    translation: "Chúc đạo hữu chuyên tâm học tập và làm việc thật hiệu quả hôm nay.",
  },
];

export interface BuiltInTrack {
  id: string;
  name: string;
  url: string;
  subtitle: string;
  translation: string;
}

export const DEFAULT_TRACKS: BuiltInTrack[] = [
  {
    id: "daohuu",
    name: "Đạo Hữu",
    url: "/daohuu.mp3",
    subtitle: DAOHUU_SUBTITLES[0].original,
    translation: DAOHUU_SUBTITLES[0].translation,
  },
];

export function getDefaultTrack(id: string): BuiltInTrack | undefined {
  return DEFAULT_TRACKS.find((t) => t.id === id);
}

export function extractYouTubeId(rawUrl: string): string | null {
  if (!rawUrl) return null;
  const trimmed = rawUrl.trim();
  const patterns = [
    /(?:youtube\.com\/watch\?.*v=)([a-zA-Z0-9_-]{11})/,
    /(?:youtu\.be\/)([a-zA-Z0-9_-]{11})/,
    /(?:youtube\.com\/embed\/)([a-zA-Z0-9_-]{11})/,
    /(?:youtube\.com\/shorts\/)([a-zA-Z0-9_-]{11})/,
    /(?:youtube\.com\/live\/)([a-zA-Z0-9_-]{11})/,
  ];
  for (const re of patterns) {
    const m = trimmed.match(re);
    if (m && m[1]) return m[1];
  }
  return null;
}

class XianxiaAudioEngine {
  private ctx: AudioContext | null = null;
  private ambientNode: AudioNode | null = null;
  private ambientGain: GainNode | null = null;
  private customAudio: HTMLAudioElement | null = null;
  private customAudioScale = 1;
  private currentAmbientKey = "";
  private volume = 0.6;

  private ensureContext(): AudioContext | null {
    if (typeof window === "undefined") return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  setVolume(vol: number) {
    this.volume = Math.max(0, Math.min(1, vol));
    if (this.ambientGain) {
      this.ambientGain.gain.value = this.volume * 0.28;
    }
    if (this.customAudio) {
      this.customAudio.volume = Math.max(0, Math.min(1, this.volume * this.customAudioScale));
    }
  }

  /** Synthesize a light, crystalline "ting" chime when another cultivator joins */
  playJoinTing() {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const notes = [
      { freq: 1318.51, start: 0, dur: 0.65, gain: 0.14 }, // E6
      { freq: 1975.53, start: 0.055, dur: 0.55, gain: 0.085 }, // B6 gentle overtone
    ];

    notes.forEach(({ freq, start, dur, gain }) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, now + start);

      g.gain.setValueAtTime(0.0001, now + start);
      g.gain.exponentialRampToValueAtTime(
        Math.max(0.001, gain * Math.max(0.45, this.volume)),
        now + start + 0.014
      );
      g.gain.exponentialRampToValueAtTime(0.0001, now + start + dur);

      osc.connect(g);
      g.connect(ctx.destination);
      osc.onended = () => {
        try {
          osc.disconnect();
          g.disconnect();
        } catch {
          // ignore
        }
      };
      osc.start(now + start);
      osc.stop(now + start + dur + 0.03);
    });
  }

  /** Synthesize a gentle, refined celestial boom + chime for Thiên Đạo Lewis pop-ups */
  playThienDaoBoom() {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const volScale = Math.max(0.14, Math.min(0.32, this.volume * 0.38));

    // 1. Soft warm low thump (150 Hz -> 32 Hz over 0.55s)
    const impactOsc = ctx.createOscillator();
    const impactGain = ctx.createGain();
    impactOsc.type = "triangle";
    impactOsc.frequency.setValueAtTime(150, now);
    impactOsc.frequency.exponentialRampToValueAtTime(32, now + 0.55);

    impactGain.gain.setValueAtTime(0.0001, now);
    impactGain.gain.exponentialRampToValueAtTime(0.18 * volScale, now + 0.015);
    impactGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.58);

    impactOsc.connect(impactGain);
    impactGain.connect(ctx.destination);
    impactOsc.onended = () => {
      try {
        impactOsc.disconnect();
        impactGain.disconnect();
      } catch {
        // ignore
      }
    };
    impactOsc.start(now);
    impactOsc.stop(now + 0.6);

    // 2. Subtle misty air sweep (0.65s) instead of harsh loud crack
    const bufLen = Math.floor(ctx.sampleRate * 0.65);
    const buffer = ctx.createBuffer(1, bufLen, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufLen; i++) {
      const env = Math.pow(1 - i / bufLen, 2.2);
      data[i] = (Math.random() * 2 - 1) * env;
    }

    const rumbleSrc = ctx.createBufferSource();
    rumbleSrc.buffer = buffer;
    const rumbleFilter = ctx.createBiquadFilter();
    rumbleFilter.type = "lowpass";
    rumbleFilter.frequency.value = 420;
    const rumbleGain = ctx.createGain();
    rumbleGain.gain.value = 0.14 * volScale;
    rumbleSrc.connect(rumbleFilter);
    rumbleFilter.connect(rumbleGain);
    rumbleGain.connect(ctx.destination);
    rumbleSrc.onended = () => {
      try {
        rumbleSrc.disconnect();
        rumbleFilter.disconnect();
        rumbleGain.disconnect();
      } catch {
        // ignore
      }
    };
    rumbleSrc.start(now);

    const crackSrc = ctx.createBufferSource();
    crackSrc.buffer = buffer;
    const crackFilter = ctx.createBiquadFilter();
    crackFilter.type = "bandpass";
    crackFilter.frequency.value = 960;
    crackFilter.Q.value = 0.85;
    const crackGain = ctx.createGain();
    crackGain.gain.setValueAtTime(0.095 * volScale, now);
    crackGain.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
    crackSrc.connect(crackFilter);
    crackFilter.connect(crackGain);
    crackGain.connect(ctx.destination);
    crackSrc.onended = () => {
      try {
        crackSrc.disconnect();
        crackFilter.disconnect();
        crackGain.disconnect();
      } catch {
        // ignore
      }
    };
    crackSrc.start(now);

    // 3. Soft resonant golden celestial bell chord
    const chord = [392.0, 587.33, 783.99, 1174.66];
    chord.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const start = now + idx * 0.045;
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, start);

      const peak = (0.095 * volScale) / (1 + idx * 0.25);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(peak, start + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 1.65);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.onended = () => {
        try {
          osc.disconnect();
          gain.disconnect();
        } catch {
          // ignore
        }
      };
      osc.start(start);
      osc.stop(start + 1.7);
    });
  }

  /** Synthesize a serene, noble jade-bell chime for customized Thiên Đạo Truyền Âm scrolls */
  playTruyenAmChime() {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const volScale = Math.max(0.14, Math.min(0.32, this.volume * 0.36));
    const notes = [
      { freq: 523.25, start: 0, dur: 1.35, gain: 0.14 }, // C5
      { freq: 659.25, start: 0.08, dur: 1.3, gain: 0.11 }, // E5
      { freq: 783.99, start: 0.16, dur: 1.4, gain: 0.12 }, // G5
      { freq: 1046.5, start: 0.24, dur: 1.5, gain: 0.09 }, // C6
    ];

    notes.forEach(({ freq, start, dur, gain }) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, now + start);

      g.gain.setValueAtTime(0.0001, now + start);
      g.gain.exponentialRampToValueAtTime(
        Math.max(0.001, gain * volScale),
        now + start + 0.022
      );
      g.gain.exponentialRampToValueAtTime(0.0001, now + start + dur);

      osc.connect(g);
      g.connect(ctx.destination);
      osc.onended = () => {
        try {
          osc.disconnect();
          g.disconnect();
        } catch {
          // ignore
        }
      };
      osc.start(now + start);
      osc.stop(now + start + dur + 0.04);
    });
  }

  /** Synthesize a resonant monastery singing-bowl / temple bell chime */
  playBell(type: "complete" | "breakthrough" | "start" = "complete") {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    if(!volume16("bell"))return;
    const freqs =
      type === "breakthrough"
        ? [261.63, 392.0, 523.25, 659.25]
        : type === "start"
        ? [329.63, 659.25]
        : [220, 440, 660.5];

    freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(f, now + idx * 0.06);

      const peak =
        volume16("bell")*(type === "breakthrough" ? 0.18 : 0.15) * Math.max(0.25, this.volume) / (idx + 1);
      gain.gain.setValueAtTime(0.0001, now + idx * 0.06);
      gain.gain.exponentialRampToValueAtTime(peak, now + idx * 0.06 + 0.03);
      gain.gain.exponentialRampToValueAtTime(
        0.0001,
        now + idx * 0.06 + (type === "start" ? 1.4 : 3.2)
      );

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.onended = () => {
        try {
          osc.disconnect();
          gain.disconnect();
        } catch {
          // ignore
        }
      };
      osc.start(now + idx * 0.06);
      osc.stop(now + idx * 0.06 + (type === "start" ? 1.5 : 3.4));
    });
  }

  /** Synthesize a dramatic multi-stage Heavenly Tribulation thunderclap & high-voltage electric crack */
  playThunder(intense = false) {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const vol = Math.max(0.28, Math.min(0.85, this.volume));
    const dur = intense ? 2.8 : 1.9;

    // Helper: spawn a crisp high-voltage lightning whip-crack + low boom at offsetSec
    const fireStrike = (offsetSec: number, gainScale: number, boomFreq: number) => {
      const t0 = now + offsetSec;

      // 1. High-voltage plasma crackle (bandpass white noise snap)
      const crackDur = 0.24;
      const crackBuf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * crackDur), ctx.sampleRate);
      const cData = crackBuf.getChannelData(0);
      for (let i = 0; i < cData.length; i++) {
        const p = i / cData.length;
        const jitter = p < 0.12 ? 1.0 : Math.pow(1 - p, 2.4) * (0.65 + 0.35 * Math.sin(p * 110));
        cData[i] = (Math.random() * 2 - 1) * jitter;
      }
      const crackSrc = ctx.createBufferSource();
      crackSrc.buffer = crackBuf;
      const bp = ctx.createBiquadFilter();
      bp.type = "bandpass";
      bp.frequency.setValueAtTime(2400, t0);
      bp.frequency.exponentialRampToValueAtTime(680, t0 + crackDur);
      bp.Q.value = 1.1;
      const cGain = ctx.createGain();
      cGain.gain.setValueAtTime(0.32 * gainScale * vol, t0);
      cGain.gain.exponentialRampToValueAtTime(0.001, t0 + crackDur);
      crackSrc.connect(bp);
      bp.connect(cGain);
      cGain.connect(ctx.destination);
      crackSrc.start(t0);

      // 2. Sub-bass thunder shockwave drop
      const osc = ctx.createOscillator();
      const oGain = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(boomFreq, t0);
      osc.frequency.exponentialRampToValueAtTime(26, t0 + 0.65);
      oGain.gain.setValueAtTime(0.001, t0);
      oGain.gain.exponentialRampToValueAtTime(0.38 * gainScale * vol, t0 + 0.025);
      oGain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.72);
      osc.connect(oGain);
      oGain.connect(ctx.destination);
      osc.start(t0);
      osc.stop(t0 + 0.75);
    };

    // Rolling dark thundercloud rumble bed across the entire tribulation buildup
    const bufferSize = Math.floor(ctx.sampleRate * dur);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      data[i] = (lastOut + 0.075 * white) / 1.075;
      lastOut = data[i];
      const p = i / bufferSize;
      const swell = p < 0.55 ? 0.55 + p * 0.9 : Math.pow(1 - (p - 0.55) / 0.45, 1.35);
      data[i] *= swell * 3.8;
    }
    const rumbleSrc = ctx.createBufferSource();
    rumbleSrc.buffer = buffer;
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.setValueAtTime(intense ? 340 : 260, now);
    lp.frequency.linearRampToValueAtTime(intense ? 560 : 340, now + 1.5);
    lp.frequency.exponentialRampToValueAtTime(160, now + dur);
    const rGain = ctx.createGain();
    rGain.gain.setValueAtTime((intense ? 0.46 : 0.34) * vol, now);
    rumbleSrc.connect(lp);
    lp.connect(rGain);
    rGain.connect(ctx.destination);
    rumbleSrc.start(now);

    // Synchronized 3-Act lightning cracks matching BreakthroughVfxCanvas (0.04s, 0.72s, 1.48s Mega-Strike!)
    fireStrike(0.04, 0.72, 86);
    if (intense) {
      fireStrike(0.72, 0.92, 98);
      fireStrike(1.48, 1.35, 118);
    }
  }

  /** Synthesize Per-Realm 3.6s Mythic Ascension Audio (Qi/Wing Sweep + Temple Gong + Cascading Pentatonic Chimes) */
  playSwordAscension(majorIndex = 10) {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const vol = Math.max(0.24, Math.min(0.68, this.volume * 0.68));
    const realmIdx = Math.max(1, Math.min(10, Math.round(majorIndex || 10)));

    // 1. Deep Sovereign Bronze Temple Gong foundation (resonates across the 3.6s cutscene)
    const gongRoot = [146.83, 164.81, 130.81, 146.83, 130.81, 138.59, 146.83, 130.81, 110.0, 130.81][realmIdx - 1];
    [1, 1.5, 2.02].forEach((mult, i) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = i === 0 ? "sine" : "triangle";
      osc.frequency.setValueAtTime(gongRoot * mult, now + 0.04);
      osc.frequency.exponentialRampToValueAtTime(gongRoot * mult * 0.985, now + 3.6);
      const peak = (i === 0 ? 0.2 : 0.065) * vol;
      g.gain.setValueAtTime(0.0001, now + 0.04);
      g.gain.exponentialRampToValueAtTime(peak, now + 0.14);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 3.8);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(now + 0.04);
      osc.stop(now + 3.9);
    });

    // 2. Majestic Dragon-Soar / Phoenix-Wingspread Wind & Sword-Qi Sweep (0 -> 0.85s)
    const sweepLen = Math.floor(ctx.sampleRate * 0.9);
    const sweepBuf = ctx.createBuffer(1, sweepLen, ctx.sampleRate);
    const sData = sweepBuf.getChannelData(0);
    for (let i = 0; i < sweepLen; i++) {
      const p = i / sweepLen;
      const env = Math.sin(p * Math.PI) * Math.pow(1 - p, 0.55);
      sData[i] = (Math.random() * 2 - 1) * env;
    }
    const sweepSrc = ctx.createBufferSource();
    sweepSrc.buffer = sweepBuf;
    const sweepFilter = ctx.createBiquadFilter();
    sweepFilter.type = "bandpass";
    sweepFilter.Q.value = realmIdx === 4 || realmIdx === 9 ? 4.2 : 2.4;
    sweepFilter.frequency.setValueAtTime(380, now);
    sweepFilter.frequency.exponentialRampToValueAtTime(realmIdx === 4 || realmIdx === 9 ? 4600 : 3200, now + 0.36);
    sweepFilter.frequency.exponentialRampToValueAtTime(920, now + 0.88);
    const sweepGain = ctx.createGain();
    sweepGain.gain.value = 0.3 * vol;
    sweepSrc.connect(sweepFilter);
    sweepFilter.connect(sweepGain);
    sweepGain.connect(ctx.destination);
    sweepSrc.start(now);

    // 3. Shimmering Crystalline / Feather Sparkle Pings (at t = 0.28s)
    const impact = now + 0.28;
    const pitchMult = 0.88 + (realmIdx - 1) * 0.032;
    const crystalFreqs = [1760, 2349, 2793, 3520, 4186, 3135, 2637, 3951];
    crystalFreqs.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      const st = impact + idx * 0.035;
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq * pitchMult, st);
      g.gain.setValueAtTime(0.0001, st);
      g.gain.exponentialRampToValueAtTime((0.072 * vol) / (1 + idx * 0.14), st + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, st + 0.55 + (idx % 3) * 0.16);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(st);
      osc.stop(st + 0.9);
    });

    // 4. Grand 3.5-Second Cascading Xianxia Pentatonic Guzheng & Temple Bell Arpeggio per Realm!
    const realmChords: Record<number, number[]> = {
      1: [293.66, 329.63, 440.0, 587.33, 659.25, 880.0, 1174.66], // D pentatonic (Thanh Long)
      2: [329.63, 392.0, 493.88, 659.25, 783.99, 987.77, 1318.51], // E pentatonic (Bạch Hạc)
      3: [220.0, 329.63, 440.0, 554.37, 659.25, 880.0, 1108.73], // A Radiant Phoenix Alchemy
      4: [246.94, 369.99, 493.88, 587.33, 739.99, 1174.66, 1479.98], // B Sword Choir
      5: [196.0, 293.66, 392.0, 493.88, 587.33, 783.99, 1174.66], // G Taiji Sovereign
      6: [277.18, 369.99, 493.88, 622.25, 739.99, 1108.73, 1479.98], // Prismatic Void
      7: [233.08, 349.23, 466.16, 587.33, 698.46, 932.33, 1174.66], // Sun-Moon Dual Harmony
      8: [261.63, 392.0, 493.88, 587.33, 783.99, 1174.66, 1567.98], // Cosmic Star River
      9: [220.0, 329.63, 493.88, 659.25, 880.0, 1318.51, 1760.0], // Nine-Heavens Thunder Sovereign
      10: [261.63, 392.0, 523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98], // Grand Immortal Coronation
    };
    const chord = realmChords[realmIdx] || realmChords[10];
    chord.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      const st = now + 0.42 + idx * 0.14;
      osc.type = "sine";
      osc.frequency.setValueAtTime(f, st);
      const peak = (0.14 * vol) / (1 + idx * 0.2);
      g.gain.setValueAtTime(0.0001, st);
      g.gain.exponentialRampToValueAtTime(peak, st + 0.035);
      g.gain.exponentialRampToValueAtTime(0.0001, st + 2.85);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(st);
      osc.stop(st + 3.0);
    });

    // 5. Second gentle celestial bloom chord at t = 1.85s (echoes Dragon/Phoenix climax!)
    const bloomNotes = [chord[2], chord[4], chord[chord.length - 1]];
    bloomNotes.forEach((f, i) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      const st = now + 1.85 + i * 0.11;
      osc.type = "sine";
      osc.frequency.setValueAtTime(f, st);
      g.gain.setValueAtTime(0.0001, st);
      g.gain.exponentialRampToValueAtTime(0.085 * vol, st + 0.08);
      g.gain.exponentialRampToValueAtTime(0.0001, st + 2.1);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(st);
      osc.stop(st + 2.2);
    });
  }

  /** Synthesize Plunging Judgment Sword + Full-Screen Glass Shatter + Crimson Thunder for Fail */
  playSwordShatterFail() {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const vol = Math.max(0.24, Math.min(0.68, this.volume * 0.68));

    // 1. High-velocity whistling downward sword plunge (0 -> 0.22s)
    const whooshOsc = ctx.createOscillator();
    const whooshGain = ctx.createGain();
    whooshOsc.type = "sawtooth";
    whooshOsc.frequency.setValueAtTime(1450, now);
    whooshOsc.frequency.exponentialRampToValueAtTime(180, now + 0.22);
    const whooshFilter = ctx.createBiquadFilter();
    whooshFilter.type = "bandpass";
    whooshFilter.frequency.setValueAtTime(1200, now);
    whooshFilter.Q.value = 1.8;
    whooshGain.gain.setValueAtTime(0.0001, now);
    whooshGain.gain.exponentialRampToValueAtTime(0.18 * vol, now + 0.14);
    whooshGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);
    whooshOsc.connect(whooshFilter);
    whooshFilter.connect(whooshGain);
    whooshGain.connect(ctx.destination);
    whooshOsc.start(now);
    whooshOsc.stop(now + 0.25);

    const impact = now + 0.22;

    // 2. Heavy sub-bass sword impale boom (at t = 0.22s)
    const boomOsc = ctx.createOscillator();
    const boomGain = ctx.createGain();
    boomOsc.type = "triangle";
    boomOsc.frequency.setValueAtTime(160, impact);
    boomOsc.frequency.exponentialRampToValueAtTime(28, impact + 0.62);
    boomGain.gain.setValueAtTime(0.0001, impact);
    boomGain.gain.exponentialRampToValueAtTime(0.42 * vol, impact + 0.012);
    boomGain.gain.exponentialRampToValueAtTime(0.0001, impact + 0.68);
    boomOsc.connect(boomGain);
    boomGain.connect(ctx.destination);
    boomOsc.start(impact);
    boomOsc.stop(impact + 0.72);

    // 3. Crisp multi-shard Glass Shatter burst (filtered brittle crackle + 14 staggered high glass tinkles)
    const crackLen = Math.floor(ctx.sampleRate * 0.55);
    const crackBuf = ctx.createBuffer(1, crackLen, ctx.sampleRate);
    const cData = crackBuf.getChannelData(0);
    for (let i = 0; i < crackLen; i++) {
      const p = i / crackLen;
      const spike = Math.random() < 0.18 ? 1.8 : 0.7;
      cData[i] = (Math.random() * 2 - 1) * Math.pow(1 - p, 2.4) * spike;
    }
    const crackSrc = ctx.createBufferSource();
    crackSrc.buffer = crackBuf;
    const hp = ctx.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.value = 2600;
    const crackGain = ctx.createGain();
    crackGain.gain.value = 0.36 * vol;
    crackSrc.connect(hp);
    hp.connect(crackGain);
    crackGain.connect(ctx.destination);
    crackSrc.start(impact);

    for (let i = 0; i < 14; i++) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      const st = impact + i * 0.024 + Math.random() * 0.018;
      const freq = 2400 + Math.random() * 3800;
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, st);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.92, st + 0.14);
      g.gain.setValueAtTime(0.0001, st);
      g.gain.exponentialRampToValueAtTime(0.068 * vol * (1 - i * 0.045), st + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, st + 0.12 + Math.random() * 0.16);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(st);
      osc.stop(st + 0.32);
    }

    // 4. Deep ominous thunder rumble trailing behind
    const rumbleLen = Math.floor(ctx.sampleRate * 1.85);
    const rumbleBuf = ctx.createBuffer(1, rumbleLen, ctx.sampleRate);
    const rData = rumbleBuf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < rumbleLen; i++) {
      const w = Math.random() * 2 - 1;
      rData[i] = (last + 0.07 * w) / 1.07;
      last = rData[i];
      rData[i] *= Math.pow(1 - i / rumbleLen, 1.45) * 3.2;
    }
    const rSrc = ctx.createBufferSource();
    rSrc.buffer = rumbleBuf;
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 340;
    const rGain = ctx.createGain();
    rGain.gain.value = 0.34 * vol;
    rSrc.connect(lp);
    lp.connect(rGain);
    rGain.connect(ctx.destination);
    rSrc.start(impact + 0.04);
  }

  /** Start or stop built-in Web Audio ambient rain/wind, default /daohuu.mp3, OR custom audio URL/file */
  setAmbient(mode: string, customUrl?: string) {
    const key = `${mode}|${customUrl || ""}`;
    if (
      mode &&
      mode !== "silent" &&
      key === this.currentAmbientKey &&
      (this.ambientNode || this.customAudio)
    ) {
      return;
    }

    this.stopAmbient();
    if (!mode || mode === "silent") return;

    const builtIn = getDefaultTrack(mode);
    const resolvedUrl = builtIn ? builtIn.url : customUrl;

    if (mode !== "rain" && mode !== "wind") {
      if (!resolvedUrl || typeof window === "undefined") return;
      // YouTube links are played by the embedded YouTube iframe player
      if (extractYouTubeId(resolvedUrl)) return;
      const isDaoHuu =
        mode === "daohuu" || resolvedUrl.toLowerCase().includes("daohuu.mp3");
      this.customAudioScale = isDaoHuu ? 0.56 : 1;
      const audio = new Audio(resolvedUrl);
      audio.loop = true;
      audio.volume = Math.max(0, Math.min(1, this.volume * this.customAudioScale));
      audio.play().catch(() => {});
      this.customAudio = audio;
      this.currentAmbientKey = key;
      return;
    }

    const ctx = this.ensureContext();
    if (!ctx) return;

    const bufferSize = ctx.sampleRate * 3;
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let lastOut = 0;

    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      data[i] = (lastOut + 0.04 * white) / 1.04;
      lastOut = data[i];
      data[i] *= 2.4;
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;

    const filter = ctx.createBiquadFilter();
    if (mode === "rain") {
      filter.type = "bandpass";
      filter.frequency.value = 900;
      filter.Q.value = 0.6;
    } else {
      filter.type = "lowpass";
      filter.frequency.value = 340;
      filter.Q.value = 1.2;
    }

    const gain = ctx.createGain();
    gain.gain.value = (mode === "rain" ? 0.22 : 0.28) * this.volume;

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    noise.start();

    this.ambientNode = noise;
    this.ambientGain = gain;
    this.currentAmbientKey = key;
  }

  stopAmbient() {
    this.currentAmbientKey = "";
    this.customAudioScale = 1;
    if (this.ambientNode) {
      try {
        (this.ambientNode as AudioBufferSourceNode).stop();
      } catch {
        // ignore
      }
      this.ambientNode.disconnect();
      this.ambientNode = null;
    }
    if (this.ambientGain) {
      this.ambientGain.disconnect();
      this.ambientGain = null;
    }
    if (this.customAudio) {
      try {
        this.customAudio.pause();
        this.customAudio.src = "";
      } catch {
        // ignore
      }
      this.customAudio = null;
    }
  }
}

export const audioEngine = new XianxiaAudioEngine();

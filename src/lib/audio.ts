"use client";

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
      this.customAudio.volume = this.volume;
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

  /** Synthesize a resonant monastery singing-bowl / temple bell chime */
  playBell(type: "complete" | "breakthrough" | "start" = "complete") {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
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
        (type === "breakthrough" ? 0.18 : 0.15) * Math.max(0.25, this.volume) / (idx + 1);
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

  /** Synthesize a dramatic low thunder crack & rumble for breakthrough lightning */
  playThunder(intense = false) {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const dur = intense ? 2.4 : 1.5;
    const bufferSize = Math.floor(ctx.sampleRate * dur);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let lastOut = 0;

    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      data[i] = (lastOut + 0.08 * white) / 1.08;
      lastOut = data[i];
      const env = Math.pow(1 - i / bufferSize, intense ? 1.3 : 1.8);
      data[i] *= env * 3.5;
    }

    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = intense ? 420 : 280;

    const gain = ctx.createGain();
    gain.gain.value = (intense ? 0.55 : 0.38) * Math.max(0.3, this.volume);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start();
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
      const audio = new Audio(resolvedUrl);
      audio.loop = true;
      audio.volume = this.volume;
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

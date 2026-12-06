"use client";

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
    subtitle: "Đạo hữu hữu duyên — Tĩnh tâm nhập Động Phủ",
    translation:
      "Chào mừng đạo hữu bước qua Tiên Môn. Nguyện giữ vững đạo tâm, dứt bỏ tạp niệm, từng phiên bế quan tích lũy Linh Khí hướng tới đại đạo trường sinh.",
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
      osc.start(now + idx * 0.06);
      osc.stop(now + idx * 0.06 + (type === "start" ? 1.5 : 3.4));
    });
  }

  /** Start or stop built-in Web Audio ambient rain/wind, default /daohuu.mp3, OR custom audio URL/file */
  setAmbient(mode: string, customUrl?: string) {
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
  }

  stopAmbient() {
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

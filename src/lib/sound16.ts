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
export function audio16(p: Mix) {
  mix = p;
  let beat = 0,
    timer = 0,
    started = false;
  const start = () => {
    if (started || !window.AudioContext || p.mute) return;
    started = true;
    const c = (ctx = new AudioContext());
    void c.resume().catch(() => {});
    if (p.land !== "off" && p.ambient) {
      const b = c.createBuffer(1, c.sampleRate * 5, c.sampleRate),
        data = b.getChannelData(0);
      let previous = 0;
      for (let i = 0; i < data.length; i++) {
        previous = 0.88 * previous + (Math.random() - 0.5) * 0.12;
        data[i] = previous;
      }
      const src = c.createBufferSource(),
        g = c.createGain(),
        filter = c.createBiquadFilter();
      src.buffer = b;
      src.loop = true;
      filter.type = "bandpass";
      filter.frequency.value =
        (
          { rain: 1450, wind: 260, stream: 840, bamboo: 490 } as Record<
            string,
            number
          >
        )[p.land] || 350;
      g.gain.value = volume16("ambient") * 0.8;
      src.connect(filter).connect(g).connect(c.destination);
      src.start();
    }
    if (p.music || p.land === "bamboo" || p.land === "stream")
      timer = window.setInterval(() => {
        if (document.hidden) return;
        const f = [
          293.66, 440, 493.88, 587.33, 0, 659.25, 587.33, 440, 392, 293.66, 0,
          220, 293.66, 392, 440, 0,
        ][beat++ % 16];
        if (f) {
          tone16("music", f, 2.8);
          tone16("music", f * 2, 0.42);
          if (beat % 4 === 1) tone16("music", f / 2, 4);
        }
        if (p.land === "bamboo" || p.land === "stream") {
          const osc = c.createOscillator(),
            g = c.createGain();
          osc.connect(g).connect(c.destination);
          const t = c.currentTime;
          osc.frequency.value =
            p.land === "bamboo" ? 310 : 760 + Math.random() * 350;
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
  };
  if (navigator.userActivation?.hasBeenActive) start();
  window.addEventListener("pointerdown", start);
  window.addEventListener("keydown", start);
  return () => {
    window.removeEventListener("pointerdown", start);
    window.removeEventListener("keydown", start);
    clearInterval(timer);
    void ctx?.close();
    ctx = undefined;
    mix = mixDefault;
  };
}

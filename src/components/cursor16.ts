type Frame = { url: string; point: number };
type Asset = { image: HTMLImageElement; ready: boolean; decoded: Promise<void> };
const cache = new Map<string, Asset>();
const listeners = new Set<() => void>();
let status = "";
export const cursorStatus = {
  read: () => status,
  empty: () => "",
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
  },
  set(message: string) {
    if (status === message) return;
    status = message;
    listeners.forEach(listener => listener());
  },
};
export function framesFor(art: string, size: string): Frame[] {
  const px = size === "48" ? 48 : size === "80" ? 80 : 64;
  return [0, 1, 2, 3].map(i => ({
    url: `/cursors/${Number(art.slice(5))}-${px}-${i}.png`,
    point: px / 2,
  }));
}
async function embedded(frame: Frame) {
  const match = /^\/cursors\/(\d+)-(48|64|80)-([0-3])\.png$/.exec(frame.url);
  if (!match || Number(match[1]) >= 27) throw Error("Mã mẫu không hợp lệ");
  const [, id, size, index] = match;
  const table = size === "64"
    ? (await import("./companionCursorFrames")).companionCursorFrames
    : (await import("./cursorSizesV15"))[size === "48" ? "smallCursorFrames" : "largeCursorFrames"];
  const url = table[Number(id)][Number(index)].match(/data:image\/png;base64,[A-Za-z0-9+/=]+/)?.[0];
  if (!url) throw Error("Thiếu khung hình nhúng");
  return url;
}

function load(frame: Frame, retry = false, priority: "high" | "low" = "low"): Asset {
  const cached = cache.get(frame.url);
  if (cached) return cached;
  const image = new Image();
  image.fetchPriority = priority;
  image.src = frame.url + (retry ? "?retry=1" : "");
  const asset: Asset = { image, ready: false, decoded: Promise.resolve() };
  cache.set(frame.url, asset);
  async function decode() {
    await image.decode();
    if (image.naturalWidth !== frame.point * 2 || image.naturalHeight !== frame.point * 2) {
      throw new Error("Kích thước PNG không đúng");
    }
    asset.ready = true;
  }
  asset.decoded = decode().catch(async () => {
    if (priority === "high") console.warn("Đang dùng ảnh nhúng thay PNG lỗi", frame.url);
    image.src = await embedded(frame);
    await decode();
  }).catch(error => {
    if (cache.get(frame.url) === asset) cache.delete(frame.url);
    throw error;
  });
  void asset.decoded.catch(() => {});
  return asset;
}
export function warm(art: string, size: string) {
  return load(framesFor(art, size)[0]);
}
let preloadVersion = 0;
export function preloadGallery(arts: string[], size: string) {
  const version = ++preloadVersion;
  let index = 0;
  function next() {
    if (version !== preloadVersion || document.hidden || index >= arts.length) return;
    const asset = warm(arts[index++], size);
    void asset.decoded.catch(() => {}).then(() => {
      if (typeof requestIdleCallback === "function") requestIdleCallback(next);
      else requestAnimationFrame(next);
    });
  }
  if (typeof requestIdleCallback === "function") requestIdleCallback(next);
  else requestAnimationFrame(next);
}
let revision = 0;
let active: { owner: string; art: string; size: string; frames: Frame[]; fx: string } | undefined;
let listening = false;
let bounceTimers: number[] = [];
const FX_POOL_SIZE = 8;
let fxPool: HTMLElement[] = [];
let fxCursor = 0;

function clearBounceTimers() {
  for (const id of bounceTimers) window.clearTimeout(id);
  bounceTimers = [];
}

function setRootCursor(src: string, point: number) {
  const root = document.documentElement;
  root.style.setProperty("--pal-cursor", `url("${src}") ${point} ${point}`);
}

function getFxHost(): HTMLElement {
  const openDialogs = document.querySelectorAll<HTMLDialogElement>("dialog[open]");
  if (openDialogs.length > 0) {
    return openDialogs[openDialogs.length - 1];
  }
  return document.body;
}

function spawnClickFx(x: number, y: number, symbol: string, point: number) {
  if (!symbol || symbol === "off") return;
  if (fxPool.length < FX_POOL_SIZE) {
    const el = document.createElement("i");
    el.className = "pal-click-fx";
    el.setAttribute("aria-hidden", "true");
    el.hidden = true;
    fxPool.push(el);
  }
  const particle = fxPool[fxCursor++ % fxPool.length];
  const host = getFxHost();
  if (particle.parentElement !== host) {
    host.appendChild(particle);
  }
  particle.textContent = symbol;
  particle.hidden = false;
  particle.style.left = `${x + Math.round(point * 0.35)}px`;
  particle.style.top = `${y - Math.round(point * 0.45)}px`;
  particle.getAnimations().forEach(a => a.cancel());
  const anim = particle.animate(
    [
      { opacity: 0, transform: "translate3d(-50%, 6px, 0) scale(0.55)" },
      { opacity: 1, transform: "translate3d(-50%, -6px, 0) scale(1.06)", offset: 0.24 },
      { opacity: 0, transform: "translate3d(-50%, -28px, 0) scale(1.16)" },
    ],
    { duration: 360, easing: "ease-out" },
  );
  anim.onfinish = () => {
    particle.hidden = true;
  };
  anim.oncancel = () => {
    particle.hidden = true;
  };
}

function effect(event: PointerEvent) {
  if (
    !active ||
    event.pointerType !== "mouse" ||
    event.button !== 0 ||
    document.documentElement.dataset.motion === "off" ||
    matchMedia("(prefers-reduced-motion:reduce)").matches
  ) {
    return;
  }

  const current = active;
  const { frames, fx } = current;
  const point = frames[0].point;

  // Decorative floating heart/symbol decoupled from interaction & cursor tracking.
  if (fx !== "off") {
    spawnClickFx(event.clientX, event.clientY, fx, point);
  }

  // Native CSS cursor bounce using pre-decoded frames (same hotspot, zero drift, zero lag).
  const f1 = cache.get(frames[1].url);
  const f2 = cache.get(frames[2].url);
  const f3 = cache.get(frames[3].url);
  const f0 = cache.get(frames[0].url);
  if (!f0?.ready || !f1?.ready) return;

  const ticket = revision;
  clearBounceTimers();
  setRootCursor(f1.image.src, point);

  if (f2?.ready) {
    bounceTimers.push(window.setTimeout(() => {
      if (ticket !== revision || active !== current) return;
      setRootCursor(f2.image.src, point);
    }, 55));
  }
  if (f3?.ready) {
    bounceTimers.push(window.setTimeout(() => {
      if (ticket !== revision || active !== current) return;
      setRootCursor(f3.image.src, point);
    }, 113));
  }
  bounceTimers.push(window.setTimeout(() => {
    if (ticket !== revision || active !== current) return;
    setRootCursor(f0.image.src, point);
  }, 178));
}

function attachClickEffects() {
  if (listening) return;
  window.addEventListener("pointerdown", effect, { passive: true, capture: true });
  listening = true;
}

export function clearCursor() {
  revision++;
  preloadVersion++;
  active = undefined;
  clearBounceTimers();
  if (listening) {
    window.removeEventListener("pointerdown", effect, true);
    listening = false;
  }
  for (const el of fxPool) {
    el.getAnimations().forEach(a => a.cancel());
    el.remove();
  }
  fxPool = [];
  fxCursor = 0;
  const root = document.documentElement;
  root.classList.remove("pal-cursor");
  root.style.removeProperty("--pal-cursor");
  root.style.removeProperty("--pal-size");
  cursorStatus.set("");
}

export function appliedArt(owner: string) {
  if (active?.owner !== owner) return "";
  return active.art;
}

export function selectCursor(owner: string, art: string, size: string, fx: string) {
  if (!matchMedia("(hover:hover) and (pointer:fine)").matches) {
    clearCursor();
    cursorStatus.set("Đã lưu mẫu. Cần chuột hỗ trợ di con trỏ để hiển thị.");
    return;
  }
  const normalizedSize = size === "48" ? "48" : size === "80" ? "80" : "64";
  if (active && active.owner !== owner) clearCursor();

  // Short-circuit if the exact same companion cursor is already active and ready.
  if (
    active &&
    active.owner === owner &&
    active.art === art &&
    active.size === normalizedSize
  ) {
    active.fx = fx;
    const f0 = cache.get(active.frames[0].url);
    if (f0?.ready) {
      document.documentElement.classList.add("pal-cursor");
      setRootCursor(f0.image.src, active.frames[0].point);
      attachClickEffects();
      cursorStatus.set("");
      return;
    }
  }

  const ticket = ++revision;
  clearBounceTimers();
  const frames = framesFor(art, normalizedSize);
  const root = document.documentElement;

  function apply(asset: Asset) {
    if (ticket !== revision) return;
    const point = frames[0].point;
    setRootCursor(asset.image.src, point);
    root.style.setProperty("--pal-size", `${point * 2}px`);
    root.classList.add("pal-cursor");
    active = { owner, art, size: normalizedSize, frames, fx };
    window.dispatchEvent(new CustomEvent("cursor-applied", { detail: { owner, art, size: normalizedSize } }));
    attachClickEffects();
    cursorStatus.set("");
    for (const frame of frames.slice(1)) load(frame);
  }

  const asset = load(frames[0], false, "high");
  if (asset.ready) {
    apply(asset);
    return;
  }
  cursorStatus.set("Đang tải mẫu con trỏ…");
  void asset.decoded.then(() => apply(asset)).catch(() => {
    if (ticket !== revision) return;
    const retry = load(frames[0], true, "high");
    void retry.decoded.then(() => apply(retry)).catch(error => {
      if (ticket !== revision) return;
      console.warn("Cursor PNG:", frames[0].url, error);
      cursorStatus.set(active
        ? "Mẫu chưa tải được. Đang giữ con trỏ trước đó. Nhấn mẫu để thử lại."
        : "Mẫu chưa tải được. Đang dùng chuột hệ thống. Nhấn mẫu để thử lại.");
    });
  });
}

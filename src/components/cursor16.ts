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
let active: {owner: string; frames: Frame[]; fx: string} | undefined;
let effects: HTMLDivElement | undefined;
let sprite: HTMLImageElement | undefined;
let heart: HTMLElement | undefined;
let animation: Animation | undefined;
let raf = 0;
let pointerX = -200;
let pointerY = -200;
function moveSprite(event: PointerEvent) {
  if (event.pointerType !== "mouse" || !effects) return;
  pointerX = event.clientX;
  pointerY = event.clientY;
  const point = active?.frames[0].point ?? 0;
  effects.style.transform = `translate3d(${pointerX - point}px,${pointerY - point}px,0)`;
}
function effect(event: PointerEvent) {
  if (!active || event.pointerType !== "mouse" || event.button !== 0 ||
      document.documentElement.dataset.motion === "off" ||
      matchMedia("(prefers-reduced-motion:reduce)").matches) return;
  const {frames, fx} = active;
  const asset = cache.get(frames[1].url);
  if (!asset?.ready && fx === "off") return;
  if (!effects || !sprite || !heart) return;
  const point = frames[0].point;
  effects.style.transform = `translate3d(${event.clientX - point}px,${event.clientY - point}px,0)`;
  animation?.cancel();
  cancelAnimationFrame(raf);
  sprite.hidden = false;
  if (asset?.ready) sprite.src = asset.image.src;
  heart.hidden = fx === "off";
  heart.textContent = fx;
  const start = performance.now();
  let last = 1;
  const step = (now: number) => {
    const elapsed = now - start;
    const frame = elapsed < 55 ? 1 : elapsed < 113 ? 2 : elapsed < 178 ? 3 : 0;
    if (frame !== last && sprite) {
      const image = cache.get(frames[frame].url);
      if (image?.ready) sprite.src = image.image.src;
      last = frame;
    }
    if (frame) raf = requestAnimationFrame(step);
    else if (sprite) {
      const idle = cache.get(frames[0].url);
      if (idle?.ready) sprite.src = idle.image.src;
    }
  };
  raf = requestAnimationFrame(step);
  animation = sprite.animate(
    [
      {transform:"translateY(0) scale(1)"},
      {transform:"translateY(5px) scale(.9)",offset:.28},
      {transform:"translateY(-3px) scale(1.06)",offset:.62},
      {transform:"translateY(0) scale(1)"},
    ],
    {duration:240,easing:"cubic-bezier(.2,.8,.25,1)"}
  );
  if (fx !== "off") heart.animate(
    [{opacity:0,transform:"translateY(5px) scale(.55)"},{opacity:1,offset:.22},{opacity:0,transform:"translateY(-24px) scale(1.18)"}],
    {duration:360,easing:"ease-out"}
  );
}
function mountEffects() {
  if (effects) return;
  effects = document.createElement("div");
  effects.className = "cursor-feedback cursor-feedback-live";
  effects.setAttribute("aria-hidden", "true");
  sprite = document.createElement("img");
  sprite.alt = "";
  heart = document.createElement("i");
  effects.append(sprite, heart);
  document.body.append(effects);
  window.addEventListener("pointermove", moveSprite, {passive: true, capture: true});
  window.addEventListener("pointerdown", effect, {passive: true, capture: true});
}
export function clearCursor() {
  revision++;
  preloadVersion++;
  active = undefined;
  cancelAnimationFrame(raf);
  animation?.cancel();
  window.removeEventListener("pointerdown", effect, true);
  window.removeEventListener("pointermove", moveSprite, true);
  effects?.remove();
  effects = sprite = heart = undefined;
  const root = document.documentElement;
  root.classList.remove("pal-cursor");
  root.style.removeProperty("--pal-cursor");
  root.style.removeProperty("--pal-size");
  cursorStatus.set("");
}
export function appliedArt(owner: string) {
  if (active?.owner !== owner) return "";
  return "chibi" + active.frames[0].url.split("/").pop()?.split("-")[0];
}
export function selectCursor(owner: string, art: string, size: string, fx: string) {
  if (!matchMedia("(hover:hover) and (pointer:fine)").matches) {
    clearCursor();
    cursorStatus.set("Đã lưu mẫu. Cần chuột hỗ trợ di con trỏ để hiển thị.");
    return;
  }
  if (active && active.owner !== owner) clearCursor();
  const ticket = ++revision;
  const frames = framesFor(art, size);
  const root = document.documentElement;
  function apply(asset: Asset) {
    if (ticket !== revision) return;
    const point = frames[0].point;
    root.style.setProperty("--pal-cursor", `url("${asset.image.src}") ${point} ${point}`);
    root.style.setProperty("--pal-size", `${point * 2}px`);
    root.classList.add("pal-cursor");
    active = {owner, frames, fx};
    window.dispatchEvent(new CustomEvent("cursor-applied", {detail:{owner,art,size}}));
    mountEffects();
    if (sprite) {
      sprite.src = asset.image.src;
      sprite.hidden = false;
    }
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

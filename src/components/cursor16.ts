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
  const CONCURRENCY = 4;

  function worker() {
    if (version !== preloadVersion || document.hidden || index >= arts.length) return;
    const asset = warm(arts[index++], size);
    void asset.decoded.catch(() => {}).then(() => {
      if (version !== preloadVersion || document.hidden || index >= arts.length) return;
      if (typeof requestIdleCallback === "function") requestIdleCallback(worker, { timeout: 300 });
      else requestAnimationFrame(worker);
    });
  }

  const start = () => {
    for (let i = 0; i < CONCURRENCY && index < arts.length; i++) worker();
  };
  if (typeof requestIdleCallback === "function") requestIdleCallback(start, { timeout: 200 });
  else requestAnimationFrame(start);
}

let revision = 0;
let active: { owner: string; art: string; size: string; frames: Frame[]; fx: string; src: string } | undefined;
let listening = false;

// Single stable animated cursor overlay (outer = immediate pointer position,
// inner = independent decorative vertical bob, img = click squish pulse + asset).
let overlayOuter: HTMLDivElement | null = null;
let overlayImg: HTMLImageElement | null = null;
let overlayUsingPopover = false;
let overlayLive = false;
let overlayVisible = false;
let overlayNativeHidden = false;
let ptrX = -9999;
let ptrY = -9999;
let rafId = 0;
let lastTarget: EventTarget | null = null;
let lastTargetNative = false;
let dialogObserver: MutationObserver | null = null;
let reducedMotionQuery: MediaQueryList | null = null;

const FX_POOL_SIZE = 8;
let fxPool: HTMLElement[] = [];
let fxCursor = 0;

function isReducedMotion(): boolean {
  if (typeof document === "undefined") return true;
  if (document.documentElement.dataset.motion === "off") return true;
  if (!reducedMotionQuery && typeof matchMedia === "function") {
    reducedMotionQuery = matchMedia("(prefers-reduced-motion: reduce)");
  }
  return Boolean(reducedMotionQuery?.matches);
}

function setRootCursor(src: string, point: number) {
  const root = document.documentElement;
  root.style.setProperty("--pal-cursor", `url("${src}") ${point} ${point}`);
}

function getFxHost(): HTMLElement {
  const allOpen = document.querySelectorAll<HTMLDialogElement>("dialog[open]");
  if (allOpen.length > 0) {
    return allOpen[allOpen.length - 1];
  }
  return document.body;
}

function isNativeCursorElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  const tag = target.tagName;
  if (tag === "TEXTAREA" || tag === "SELECT") return true;
  if (tag === "INPUT") {
    const type = (target as HTMLInputElement).type;
    if (type !== "checkbox" && type !== "radio" && type !== "range" && type !== "button" && type !== "submit" && type !== "reset") {
      return true;
    }
  }
  if ((target as HTMLButtonElement).disabled) return true;
  // Check closest disabled button/fieldset or contenteditable ancestor without layout reads.
  const disabledAncestor = target.closest(":disabled, [contenteditable='true']");
  return Boolean(disabledAncestor);
}

function promoteOverlayLayer() {
  if (!overlayOuter || !overlayOuter.isConnected) return;
  if (overlayUsingPopover) {
    try {
      const pop = overlayOuter as HTMLDivElement & { showPopover?: () => void; hidePopover?: () => void };
      if (overlayOuter.matches(":popover-open")) {
        pop.hidePopover?.();
      }
      pop.showPopover?.();
      return;
    } catch {
      overlayUsingPopover = false;
      overlayOuter.removeAttribute("popover");
    }
  }
  const host = getFxHost();
  if (overlayOuter.parentElement !== host) {
    host.appendChild(overlayOuter);
  }
}

function ensureOverlay(): HTMLDivElement {
  if (overlayOuter && overlayOuter.isConnected) return overlayOuter;

  const outer = document.createElement("div");
  outer.className = "pal-cursor-outer";
  outer.setAttribute("aria-hidden", "true");
  outer.dataset.palCursorOverlay = "1";
  outer.dataset.visible = "0";

  const bob = document.createElement("div");
  bob.className = "pal-cursor-bob";

  const img = document.createElement("img");
  img.className = "pal-cursor-img";
  img.alt = "";
  img.draggable = false;

  bob.appendChild(img);
  outer.appendChild(bob);

  // Prefer Top-Layer Popover API so the cursor renders above native <dialog> modals
  // without reparenting DOM nodes or restarting the decorative bob animation.
  if (typeof (outer as HTMLDivElement & { showPopover?: () => void }).showPopover === "function") {
    outer.setAttribute("popover", "manual");
    overlayUsingPopover = true;
  } else {
    overlayUsingPopover = false;
  }

  document.body.appendChild(outer);
  if (overlayUsingPopover) {
    try {
      (outer as HTMLDivElement & { showPopover: () => void }).showPopover();
    } catch {
      overlayUsingPopover = false;
      outer.removeAttribute("popover");
    }
  }

  overlayOuter = outer;
  overlayImg = img;
  return outer;
}

function syncOverlayVisual(src: string, size: string) {
  if (!overlayOuter || !overlayImg) return;
  const px = size === "48" ? 48 : size === "80" ? 80 : 64;
  const amp = px === 48 ? "-2.5px" : px === 80 ? "-4px" : "-3.5px";
  if (overlayOuter.style.width !== `${px}px`) {
    overlayOuter.style.width = `${px}px`;
    overlayOuter.style.height = `${px}px`;
    overlayOuter.style.setProperty("--pal-bob-amp", amp);
  }
  if (overlayImg.src !== src) {
    overlayImg.src = src;
  }
}

function setOverlayVisible(visible: boolean) {
  if (overlayVisible === visible) return;
  overlayVisible = visible;
  if (overlayOuter) {
    overlayOuter.dataset.visible = visible && !overlayNativeHidden ? "1" : "0";
  }
}

function setOverlayNativeHidden(hidden: boolean) {
  if (overlayNativeHidden === hidden) return;
  overlayNativeHidden = hidden;
  if (overlayOuter) {
    overlayOuter.dataset.visible = overlayVisible && !hidden ? "1" : "0";
  }
}

function disableOverlayMode() {
  if (rafId) {
    cancelAnimationFrame(rafId);
    rafId = 0;
  }
  overlayLive = false;
  setOverlayVisible(false);
  document.documentElement.classList.remove("pal-cursor-overlay");
  if (active) {
    setRootCursor(active.src, active.frames[0].point);
  }
}

function flushCursorPosition() {
  rafId = 0;
  if (!active || !overlayOuter || !overlayLive) return;
  const half = active.frames[0].point;
  overlayOuter.style.transform = `translate3d(${ptrX - half}px, ${ptrY - half}px, 0)`;
}

function onPointerMove(event: PointerEvent) {
  if (!active || document.hidden || event.pointerType !== "mouse") return;

  if (isReducedMotion()) {
    if (overlayLive) disableOverlayMode();
    return;
  }

  ptrX = event.clientX;
  ptrY = event.clientY;

  if (!overlayLive) {
    ensureOverlay();
    syncOverlayVisual(active.src, active.size);
    overlayLive = true;
    document.documentElement.classList.add("pal-cursor-overlay");
    // Write initial coordinates immediately so frame 0 has zero jump.
    flushCursorPosition();
  }

  if (event.target !== lastTarget) {
    lastTarget = event.target;
    lastTargetNative = isNativeCursorElement(event.target);
    setOverlayNativeHidden(lastTargetNative);
  }

  setOverlayVisible(true);

  if (!rafId) {
    rafId = requestAnimationFrame(flushCursorPosition);
  }
}

function onPointerLeaveWindow() {
  lastTarget = null;
  setOverlayVisible(false);
}

function onVisibilityChange() {
  if (document.hidden) {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
    setOverlayVisible(false);
  }
}

function onReducedMotionChange() {
  if (isReducedMotion() && overlayLive) {
    disableOverlayMode();
  }
}

function spawnClickFx(x: number, y: number, symbol: string, point: number) {
  if (!symbol || symbol === "off" || document.hidden) return;
  if (fxPool.length < FX_POOL_SIZE) {
    const el = document.createElement("i");
    el.className = "pal-click-fx";
    el.setAttribute("aria-hidden", "true");
    el.style.left = "0px";
    el.style.top = "0px";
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
  const px = Math.round(x + point * 0.35);
  const py = Math.round(y - point * 0.45);
  particle.getAnimations().forEach(a => a.cancel());
  const anim = particle.animate(
    [
      { opacity: 0, transform: `translate3d(${px}px, ${py + 6}px, 0) translateX(-50%) scale(0.55)` },
      { opacity: 1, transform: `translate3d(${px}px, ${py - 6}px, 0) translateX(-50%) scale(1.06)`, offset: 0.24 },
      { opacity: 0, transform: `translate3d(${px}px, ${py - 28}px, 0) translateX(-50%) scale(1.16)` },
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

function playClickSquish() {
  if (!overlayImg || !overlayLive || !overlayVisible || overlayNativeHidden) return;
  // Runs strictly on the inner <img> leaf so outer coordinates and inner bobbing never conflict.
  overlayImg.getAnimations().forEach(a => a.cancel());
  overlayImg.animate(
    [
      { transform: "scale(var(--pal-visual-scale, 1.12))" },
      { transform: "scale(calc(var(--pal-visual-scale, 1.12) * 1.06), calc(var(--pal-visual-scale, 1.12) * 0.90))", offset: 0.32 },
      { transform: "scale(calc(var(--pal-visual-scale, 1.12) * 0.96), calc(var(--pal-visual-scale, 1.12) * 1.05))", offset: 0.68 },
      { transform: "scale(var(--pal-visual-scale, 1.12))" },
    ],
    { duration: 185, easing: "ease-out" },
  );
}

function effect(event: PointerEvent) {
  if (
    !active ||
    document.hidden ||
    event.pointerType !== "mouse" ||
    event.button !== 0 ||
    isReducedMotion()
  ) {
    return;
  }

  playClickSquish();
  if (active.fx !== "off") {
    spawnClickFx(event.clientX, event.clientY, active.fx, active.frames[0].point);
  }
}

function attachListeners() {
  if (listening) return;
  window.addEventListener("pointermove", onPointerMove, { passive: true });
  window.addEventListener("pointerdown", effect, { passive: true, capture: true });
  document.documentElement.addEventListener("pointerleave", onPointerLeaveWindow, { passive: true });
  window.addEventListener("blur", onPointerLeaveWindow, { passive: true });
  document.addEventListener("visibilitychange", onVisibilityChange, { passive: true });
  if (!reducedMotionQuery && typeof matchMedia === "function") {
    reducedMotionQuery = matchMedia("(prefers-reduced-motion: reduce)");
  }
  reducedMotionQuery?.addEventListener?.("change", onReducedMotionChange);

  // Re-promote overlay above newly opened <dialog> modals only when dialog[open] mutates.
  if (typeof MutationObserver === "function" && !dialogObserver) {
    dialogObserver = new MutationObserver(records => {
      if (!overlayLive || !overlayOuter) return;
      for (const r of records) {
        if (r.type === "attributes" && r.target instanceof HTMLDialogElement && r.target.open) {
          promoteOverlayLayer();
          return;
        }
        if (r.type === "childList" && r.addedNodes.length > 0) {
          for (const node of r.addedNodes) {
            if (node instanceof HTMLDialogElement && node.open) {
              promoteOverlayLayer();
              return;
            }
          }
        }
      }
    });
    dialogObserver.observe(document.body, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ["open"],
    });
  }
  listening = true;
}

function detachListeners() {
  if (!listening) return;
  window.removeEventListener("pointermove", onPointerMove);
  window.removeEventListener("pointerdown", effect, true);
  document.documentElement.removeEventListener("pointerleave", onPointerLeaveWindow);
  window.removeEventListener("blur", onPointerLeaveWindow);
  document.removeEventListener("visibilitychange", onVisibilityChange);
  reducedMotionQuery?.removeEventListener?.("change", onReducedMotionChange);
  dialogObserver?.disconnect();
  dialogObserver = null;
  listening = false;
}

export function clearCursor() {
  revision++;
  preloadVersion++;
  active = undefined;
  lastTarget = null;
  lastTargetNative = false;
  if (rafId) {
    cancelAnimationFrame(rafId);
    rafId = 0;
  }
  detachListeners();
  if (overlayOuter) {
    if (overlayUsingPopover) {
      try {
        (overlayOuter as HTMLDivElement & { hidePopover?: () => void }).hidePopover?.();
      } catch {
        // ignore
      }
    }
    overlayImg?.getAnimations().forEach(a => a.cancel());
    overlayOuter.remove();
    overlayOuter = null;
    overlayImg = null;
  }
  overlayLive = false;
  overlayVisible = false;
  overlayNativeHidden = false;
  for (const el of fxPool) {
    el.getAnimations().forEach(a => a.cancel());
    el.remove();
  }
  fxPool = [];
  fxCursor = 0;
  const root = document.documentElement;
  root.classList.remove("pal-cursor", "pal-cursor-overlay");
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
      if (overlayLive && !isReducedMotion()) {
        syncOverlayVisual(f0.image.src, normalizedSize);
      } else {
        setRootCursor(f0.image.src, active.frames[0].point);
      }
      attachListeners();
      cursorStatus.set("");
      return;
    }
  }

  const ticket = ++revision;
  const frames = framesFor(art, normalizedSize);
  const root = document.documentElement;

  function apply(asset: Asset) {
    if (ticket !== revision) return;
    const point = frames[0].point;
    const src = asset.image.src;
    active = { owner, art, size: normalizedSize, frames, fx, src };

    if (overlayLive && !isReducedMotion()) {
      // Zero full-document style recalculation: update ONLY the single overlay node.
      syncOverlayVisual(src, normalizedSize);
      if (overlayVisible) {
        flushCursorPosition();
      }
    } else {
      // Native cursor fallback (reduced-motion or pre-pointermove).
      setRootCursor(src, point);
      root.style.setProperty("--pal-size", `${point * 2}px`);
      root.classList.add("pal-cursor");
    }

    window.dispatchEvent(new CustomEvent("cursor-applied", { detail: { owner, art, size: normalizedSize } }));
    attachListeners();
    cursorStatus.set("");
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

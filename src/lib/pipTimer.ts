"use client";

export interface PipTimerState {
  mm: string;
  ss: string;
  pct: number;
  isRunning: boolean;
  startedAtMs?: number | null;
  totalSec?: number;
  realmName: string;
  daoHieu: string;
  theme: string;
}

export interface PipTimerActions {
  onToggle?: () => void;
  onClose?: () => void;
  onComplete?: () => void;
}

interface InternalSessionInfo {
  isRunning: boolean;
  startedAtMs: number | null;
  totalSec: number;
  realmName: string;
  daoHieu: string;
  theme: string;
}

class AlwaysOnTopTimerController {
  private docPipWindow: Window | null = null;
  private canvas: HTMLCanvasElement | null = null;
  private canvasStream: MediaStream | null = null;
  private video: HTMLVideoElement | null = null;
  private activeMode: "doc-pip" | "video-pip" | null = null;
  private lastCanvasKey = "";

  private actions: PipTimerActions | null = null;
  private tickTimer: ReturnType<typeof setInterval> | null = null;
  private sessionInfo: InternalSessionInfo | null = null;
  private completedFired = false;
  private digitsNode: Text | null = null;

  private lastRender: { digits: string; running: boolean | null; pct: number; meta: string } = {
    digits: "",
    running: null,
    pct: -1,
    meta: "",
  };
  private els: {
    digits: HTMLElement | null;
    status: HTMLElement | null;
    fill: HTMLElement | null;
    meta: HTMLElement | null;
    toggle: HTMLElement | null;
  } | null = null;

  isOpen(): boolean {
    return this.activeMode !== null;
  }

  private stopInternalTick() {
    if (this.tickTimer !== null) {
      clearInterval(this.tickTimer);
      this.tickTimer = null;
    }
  }

  private tickOnce() {
    if (!this.sessionInfo || !this.activeMode) return;
    const totalSec = Math.max(1, this.sessionInfo.totalSec);
    const rem =
      this.sessionInfo.isRunning && this.sessionInfo.startedAtMs
        ? Math.max(0, totalSec - Math.floor((Date.now() - this.sessionInfo.startedAtMs) / 1000))
        : totalSec;
    const pct = Math.min(100, Math.round(((totalSec - rem) / totalSec) * 100));
    const mm = String(Math.floor(rem / 60)).padStart(2, "0");
    const ss = String(rem % 60).padStart(2, "0");

    if (this.sessionInfo.isRunning && rem === 0 && !this.completedFired) {
      this.completedFired = true;
      this.stopInternalTick();
      this.sessionInfo = { ...this.sessionInfo, isRunning: false, startedAtMs: null };
      this.update({
        mm: "00",
        ss: "00",
        pct: 100,
        isRunning: false,
        realmName: this.sessionInfo.realmName,
        daoHieu: this.sessionInfo.daoHieu,
        theme: this.sessionInfo.theme,
      });
      this.actions?.onComplete?.();
      return;
    }

    this.update({
      mm,
      ss,
      pct,
      isRunning: this.sessionInfo.isRunning,
      realmName: this.sessionInfo.realmName,
      daoHieu: this.sessionInfo.daoHieu,
      theme: this.sessionInfo.theme,
    });
  }

  private startInternalTick() {
    this.stopInternalTick();
    if (!this.sessionInfo?.isRunning || !this.sessionInfo.startedAtMs) return;
    this.tickOnce();
    if (typeof window !== "undefined") {
      this.tickTimer = setInterval(() => this.tickOnce(), 1000);
    }
  }

  syncSession(next: {
    isRunning: boolean;
    startedAtMs: number | null;
    totalSec: number;
    realmName?: string;
    daoHieu?: string;
    theme?: string;
  }) {
    if (!this.activeMode) return;

    const prev = this.sessionInfo;
    const realmName = next.realmName ?? prev?.realmName ?? "";
    const daoHieu = next.daoHieu ?? prev?.daoHieu ?? "";
    const theme = next.theme ?? prev?.theme ?? "ink";

    // Skip tearing down or restarting the interval if we are already ticking the same session
    if (
      prev?.isRunning &&
      next.isRunning &&
      prev.totalSec === next.totalSec &&
      prev.startedAtMs !== null &&
      next.startedAtMs !== null &&
      Math.abs(prev.startedAtMs - next.startedAtMs) < 5000
    ) {
      if (prev.realmName !== realmName || prev.daoHieu !== daoHieu || prev.theme !== theme) {
        this.sessionInfo = { ...prev, realmName, daoHieu, theme };
        this.tickOnce();
      }
      return;
    }

    this.sessionInfo = {
      isRunning: next.isRunning,
      startedAtMs: next.startedAtMs,
      totalSec: Math.max(1, next.totalSec),
      realmName,
      daoHieu,
      theme,
    };
    this.completedFired = false;
    this.stopInternalTick();

    if (next.isRunning && next.startedAtMs) {
      this.startInternalTick();
    } else {
      this.tickOnce();
    }
  }

  private drawCanvas(state: PipTimerState) {
    if (!this.canvas) return;
    const key = `${state.mm}:${state.ss}|${state.pct}|${state.isRunning}|${state.realmName}`;
    if (key === this.lastCanvasKey) return;
    this.lastCanvasKey = key;

    const ctx = this.canvas.getContext("2d");
    if (!ctx) return;

    const w = this.canvas.width;
    const h = this.canvas.height;

    // Aged Xuan paper background
    const bgGrad = ctx.createLinearGradient(0, 0, w, h);
    bgGrad.addColorStop(0, "#f7eed8");
    bgGrad.addColorStop(0.55, "#efe0be");
    bgGrad.addColorStop(1, "#e2cca2");
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, w, h);

    // Subtle ink wash vignette
    const vig = ctx.createRadialGradient(w * 0.5, h * 0.45, h * 0.15, w * 0.5, h * 0.5, w * 0.72);
    vig.addColorStop(0, "rgba(255,250,235,0.22)");
    vig.addColorStop(1, "rgba(116,78,38,0.16)");
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, w, h);

    // Scroll wooden edges top/bottom
    ctx.fillStyle = "#5c3d22";
    ctx.fillRect(0, 0, w, 5);
    ctx.fillRect(0, h - 5, w, 5);

    // Double classic ink borders
    ctx.strokeStyle = "rgba(104,67,34,0.6)";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(10, 12, w - 20, h - 24);
    ctx.strokeStyle = "rgba(155,44,32,0.34)";
    ctx.lineWidth = 1;
    ctx.strokeRect(15, 17, w - 30, h - 34);

    // Vermilion red chop seal (靜)
    ctx.fillStyle = "#9b2c20";
    ctx.fillRect(24, 24, 22, 22);
    ctx.strokeStyle = "#f7eed8";
    ctx.lineWidth = 1;
    ctx.strokeRect(26, 26, 18, 18);
    ctx.fillStyle = "#fdf4e3";
    ctx.font = "700 13px Georgia, serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("靜", 35, 35.5);

    // Status label
    ctx.textBaseline = "alphabetic";
    ctx.textAlign = "left";
    ctx.fillStyle = "#8a2b20";
    ctx.font = "700 13px Georgia, serif";
    ctx.fillText(
      state.isRunning ? "ĐANG BẾ QUAN" : "SẴN SÀNG TĨNH TÂM",
      54,
      40
    );

    // Realm name on top right
    ctx.textAlign = "right";
    ctx.fillStyle = "#62462d";
    ctx.font = "italic 12px Georgia, serif";
    ctx.fillText(state.realmName, w - 24, 40);

    // Calligraphy timer digits
    ctx.textAlign = "center";
    ctx.fillStyle = "#22160c";
    ctx.font = "700 64px Georgia, 'Times New Roman', serif";
    ctx.fillText(`${state.mm} : ${state.ss}`, w / 2, 114);

    // Brush-stroke progress bar
    const barX = 32;
    const barY = 136;
    const barW = w - 64;
    const barH = 7;
    ctx.fillStyle = "rgba(88,61,35,0.16)";
    ctx.beginPath();
    ctx.roundRect(barX, barY, barW, barH, 4);
    ctx.fill();

    const fillGrad = ctx.createLinearGradient(barX, 0, barX + barW, 0);
    fillGrad.addColorStop(0, "#9b2c20");
    fillGrad.addColorStop(0.6, "#b85032");
    fillGrad.addColorStop(1, "#c98b3d");
    ctx.fillStyle = fillGrad;
    ctx.beginPath();
    ctx.roundRect(
      barX,
      barY,
      Math.max(4, (barW * Math.min(100, Math.max(0, state.pct))) / 100),
      barH,
      4
    );
    ctx.fill();

    // Decorative motto bottom
    ctx.fillStyle = "#6e5035";
    ctx.font = "11px Georgia, serif";
    ctx.fillText("✦ Tâm tĩnh tự minh • Thủy tích thạch xuyên ✦", w / 2, 164);

    if (this.canvasStream) {
      const track = this.canvasStream.getVideoTracks()[0] as
        | (MediaStreamTrack & { requestFrame?: () => void })
        | undefined;
      track?.requestFrame?.();
    }
  }

  private renderDocPip(state: PipTimerState) {
    if (!this.docPipWindow || this.docPipWindow.closed) {
      this.stopInternalTick();
      this.activeMode = null;
      this.docPipWindow = null;
      this.els = null;
      this.digitsNode = null;
      return;
    }
    if (!this.els) {
      const doc = this.docPipWindow.document;
      const digitsEl = doc.getElementById("pip-digits");
      if (digitsEl) {
        if (digitsEl.firstChild && digitsEl.firstChild.nodeType === 3) {
          this.digitsNode = digitsEl.firstChild as Text;
        } else {
          this.digitsNode = doc.createTextNode(`${state.mm}:${state.ss}`);
          digitsEl.textContent = "";
          digitsEl.appendChild(this.digitsNode);
        }
      }
      this.els = {
        digits: digitsEl,
        status: doc.getElementById("pip-status"),
        fill: doc.getElementById("pip-fill"),
        meta: doc.getElementById("pip-meta"),
        toggle: doc.getElementById("pip-toggle-btn"),
      };
    }

    const els = this.els;
    const last = this.lastRender;
    const digits = `${state.mm}:${state.ss}`;
    const pct = Math.min(100, Math.max(0, Math.round(state.pct)));

    // Mutate direct Text node when seconds change (avoids layout/node rebuilds)
    if (digits !== last.digits) {
      if (this.digitsNode) {
        this.digitsNode.nodeValue = digits;
      } else if (els.digits) {
        els.digits.textContent = digits;
      }
      last.digits = digits;
    }
    if (pct !== last.pct && els.fill) {
      els.fill.style.width = `${pct}%`;
      last.pct = pct;
    }
    if (state.realmName !== last.meta && els.meta) {
      els.meta.textContent = state.realmName;
      last.meta = state.realmName;
    }
    if (state.isRunning !== last.running) {
      if (els.status) {
        els.status.textContent = state.isRunning ? "Đang Bế Quan" : "Sẵn Sàng";
        els.status.className = state.isRunning ? "status running" : "status";
      }
      if (els.toggle) {
        els.toggle.textContent = state.isRunning ? "■ Dừng" : "▶ Bắt đầu";
        els.toggle.className = state.isRunning
          ? "pip-btn pip-btn-stop"
          : "pip-btn pip-btn-start";
      }
      last.running = state.isRunning;
    }
  }

  async open(
    initialState: PipTimerState,
    actions?: PipTimerActions
  ): Promise<{ ok: boolean; mode?: string; error?: string }> {
    if (typeof window === "undefined") return { ok: false };

    this.close();
    this.actions = actions ?? null;
    this.completedFired = false;
    this.sessionInfo = {
      isRunning: initialState.isRunning,
      startedAtMs: initialState.startedAtMs ?? null,
      totalSec: Math.max(1, initialState.totalSec ?? 1500),
      realmName: initialState.realmName,
      daoHieu: initialState.daoHieu,
      theme: initialState.theme,
    };

    const initialPct = Math.min(100, Math.max(0, Math.round(initialState.pct)));

    // 1. Prefer Document Picture-in-Picture API (Chrome / Edge 116+)
    const docPip = (
      window as unknown as {
        documentPictureInPicture?: {
          requestWindow: (opts: { width: number; height: number }) => Promise<Window>;
        };
      }
    ).documentPictureInPicture;

    if (docPip && typeof docPip.requestWindow === "function") {
      try {
        const pipWin = await docPip.requestWindow({ width: 312, height: 204 });
        this.docPipWindow = pipWin;
        this.activeMode = "doc-pip";

        pipWin.document.head.innerHTML = `
          <title>Tĩnh Tâm Tiên Lộ</title>
          <style>
            * { box-sizing: border-box; margin: 0; padding: 0; }
            html, body {
              width: 100%;
              height: 100%;
              overflow: hidden;
            }
            body {
              position: relative;
              display: flex;
              flex-direction: column;
              justify-content: space-between;
              padding: clamp(8px, 4.5vh, 18px) clamp(10px, 4.5vw, 22px);
              background:
                radial-gradient(ellipse at 18% 12%, rgba(255,252,240,0.65), transparent 55%),
                radial-gradient(ellipse at 85% 90%, rgba(162,120,66,0.2), transparent 58%),
                repeating-linear-gradient(
                  0deg,
                  rgba(120,84,42,0.03) 0px,
                  rgba(120,84,42,0.03) 1px,
                  transparent 1px,
                  transparent 4px
                ),
                linear-gradient(160deg, #f8efd9 0%, #eedebe 52%, #e1c99e 100%);
              color: #24170c;
              font-family: "Noto Serif", "Palatino Linotype", "Book Antiqua", Georgia, serif;
              user-select: none;
              border-top: 4px solid #593b21;
              border-bottom: 4px solid #593b21;
              box-shadow: inset 0 0 0 1px rgba(102,65,30,0.52), inset 0 0 28px rgba(115,76,34,0.16);
              contain: layout style paint;
            }
            body::before {
              content: "";
              position: fixed;
              inset: 6px;
              border: 1px solid rgba(155,44,32,0.28);
              pointer-events: none;
              border-radius: 2px;
            }
            .top-row {
              display: flex;
              align-items: center;
              justify-content: space-between;
              gap: 6px;
              position: relative;
              z-index: 1;
            }
            .brand-left {
              display: inline-flex;
              align-items: center;
              gap: 6px;
              min-width: 0;
            }
            .seal {
              display: inline-flex;
              align-items: center;
              justify-content: center;
              width: clamp(18px, 8vmin, 24px);
              height: clamp(18px, 8vmin, 24px);
              flex-shrink: 0;
              background: #9b2c20;
              color: #fcf3e1;
              font-weight: 700;
              font-size: clamp(10px, 4.5vmin, 13px);
              border-radius: 2px;
              outline: 1px solid rgba(252,243,225,0.7);
              outline-offset: -2px;
              box-shadow: 0 1px 3px rgba(60,24,12,0.25);
            }
            .status {
              font-size: clamp(9.5px, 3.6vmin, 12.5px);
              font-weight: 700;
              letter-spacing: 0.06em;
              text-transform: uppercase;
              color: #8f281d;
              white-space: nowrap;
            }
            .status.running::before {
              content: "● ";
              font-size: 0.78em;
              color: #b83728;
            }
            .top-right {
              display: inline-flex;
              align-items: center;
              gap: 5px;
              min-width: 0;
            }
            #pip-meta {
              font-size: clamp(9.5px, 3.3vmin, 12px);
              font-style: italic;
              color: #63472e;
              white-space: nowrap;
              overflow: hidden;
              text-overflow: ellipsis;
              max-width: 38vw;
            }
            .size-pills {
              display: inline-flex;
              gap: 2px;
              flex-shrink: 0;
            }
            .size-btn {
              border: 1px solid rgba(102,65,30,0.34);
              background: rgba(255,248,232,0.55);
              color: #5c3e24;
              font-family: inherit;
              font-size: 9px;
              font-weight: 700;
              padding: 1px 4px;
              border-radius: 2px;
              cursor: pointer;
              line-height: 1.3;
            }
            .size-btn:hover {
              background: rgba(155,44,32,0.14);
              color: #7c2319;
              border-color: rgba(155,44,32,0.5);
            }
            .mid {
              display: flex;
              flex-direction: column;
              align-items: center;
              justify-content: center;
              gap: clamp(4px, 2.5vh, 10px);
              flex: 1;
              position: relative;
              z-index: 1;
            }
            #pip-digits {
              font-family: "Palatino Linotype", "Book Antiqua", Georgia, serif;
              font-size: clamp(26px, min(17vw, 31vh), 82px);
              font-weight: 700;
              line-height: 0.96;
              letter-spacing: 0.05em;
              color: #1f130a;
              font-variant-numeric: tabular-nums;
              text-shadow: 0 1px 0 rgba(255,250,235,0.85);
            }
            .track {
              width: 92%;
              height: clamp(4px, 2.2vh, 8px);
              background: rgba(88,61,35,0.16);
              border-radius: 99px;
              overflow: hidden;
              box-shadow: inset 0 1px 2px rgba(48,30,14,0.18);
            }
            #pip-fill {
              height: 100%;
              width: ${initialPct}%;
              background: linear-gradient(90deg, #9b2c20 0%, #b85032 58%, #c98b3d 100%);
              border-radius: 99px;
              transition: width 0.35s ease;
            }
            .motto {
              font-size: clamp(9px, 2.8vmin, 11.5px);
              color: #6f5236;
              letter-spacing: 0.04em;
              opacity: 0.85;
            }
            .controls {
              display: flex;
              align-items: center;
              gap: 6px;
              position: relative;
              z-index: 1;
            }
            .pip-btn {
              flex: 1;
              border-radius: 4px;
              padding: clamp(5px, 2.5vh, 9px) 10px;
              font-family: inherit;
              font-size: clamp(11px, 3.8vmin, 13.5px);
              font-weight: 700;
              letter-spacing: 0.03em;
              cursor: pointer;
              transition: filter 0.15s ease, transform 0.08s ease;
            }
            .pip-btn:active { transform: scale(0.97); }
            .pip-btn-start {
              background: linear-gradient(180deg, #a83326 0%, #862218 100%);
              color: #fdf4e3;
              border: 1px solid #6e1c13;
              box-shadow: 0 2px 6px rgba(105,30,20,0.28);
            }
            .pip-btn-stop {
              background: linear-gradient(180deg, #4b3826 0%, #332418 100%);
              color: #f6ebd4;
              border: 1px solid #261a10;
            }
            .pip-btn-close {
              flex: 0 0 auto;
              width: clamp(26px, 9vmin, 34px);
              padding: clamp(5px, 2.5vh, 9px) 0;
              background: rgba(255,248,232,0.5);
              color: #5c3e24;
              border: 1px solid rgba(102,65,30,0.38);
            }
            .pip-btn-close:hover {
              background: rgba(155,44,32,0.12);
              color: #8f281d;
            }
            @media (max-height: 155px) {
              .motto { display: none; }
              #pip-meta { display: none; }
            }
            @media (max-width: 235px) {
              #pip-meta, .size-pills, .motto { display: none; }
            }
          </style>
        `;

        pipWin.document.body.innerHTML = `
          <div class="top-row">
            <div class="brand-left">
              <span class="seal" aria-hidden="true">靜</span>
              <span id="pip-status" class="status ${initialState.isRunning ? "running" : ""}">
                ${initialState.isRunning ? "Đang Bế Quan" : "Sẵn Sàng"}
              </span>
            </div>
            <div class="top-right">
              <span id="pip-meta">${initialState.realmName}</span>
              <div class="size-pills" aria-label="Cỡ cửa sổ">
                <button type="button" class="size-btn" data-w="250" data-h="160" title="Nhỏ">S</button>
                <button type="button" class="size-btn" data-w="312" data-h="204" title="Vừa">M</button>
                <button type="button" class="size-btn" data-w="420" data-h="270" title="Lớn">L</button>
              </div>
            </div>
          </div>
          <div class="mid">
            <div id="pip-digits">${initialState.mm}:${initialState.ss}</div>
            <div class="track"><div id="pip-fill"></div></div>
            <div class="motto">✦ Tâm tĩnh tự minh ✦</div>
          </div>
          <div class="controls">
            <button id="pip-toggle-btn" type="button" class="pip-btn ${
              initialState.isRunning ? "pip-btn-stop" : "pip-btn-start"
            }">
              ${initialState.isRunning ? "■ Dừng" : "▶ Bắt đầu"}
            </button>
            <button id="pip-close-btn" type="button" class="pip-btn pip-btn-close" title="Đóng cửa sổ nổi">✕</button>
          </div>
        `;

        const doc = pipWin.document;
        const digitsEl = doc.getElementById("pip-digits");
        let digitsNode: Text | null = null;
        if (digitsEl) {
          if (digitsEl.firstChild && digitsEl.firstChild.nodeType === 3) {
            digitsNode = digitsEl.firstChild as Text;
          } else {
            digitsNode = doc.createTextNode(`${initialState.mm}:${initialState.ss}`);
            digitsEl.textContent = "";
            digitsEl.appendChild(digitsNode);
          }
        }
        this.digitsNode = digitsNode;
        this.els = {
          digits: digitsEl,
          status: doc.getElementById("pip-status"),
          fill: doc.getElementById("pip-fill"),
          meta: doc.getElementById("pip-meta"),
          toggle: doc.getElementById("pip-toggle-btn"),
        };
        this.lastRender = {
          digits: `${initialState.mm}:${initialState.ss}`,
          running: initialState.isRunning,
          pct: initialPct,
          meta: initialState.realmName,
        };

        this.els.toggle?.addEventListener("click", () => {
          this.actions?.onToggle?.();
        });

        doc.querySelectorAll<HTMLButtonElement>(".size-btn").forEach((btn) => {
          btn.addEventListener("click", () => {
            const w = Number(btn.dataset.w) || 312;
            const h = Number(btn.dataset.h) || 204;
            try {
              pipWin.resizeTo(w, h);
            } catch {
              // Some browsers restrict programmatic resize
            }
          });
        });

        pipWin.addEventListener("keydown", (e: KeyboardEvent) => {
          if (e.code === "Space") {
            e.preventDefault();
            this.actions?.onToggle?.();
          } else if (e.key === "Escape") {
            const cb = this.actions?.onClose;
            this.close();
            cb?.();
          }
        });

        const closeBtn = doc.getElementById("pip-close-btn");
        closeBtn?.addEventListener("click", () => {
          const cb = this.actions?.onClose;
          this.close();
          cb?.();
        });

        pipWin.addEventListener("pagehide", () => {
          const cb = this.actions?.onClose;
          this.stopInternalTick();
          this.docPipWindow = null;
          this.els = null;
          this.digitsNode = null;
          this.activeMode = null;
          this.sessionInfo = null;
          this.actions = null;
          cb?.();
        });

        if (initialState.isRunning && initialState.startedAtMs) {
          this.startInternalTick();
        }

        return { ok: true, mode: "doc-pip" };
      } catch {
        // Fall through to Canvas Video PiP
      }
    }

    // 2. Fallback: Canvas stream + HTMLVideoElement Picture-in-Picture
    try {
      const canvas = document.createElement("canvas");
      canvas.width = 360;
      canvas.height = 190;
      this.canvas = canvas;
      this.lastCanvasKey = "";

      const stream = canvas.captureStream(0);
      this.canvasStream = stream;
      this.drawCanvas(initialState);

      const video = document.createElement("video");
      video.muted = true;
      video.playsInline = true;
      video.srcObject = stream;
      this.video = video;

      await video.play();
      if (typeof video.requestPictureInPicture === "function") {
        await video.requestPictureInPicture();
        this.activeMode = "video-pip";
        video.addEventListener("leavepictureinpicture", () => {
          const cb = this.actions?.onClose;
          this.close();
          cb?.();
        });
        if (initialState.isRunning && initialState.startedAtMs) {
          this.startInternalTick();
        }
        return { ok: true, mode: "video-pip" };
      }
      this.close();
      return {
        ok: false,
        error: "Trình duyệt không hỗ trợ cửa sổ nổi Picture-in-Picture.",
      };
    } catch {
      this.close();
      return {
        ok: false,
        error:
          "Trình duyệt đang chặn cửa sổ nổi ngoài tab — đã mở đồng hồ thu nhỏ trong trang.",
      };
    }
  }

  update(state: PipTimerState) {
    if (this.activeMode === "doc-pip") {
      this.renderDocPip(state);
    } else if (this.activeMode === "video-pip") {
      this.drawCanvas(state);
    }
  }

  close() {
    this.stopInternalTick();
    if (this.docPipWindow && !this.docPipWindow.closed) {
      try {
        this.docPipWindow.close();
      } catch {
        // ignore
      }
    }
    this.docPipWindow = null;
    this.els = null;
    this.digitsNode = null;

    if (typeof document !== "undefined" && document.pictureInPictureElement) {
      document.exitPictureInPicture().catch(() => {});
    }
    if (this.canvasStream) {
      this.canvasStream.getTracks().forEach((t) => t.stop());
      this.canvasStream = null;
    }
    if (this.video) {
      this.video.pause();
      this.video.srcObject = null;
      this.video = null;
    }
    this.canvas = null;
    this.lastCanvasKey = "";
    this.sessionInfo = null;
    this.actions = null;
    this.completedFired = false;
    this.activeMode = null;
  }
}

export const pipTimer = new AlwaysOnTopTimerController();

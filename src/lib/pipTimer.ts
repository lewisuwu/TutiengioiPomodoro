"use client";

export interface PipTimerState {
  mm: string;
  ss: string;
  pct: number;
  isRunning: boolean;
  realmName: string;
  daoHieu: string;
  theme: string;
}

export interface PipTimerActions {
  onToggle?: () => void;
  onClose?: () => void;
}

class AlwaysOnTopTimerController {
  private docPipWindow: Window | null = null;
  private canvas: HTMLCanvasElement | null = null;
  private canvasStream: MediaStream | null = null;
  private video: HTMLVideoElement | null = null;
  private activeMode: "doc-pip" | "video-pip" | null = null;
  private lastCanvasKey = "";

  isOpen(): boolean {
    return this.activeMode !== null;
  }

  private drawCanvas(state: PipTimerState) {
    if (!this.canvas) return;
    const key = `${state.mm}:${state.ss}|${state.pct}|${state.isRunning}|${state.realmName}|${state.theme}`;
    if (key === this.lastCanvasKey) return;
    this.lastCanvasKey = key;

    const ctx = this.canvas.getContext("2d");
    if (!ctx) return;

    const w = this.canvas.width;
    const h = this.canvas.height;
    const isDark = state.theme === "night" || state.theme === "crimson";

    ctx.fillStyle = isDark ? "#151a1e" : "#f6f0e4";
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = isDark ? "rgba(210,174,102,0.45)" : "rgba(158,50,38,0.3)";
    ctx.lineWidth = 4;
    ctx.strokeRect(5, 5, w - 10, h - 10);

    ctx.fillStyle = isDark ? "#d2ae66" : "#9e3226";
    ctx.font = "700 15px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(
      state.isRunning ? "ĐANG BẾ QUAN" : "SẴN SÀNG BẾ QUAN",
      w / 2,
      34
    );

    ctx.fillStyle = isDark ? "#f2eadc" : "#1f1a15";
    ctx.font = "700 66px monospace";
    ctx.fillText(`${state.mm}:${state.ss}`, w / 2, 108);

    const barX = 32;
    const barY = 128;
    const barW = w - 64;
    const barH = 8;
    ctx.fillStyle = isDark ? "rgba(255,255,255,0.12)" : "rgba(45,34,22,0.12)";
    ctx.beginPath();
    ctx.roundRect(barX, barY, barW, barH, 4);
    ctx.fill();

    ctx.fillStyle = isDark ? "#d2ae66" : "#9e3226";
    ctx.beginPath();
    ctx.roundRect(
      barX,
      barY,
      Math.max(4, (barW * Math.min(100, Math.max(0, state.pct))) / 100),
      barH,
      4
    );
    ctx.fill();

    ctx.fillStyle = isDark ? "#b9b1a3" : "#584e43";
    ctx.font = "500 15px system-ui, sans-serif";
    ctx.fillText(state.realmName, w / 2, 166);

    if (this.canvasStream) {
      const track = this.canvasStream.getVideoTracks()[0] as
        | (MediaStreamTrack & { requestFrame?: () => void })
        | undefined;
      track?.requestFrame?.();
    }
  }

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

  private renderDocPip(state: PipTimerState) {
    if (!this.docPipWindow || this.docPipWindow.closed) {
      this.activeMode = null;
      this.docPipWindow = null;
      this.els = null;
      return;
    }
    if (!this.els) {
      const doc = this.docPipWindow.document;
      this.els = {
        digits: doc.getElementById("pip-digits"),
        status: doc.getElementById("pip-status"),
        fill: doc.getElementById("pip-fill"),
        meta: doc.getElementById("pip-meta"),
        toggle: doc.getElementById("pip-toggle-btn"),
      };
    }
    const els = this.els;
    const last = this.lastRender;
    const digits = `${state.mm}:${state.ss}`;

    // Only touch the DOM when something actually changed (avoids layout work every tick)
    if (digits !== last.digits && els.digits) {
      els.digits.textContent = digits;
      last.digits = digits;
    }
    if (state.pct !== last.pct && els.fill) {
      els.fill.style.transform = `scaleX(${Math.min(100, Math.max(0, state.pct)) / 100})`;
      last.pct = state.pct;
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
        const pipWin = await docPip.requestWindow({ width: 252, height: 148 });
        this.docPipWindow = pipWin;
        this.activeMode = "doc-pip";
        this.els = null;
        this.lastRender = { digits: "", running: null, pct: -1, meta: "" };

        const isDark =
          initialState.theme === "night" || initialState.theme === "crimson";
        const accent = isDark ? "#d2ae66" : "#9e3226";
        const bg = isDark ? "#151a1e" : "#f6f0e4";
        const fg = isDark ? "#f2eadc" : "#1f1a15";
        const muted = isDark ? "rgba(242,234,220,0.68)" : "rgba(31,26,21,0.62)";
        const border = isDark ? "rgba(210,174,102,0.35)" : "rgba(158,50,38,0.22)";
        const trackBg = isDark ? "rgba(255,255,255,0.12)" : "rgba(45,34,22,0.11)";

        pipWin.document.head.innerHTML = `
          <title>Tĩnh Tâm Tiên Lộ</title>
          <style>
            * { box-sizing: border-box; margin: 0; padding: 0; }
            body {
              height: 100vh;
              display: flex;
              flex-direction: column;
              justify-content: space-between;
              padding: 11px 14px 12px;
              background: ${bg};
              color: ${fg};
              font-family: system-ui, -apple-system, sans-serif;
              border: 1.5px solid ${border};
              user-select: none;
              overflow: hidden;
              contain: strict;
            }
            .top-row {
              display: flex;
              align-items: center;
              justify-content: space-between;
              gap: 8px;
            }
            .status {
              font-size: 11px;
              font-weight: 700;
              letter-spacing: 0.04em;
              text-transform: uppercase;
              color: ${accent};
              white-space: nowrap;
            }
            .status.running::before {
              content: "● ";
              font-size: 9px;
            }
            #pip-meta {
              font-size: 11px;
              color: ${muted};
              white-space: nowrap;
              overflow: hidden;
              text-overflow: ellipsis;
              max-width: 125px;
              text-align: right;
            }
            .mid {
              display: flex;
              flex-direction: column;
              align-items: center;
              gap: 6px;
            }
            #pip-digits {
              font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
              font-size: 38px;
              font-weight: 700;
              line-height: 1;
              letter-spacing: 0.02em;
              font-variant-numeric: tabular-nums;
              contain: layout style paint;
            }
            .track {
              width: 100%;
              height: 5px;
              border-radius: 999px;
              background: ${trackBg};
              overflow: hidden;
              contain: layout style paint;
            }
            #pip-fill {
              height: 100%;
              width: 100%;
              transform-origin: left center;
              transform: scaleX(${Math.min(100, Math.max(0, initialState.pct)) / 100});
              background: ${accent};
              border-radius: 999px;
            }
            .controls {
              display: flex;
              align-items: center;
              gap: 6px;
            }
            .pip-btn {
              flex: 1;
              border: none;
              border-radius: 7px;
              padding: 6px 10px;
              font-size: 12px;
              font-weight: 600;
              cursor: pointer;
            }
            .pip-btn-start {
              background: ${accent};
              color: ${isDark ? "#151a1e" : "#fffdf9"};
            }
            .pip-btn-stop {
              background: ${isDark ? "rgba(255,255,255,0.12)" : "rgba(45,34,22,0.1)"};
              color: ${fg};
            }
            .pip-btn-close {
              flex: 0 0 auto;
              width: 28px;
              padding: 6px 0;
              background: transparent;
              color: ${muted};
              border: 1px solid ${border};
            }
            .pip-btn-close:hover {
              color: ${fg};
            }
          </style>
        `;

        pipWin.document.body.innerHTML = `
          <div class="top-row">
            <span id="pip-status" class="status ${initialState.isRunning ? "running" : ""}">
              ${initialState.isRunning ? "Đang Bế Quan" : "Sẵn Sàng"}
            </span>
            <span id="pip-meta">${initialState.realmName}</span>
          </div>
          <div class="mid">
            <div id="pip-digits">${initialState.mm}:${initialState.ss}</div>
            <div class="track"><div id="pip-fill"></div></div>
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

        const toggleBtn = pipWin.document.getElementById("pip-toggle-btn");
        toggleBtn?.addEventListener("click", () => {
          actions?.onToggle?.();
        });

        const closeBtn = pipWin.document.getElementById("pip-close-btn");
        closeBtn?.addEventListener("click", () => {
          this.close();
          actions?.onClose?.();
        });

        pipWin.addEventListener("pagehide", () => {
          this.docPipWindow = null;
          this.els = null;
          this.activeMode = null;
          actions?.onClose?.();
        });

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
          this.close();
          actions?.onClose?.();
        });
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
    if (this.docPipWindow && !this.docPipWindow.closed) {
      try {
        this.docPipWindow.close();
      } catch {
        // ignore
      }
    }
    this.docPipWindow = null;
    this.els = null;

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
    this.activeMode = null;
  }
}

export const pipTimer = new AlwaysOnTopTimerController();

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
    const key = `${state.mm}:${state.ss}|${state.pct}|${state.isRunning}|${state.realmName}|${state.theme}`;
    if (key === this.lastCanvasKey) return;
    this.lastCanvasKey = key;

    const ctx = this.canvas.getContext("2d");
    if (!ctx) return;

    const w = this.canvas.width;
    const h = this.canvas.height;
    const isDark =
      state.theme === "night" || state.theme === "crimson" || state.theme === "jade" || state.theme === "bamboo" || state.theme === "frost";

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
        const pipWin = await docPip.requestWindow({ width: 252, height: 148 });
        this.docPipWindow = pipWin;
        this.activeMode = "doc-pip";

        const isDark =
          initialState.theme === "night" ||
          initialState.theme === "crimson" ||
          initialState.theme === "jade" || initialState.theme === "bamboo" || initialState.theme === "frost";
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
              height: 4px;
              background: ${trackBg};
              contain: layout style paint;
            }
            #pip-fill {
              height: 100%;
              width: ${initialPct}%;
              background: ${accent};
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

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

class AlwaysOnTopTimerController {
  private docPipWindow: Window | null = null;
  private canvas: HTMLCanvasElement | null = null;
  private video: HTMLVideoElement | null = null;
  private activeMode: "doc-pip" | "video-pip" | null = null;

  isOpen(): boolean {
    return this.activeMode !== null;
  }

  private drawCanvas(state: PipTimerState) {
    if (!this.canvas) return;
    const ctx = this.canvas.getContext("2d");
    if (!ctx) return;

    const w = this.canvas.width;
    const h = this.canvas.height;
    const isDark = state.theme === "night" || state.theme === "crimson";

    // Background
    ctx.fillStyle = isDark ? "#151a1e" : "#f6f0e4";
    ctx.fillRect(0, 0, w, h);

    // Subtle border
    ctx.strokeStyle = isDark ? "rgba(210,174,102,0.45)" : "rgba(158,50,38,0.35)";
    ctx.lineWidth = 4;
    ctx.strokeRect(6, 6, w - 12, h - 12);

    // Header label
    ctx.fillStyle = isDark ? "#c79f56" : "#9e3226";
    ctx.font = "600 18px Georgia, serif";
    ctx.textAlign = "center";
    ctx.fillText(
      state.isRunning ? "ĐANG BẾ QUAN TỌA THIỀN" : "TĨNH TÂM TIÊN LỘ",
      w / 2,
      40
    );

    // Big countdown digits
    ctx.fillStyle = isDark ? "#f2eadc" : "#1f1a15";
    ctx.font = "700 72px monospace";
    ctx.fillText(`${state.mm}:${state.ss}`, w / 2, 122);

    // Progress bar
    const barX = 36;
    const barY = 148;
    const barW = w - 72;
    const barH = 10;
    ctx.fillStyle = isDark ? "rgba(255,255,255,0.12)" : "rgba(45,34,22,0.12)";
    ctx.beginPath();
    ctx.roundRect(barX, barY, barW, barH, 6);
    ctx.fill();

    ctx.fillStyle = isDark ? "#d2ae66" : "#9e3226";
    ctx.beginPath();
    ctx.roundRect(
      barX,
      barY,
      Math.max(6, (barW * Math.min(100, Math.max(0, state.pct))) / 100),
      barH,
      6
    );
    ctx.fill();

    // Realm footer
    ctx.fillStyle = isDark ? "#b9b1a3" : "#584e43";
    ctx.font = "500 17px sans-serif";
    ctx.fillText(`${state.daoHieu} · ${state.realmName}`, w / 2, 190);
  }

  private renderDocPip(state: PipTimerState) {
    if (!this.docPipWindow || this.docPipWindow.closed) {
      this.activeMode = null;
      this.docPipWindow = null;
      return;
    }
    const doc = this.docPipWindow.document;
    const digitsEl = doc.getElementById("pip-digits");
    const statusEl = doc.getElementById("pip-status");
    const fillEl = doc.getElementById("pip-fill");
    const metaEl = doc.getElementById("pip-meta");
    if (digitsEl) digitsEl.textContent = `${state.mm}:${state.ss}`;
    if (statusEl) {
      statusEl.textContent = state.isRunning
        ? "Đang Bế Quan Tọa Thiền"
        : "Sẵn Sàng Bế Quan";
    }
    if (fillEl) fillEl.style.width = `${state.pct}%`;
    if (metaEl) metaEl.textContent = `${state.daoHieu} · ${state.realmName}`;
  }

  async open(
    initialState: PipTimerState,
    onClose?: () => void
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
        const pipWin = await docPip.requestWindow({ width: 290, height: 170 });
        this.docPipWindow = pipWin;
        this.activeMode = "doc-pip";

        const isDark =
          initialState.theme === "night" || initialState.theme === "crimson";
        pipWin.document.head.innerHTML = `
          <title>Tĩnh Tâm Tiên Lộ</title>
          <style>
            * { box-sizing: border-box; margin: 0; padding: 0; }
            body {
              height: 100vh;
              display: flex;
              flex-direction: column;
              justify-content: center;
              align-items: center;
              gap: 10px;
              padding: 16px;
              background: ${isDark ? "#151a1e" : "#f6f0e4"};
              color: ${isDark ? "#f2eadc" : "#1f1a15"};
              font-family: system-ui, -apple-system, sans-serif;
              border: 2px solid ${isDark ? "rgba(210,174,102,0.45)" : "rgba(158,50,38,0.3)"};
            }
            #pip-status {
              font-size: 12px;
              font-weight: 700;
              letter-spacing: 0.05em;
              text-transform: uppercase;
              color: ${isDark ? "#d2ae66" : "#9e3226"};
            }
            #pip-digits {
              font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
              font-size: 46px;
              font-weight: 700;
              line-height: 1;
              font-variant-numeric: tabular-nums;
            }
            .track {
              width: 100%;
              height: 7px;
              border-radius: 999px;
              background: ${isDark ? "rgba(255,255,255,0.12)" : "rgba(45,34,22,0.12)"};
              overflow: hidden;
            }
            #pip-fill {
              height: 100%;
              width: ${initialState.pct}%;
              background: ${isDark ? "#d2ae66" : "#9e3226"};
              transition: width 0.5s linear;
            }
            #pip-meta {
              font-size: 12px;
              opacity: 0.78;
            }
          </style>
        `;
        pipWin.document.body.innerHTML = `
          <div id="pip-status">${initialState.isRunning ? "Đang Bế Quan Tọa Thiền" : "Sẵn Sàng Bế Quan"}</div>
          <div id="pip-digits">${initialState.mm}:${initialState.ss}</div>
          <div class="track"><div id="pip-fill"></div></div>
          <div id="pip-meta">${initialState.daoHieu} · ${initialState.realmName}</div>
        `;

        pipWin.addEventListener("pagehide", () => {
          this.docPipWindow = null;
          this.activeMode = null;
          onClose?.();
        });

        return { ok: true, mode: "doc-pip" };
      } catch {
        // Fall through to Canvas Video PiP
      }
    }

    // 2. Fallback: Canvas stream + HTMLVideoElement Picture-in-Picture (works in Chrome, Edge, Safari, Opera)
    try {
      const canvas = document.createElement("canvas");
      canvas.width = 400;
      canvas.height = 220;
      this.canvas = canvas;
      this.drawCanvas(initialState);

      const video = document.createElement("video");
      video.muted = true;
      video.playsInline = true;
      video.srcObject = canvas.captureStream(2);
      this.video = video;

      await video.play();
      if (typeof video.requestPictureInPicture === "function") {
        await video.requestPictureInPicture();
        this.activeMode = "video-pip";
        video.addEventListener("leavepictureinpicture", () => {
          this.close();
          onClose?.();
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
          "Không thể mở cửa sổ nổi ngoài tab trong khung iframe này — hãy mở web trên tab trình duyệt riêng (Vercel) để dùng nổi ngoài tab!",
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

    if (typeof document !== "undefined" && document.pictureInPictureElement) {
      document.exitPictureInPicture().catch(() => {});
    }
    if (this.video) {
      this.video.pause();
      this.video.srcObject = null;
      this.video = null;
    }
    this.canvas = null;
    this.activeMode = null;
  }
}

export const pipTimer = new AlwaysOnTopTimerController();

"use client";

import React, { useRef, useState } from "react";
import { NASCENT_FORMS, SPIRIT_ELEMENTS, type UserPreferences } from "@/lib/realms";
import type { FocusSessionItem, UserProfile } from "@/lib/types";
import {
  CloudUpload,
  Download,
  HardDrive,
  Palette,
  Save,
  Sliders,
  Upload,
} from "lucide-react";

interface DongPhuSettingsProps {
  user: UserProfile;
  recentSessions: FocusSessionItem[];
  onRefreshAll: () => Promise<void>;
  onUpdateProfile: (payload: Record<string, unknown>) => Promise<void>;
  onNotify: (msg: string) => void;
}

const THEMES: Array<{
  id: UserPreferences["theme"];
  name: string;
  desc: string;
  swatches: string[];
}> = [
  {
    id: "ink",
    name: "Thủy Mặc Tiên Sơn",
    desc: "Toàn màn hình sơn thủy mây mù cổ phong, thẻ giấy tuyên mờ & viền kim cổ.",
    swatches: ["#efe4ce", "#241911", "#9b2c22", "#a87c32"],
  },
  {
    id: "night",
    name: "Cửu Thiên Tinh Hải",
    desc: "Toàn cảnh tiên sơn đêm trăng khuyết, kính ngọc huyền mặc, kim quang & thanh ngọc.",
    swatches: ["#0a111a", "#f2e8d5", "#d4aa58", "#3ea88b"],
  },
  {
    id: "jade",
    name: "Tử Tiêu Đạo Điện",
    desc: "Núi đêm tím u huyền không chói mắt, kính ngọc trầm sâu, kim quang & tử vân tiên khí.",
    swatches: ["#0d0b1a", "#efe8fa", "#a88bfa", "#deb766"],
  },
  {
    id: "crimson",
    name: "Huyết Nguyệt Ma Tông",
    desc: "Núi đêm ánh huyết nguyệt, sơn mài hắc ám, ấn chu sa rực lửa & vàng đồng.",
    swatches: ["#140a0d", "#f5e7dc", "#c23730", "#d8a352"],
  },
];

export function DongPhuSettings({
  user,
  recentSessions,
  onRefreshAll,
  onUpdateProfile,
  onNotify,
}: DongPhuSettingsProps) {
  const [daoHieu, setDaoHieu] = useState(user.daoHieu);
  const [spiritRoot, setSpiritRoot] = useState(user.spiritRoot);
  const [nascentForm, setNascentForm] = useState(user.nascentForm);
  const [defaultFocusMinutes, setDefaultFocusMinutes] = useState(
    user.preferences.defaultFocusMinutes
  );
  const [shortBreakMinutes, setShortBreakMinutes] = useState(
    user.preferences.shortBreakMinutes
  );
  const [longBreakMinutes, setLongBreakMinutes] = useState(
    user.preferences.longBreakMinutes
  );
  const [strictMode, setStrictMode] = useState(user.preferences.strictMode);
  const [driveWebhookUrl, setDriveWebhookUrl] = useState(
    user.preferences.driveWebhookUrl || ""
  );
  const [autoDriveBackup, setAutoDriveBackup] = useState(
    Boolean(user.preferences.autoDriveBackup)
  );
  const [saving, setSaving] = useState(false);
  const [syncingDrive, setSyncingDrive] = useState(false);
  const [showDriveGuide, setShowDriveGuide] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  React.useEffect(() => {
    setDaoHieu(user.daoHieu);
    setSpiritRoot(user.spiritRoot);
    setNascentForm(user.nascentForm);
    setDefaultFocusMinutes(user.preferences.defaultFocusMinutes);
    setShortBreakMinutes(user.preferences.shortBreakMinutes);
    setLongBreakMinutes(user.preferences.longBreakMinutes);
    setStrictMode(user.preferences.strictMode);
    setDriveWebhookUrl(user.preferences.driveWebhookUrl || "");
    setAutoDriveBackup(Boolean(user.preferences.autoDriveBackup));
  }, [
    user.daoHieu,
    user.spiritRoot,
    user.nascentForm,
    user.preferences.defaultFocusMinutes,
    user.preferences.shortBreakMinutes,
    user.preferences.longBreakMinutes,
    user.preferences.strictMode,
    user.preferences.driveWebhookUrl,
    user.preferences.autoDriveBackup,
  ]);

  async function handleSaveSettings(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await onUpdateProfile({
        daoHieu,
        spiritRoot,
        nascentForm,
        preferences: {
          defaultFocusMinutes,
          shortBreakMinutes,
          longBreakMinutes,
          strictMode,
          driveWebhookUrl,
          autoDriveBackup,
        },
      });
      onNotify("Đã lưu mọi thiết lập Động Phủ!");
    } finally {
      setSaving(false);
    }
  }

  async function handleThemePick(themeId: UserPreferences["theme"]) {
    await onUpdateProfile({ preferences: { theme: themeId } });
    onNotify("Đã chuyển đổi cảnh sắc Động Phủ!");
  }

  async function handleImportJson(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const res = await fetch("/api/backup/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(parsed),
      });
      const data = await res.json();
      if (!res.ok) {
        onNotify(data.error || "Khôi phục thất bại.");
        return;
      }
      onNotify(
        `Khôi phục Ngọc Giản thành công! (${data.restoredSessions} phiên bế quan, ${data.restoredTasks} nhiệm vụ).`
      );
      await onRefreshAll();
    } catch {
      onNotify("File JSON không hợp lệ.");
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  async function handleDriveSync() {
    setSyncingDrive(true);
    try {
      // Save URL first if changed
      if (driveWebhookUrl !== user.preferences.driveWebhookUrl) {
        await onUpdateProfile({ preferences: { driveWebhookUrl } });
      }
      const res = await fetch("/api/backup/drive-sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ webhookUrl: driveWebhookUrl }),
      });
      const data = await res.json();
      if (!res.ok) {
        onNotify(data.error || "Đồng bộ Google Drive thất bại.");
        return;
      }
      onNotify(
        `Đã đẩy bản sao lưu lên Google Drive: ${data.folder}/${data.fileName}`
      );
    } finally {
      setSyncingDrive(false);
    }
  }

  const maxDaily = Math.max(25, ...user.dailyStats.map((d) => d.minutes));

  return (
    <div className="stack-lg">
      {/* Row 1: Theme Picker + Profile & Timer Options */}
      <div className="grid-two-col">
        <section className="surface stack-md">
          <div className="surface-header" style={{ marginBottom: 4 }}>
            <div>
              <h2>Tùy Chọn Giao Diện Động Phủ</h2>
              <p className="surface-subtitle">
                Chuyển đổi tức thì giữa 4 phong cách Tu Tiên khác nhau
              </p>
            </div>
            <Palette size={18} color="var(--accent-gold)" />
          </div>

          <div className="theme-grid">
            {THEMES.map((t) => {
              const active = user.preferences.theme === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  className={`theme-option ${active ? "active" : ""}`}
                  onClick={() => handleThemePick(t.id)}
                  id={`btn-theme-${t.id}`}
                >
                  <div className="row-wrap" style={{ justifyContent: "space-between", width: "100%" }}>
                    <strong style={{ fontSize: "0.92rem" }}>{t.name}</strong>
                    {active && <span className="tag">Đang dùng</span>}
                  </div>
                  <div className="swatch-row">
                    {t.swatches.map((hex) => (
                      <span
                        key={hex}
                        className="swatch"
                        style={{ backgroundColor: hex }}
                      />
                    ))}
                  </div>
                  <span className="list-item-sub">{t.desc}</span>
                </button>
              );
            })}
          </div>
        </section>

        <section className="surface">
          <div className="surface-header">
            <div>
              <h2>Tùy Chỉnh Tu Luyện & Đồng Hồ</h2>
              <p className="surface-subtitle">
                Cá nhân hóa thời lượng, công pháp và luật chơi
              </p>
            </div>
            <Sliders size={18} color="var(--accent-secondary)" />
          </div>

          <form className="stack-md" onSubmit={handleSaveSettings}>
            <div className="field-group">
              <label className="field-label" htmlFor="opt-daohieu">
                Đạo Hiệu
              </label>
              <input
                id="opt-daohieu"
                className="input"
                value={daoHieu}
                onChange={(e) => setDaoHieu(e.target.value)}
              />
            </div>

            <div className="grid-two-col" style={{ gap: 12 }}>
              <div className="field-group">
                <label className="field-label" htmlFor="opt-element">
                  Ngũ Hành Linh Căn
                </label>
                <select
                  id="opt-element"
                  className="select"
                  value={spiritRoot}
                  onChange={(e) => setSpiritRoot(e.target.value)}
                >
                  {SPIRIT_ELEMENTS.map((el) => (
                    <option key={el.code} value={el.code}>
                      {el.name} ({el.technique})
                    </option>
                  ))}
                </select>
              </div>
              <div className="field-group">
                <label className="field-label" htmlFor="opt-nascent">
                  Hình thái Nguyên Anh
                </label>
                <select
                  id="opt-nascent"
                  className="select"
                  value={nascentForm}
                  onChange={(e) => setNascentForm(e.target.value)}
                >
                  {NASCENT_FORMS.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="row-wrap">
              <div className="field-group" style={{ flex: 1, minWidth: 100 }}>
                <label className="field-label" htmlFor="opt-focus-min">
                  Bế quan (phút)
                </label>
                <input
                  id="opt-focus-min"
                  type="number"
                  min={1}
                  max={180}
                  className="input font-mono"
                  value={defaultFocusMinutes}
                  onChange={(e) => setDefaultFocusMinutes(Number(e.target.value) || 25)}
                />
              </div>
              <div className="field-group" style={{ flex: 1, minWidth: 100 }}>
                <label className="field-label" htmlFor="opt-short-min">
                  Điều tức (phút)
                </label>
                <input
                  id="opt-short-min"
                  type="number"
                  min={1}
                  max={60}
                  className="input font-mono"
                  value={shortBreakMinutes}
                  onChange={(e) => setShortBreakMinutes(Number(e.target.value) || 5)}
                />
              </div>
              <div className="field-group" style={{ flex: 1, minWidth: 100 }}>
                <label className="field-label" htmlFor="opt-long-min">
                  Tĩnh dưỡng (phút)
                </label>
                <input
                  id="opt-long-min"
                  type="number"
                  min={5}
                  max={90}
                  className="input font-mono"
                  value={longBreakMinutes}
                  onChange={(e) => setLongBreakMinutes(Number(e.target.value) || 15)}
                />
              </div>
            </div>

            <label
              className="list-item"
              style={{ cursor: "pointer", userSelect: "none" }}
            >
              <div className="list-item-main">
                <div className="list-item-title">
                  Chế độ Nghiêm Khắc (Tẩu Hỏa Nhập Ma)
                </div>
                <div className="list-item-sub">
                  Bật để trừ nhẹ 5% Tu Vi tầng hiện tại nếu bỏ dở giữa chừng — tăng kỷ luật!
                </div>
              </div>
              <input
                type="checkbox"
                checked={strictMode}
                onChange={(e) => setStrictMode(e.target.checked)}
                style={{ width: 18, height: 18 }}
              />
            </label>

            <button
              type="submit"
              className="btn btn-primary"
              disabled={saving}
              id="btn-save-settings"
            >
              <Save size={16} />
              {saving ? "Đang lưu..." : "Lưu Thiết Lập"}
            </button>
          </form>
        </section>
      </div>

      {/* Row 2: Google Drive & JSON Backup (Per User!) */}
      <section className="surface stack-md">
        <div className="surface-header" style={{ marginBottom: 4 }}>
          <div>
            <h2>Ngọc Giản Sao Lưu & Lưu Trữ Google Drive (Theo Từng User)</h2>
            <p className="surface-subtitle">
              Dữ liệu tài khoản <strong>{user.username}</strong> được đóng gói riêng thành file{" "}
              <code>tu-tien-{user.username}-YYYY-MM-DD.json</code> để lưu vĩnh viễn trên Google Drive.
            </p>
          </div>
          <HardDrive size={20} color="var(--accent-primary)" />
        </div>

        <div className="row-wrap">
          <a
            href="/api/backup/export"
            className="btn btn-primary"
            id="btn-export-backup"
            style={{ textDecoration: "none" }}
          >
            <Download size={16} />
            Xuất Ngọc Giản (.json) cho {user.username}
          </a>

          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            style={{ display: "none" }}
            onChange={handleImportJson}
          />
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => fileInputRef.current?.click()}
            id="btn-import-backup"
          >
            <Upload size={16} />
            Khôi Phục Từ File (.json)
          </button>

          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => setShowDriveGuide((v) => !v)}
          >
            {showDriveGuide ? "Ẩn hướng dẫn Google Drive" : "Xem hướng dẫn lưu lên Google Drive"}
          </button>
        </div>

        <div
          className="stack-sm"
          style={{
            paddingTop: 14,
            borderTop: "1px solid var(--border-subtle)",
          }}
        >
          <label className="field-label" htmlFor="drive-url-input">
            Đồng bộ tự động & 1-click lên Google Drive (qua Google Apps Script URL)
          </label>
          <div className="row-wrap">
            <input
              id="drive-url-input"
              className="input"
              style={{ flex: 1, minWidth: 260 }}
              placeholder="Dán URL https://script.google.com/macros/s/.../exec của bạn"
              value={driveWebhookUrl}
              onChange={(e) => setDriveWebhookUrl(e.target.value)}
            />
            <button
              type="button"
              className="btn btn-jade"
              onClick={handleDriveSync}
              disabled={syncingDrive || !driveWebhookUrl.trim()}
              id="btn-drive-sync"
            >
              <CloudUpload size={16} />
              {syncingDrive ? "Đang đẩy lên Drive..." : "Đẩy lên Google Drive"}
            </button>
          </div>

          <label
            className="list-item"
            style={{ cursor: "pointer", userSelect: "none", marginTop: 6 }}
          >
            <div className="list-item-main">
              <div className="list-item-title">
                Tự động sao lưu lên Google Drive sau mỗi phiên Bế Quan & Đột Phá
              </div>
              <div className="list-item-sub">
                Mỗi khi bạn hoàn thành phiên tập trung hoặc lên cảnh giới mới, hệ thống tự động gửi file Ngọc Giản cập nhật mới nhất vào thư mục riêng của bạn trên Drive.
              </div>
            </div>
            <input
              id="toggle-auto-drive-backup"
              type="checkbox"
              checked={autoDriveBackup}
              onChange={async (e) => {
                const checked = e.target.checked;
                setAutoDriveBackup(checked);
                await onUpdateProfile({
                  preferences: {
                    driveWebhookUrl,
                    autoDriveBackup: checked,
                  },
                });
                onNotify(
                  checked
                    ? "Đã bật tự động sao lưu lên Google Drive!"
                    : "Đã tắt tự động sao lưu lên Google Drive."
                );
              }}
              style={{ width: 18, height: 18 }}
            />
          </label>
        </div>

        {showDriveGuide && (
          <div className="alert-box stack-sm">
            <strong>2 cách lưu thông tin từng user lên Google Drive của bạn:</strong>
            <p>
              <strong>Cách 1 (Đơn giản nhất — 0 cấu hình):</strong> Bấm{" "}
              <em>Xuất Ngọc Giản (.json)</em> rồi kéo thả file{" "}
              <code>tu-tien-{user.username}-YYYY-MM-DD.json</code> vào thư mục{" "}
              <code>Pomodoro-Tu-Tien-Backups/{user.username}/</code> trên Google Drive.
            </p>
            <p>
              <strong>Cách 2 (Tự động 1-click thẳng vào Drive):</strong> Vào{" "}
              <code>script.google.com</code> → tạo dự án mới → dán đoạn mã Apps Script trong tài liệu{" "}
              <em>Hướng Dẫn Lưu Google Drive</em> → Deploy dạng Web App (Who has access: Anyone) →
              dán link <code>/exec</code> vào ô phía trên và bấm <em>Đẩy lên Google Drive</em>!
              Mỗi user sẽ tự được tạo 1 thư mục con riêng trong Google Drive của bạn.
            </p>
          </div>
        )}
      </section>

      {/* Row 3: 7-Day Focus Chart + Recent Sessions */}
      <div className="grid-two-col">
        <section className="surface">
          <div className="surface-header">
            <div>
              <h2>Thống Kê 7 Ngày Gần Nhất</h2>
              <p className="surface-subtitle">
                Tổng cộng <strong>{user.totalFocusMinutes} phút</strong> qua{" "}
                <strong>{user.totalCompletedSessions} phiên</strong> bế quan
              </p>
            </div>
          </div>

          <div className="chart-bars">
            {user.dailyStats.map((d) => {
              const pct = Math.round((d.minutes / maxDaily) * 100);
              return (
                <div key={d.date} className="chart-col">
                  <span className="chart-val font-mono">
                    {d.minutes > 0 ? `${d.minutes}p` : ""}
                  </span>
                  <div className="chart-bar-bg">
                    <div
                      className="chart-bar-fill"
                      style={{ height: `${Math.max(3, pct)}%` }}
                    />
                  </div>
                  <span className="chart-label">{d.label}</span>
                </div>
              );
            })}
          </div>
        </section>

        <section className="surface">
          <div className="surface-header">
            <div>
              <h2>Lịch Sử Bế Quan Gần Đây</h2>
              <p className="surface-subtitle">Tối đa 25 phiên gần nhất của bạn</p>
            </div>
          </div>
          <div className="stack-sm" style={{ maxHeight: 240, overflowY: "auto" }}>
            {recentSessions.length === 0 ? (
              <p className="surface-subtitle">
                Chưa có lịch sử bế quan nào. Hãy hoàn thành phiên đầu tiên nhé!
              </p>
            ) : (
              recentSessions.map((s) => (
                <div key={s.id} className="list-item" style={{ padding: "10px 12px" }}>
                  <div className="list-item-main">
                    <div className="list-item-title">
                      {s.mode === "FOCUS" ? "Bế Quan" : "Điều Tức"} {s.plannedMinutes} phút
                      {s.task ? ` · ${s.task.title}` : ""}
                    </div>
                    <div className="list-item-sub">
                      {new Date(s.startedAt).toLocaleString("vi-VN")}
                    </div>
                  </div>
                  <span className="tag">
                    {s.status === "COMPLETED"
                      ? s.expEarned > 0
                        ? `+${s.expEarned} Linh Khí`
                        : "Hoàn thành"
                      : "Xuất quan sớm"}
                  </span>
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
}

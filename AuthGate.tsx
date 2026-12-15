"use client";

import {PasswordField} from "./PasswordFields";
import React, { useEffect, useState } from "react";
import { NASCENT_FORMS, SPIRIT_ELEMENTS } from "@/lib/realms";
import type { FocusSessionItem, SectSummary, UserProfile } from "@/lib/types";
import { Check, Copy, KeyRound, ShieldCheck, Sparkles, UserPlus } from "lucide-react";

export interface AuthPayload {
  user: UserProfile;
  activeSession: FocusSessionItem | null;
  recentSessions: FocusSessionItem[];
}

interface AuthGateProps {
  onAuthenticated: (initialPayload?: AuthPayload, greeting?: boolean) => Promise<void> | void;
}

export function AuthGate({ onAuthenticated }: AuthGateProps) {
  const [greeting,setGreeting] = useState(()=>{try{return localStorage.getItem("tienlo:greeting")!=="no"}catch{return true}});
  const [tab, setTab] = useState<"register" | "login" | "recover">("register");
  const [sects, setSects] = useState<SectSummary[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [recoveryCodeIssued, setRecoveryCodeIssued] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  // Register state
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [daoHieu, setDaoHieu] = useState("");
  const [spiritRoot, setSpiritRoot] = useState("MOC");
  const [nascentForm, setNascentForm] = useState("Đạo Anh");
  const [sectMode, setSectMode] = useState<"existing" | "custom">("existing");
  const [sectId, setSectId] = useState<number | "">("");
  const [customSectName, setCustomSectName] = useState("");
  const [customSectSlogan, setCustomSectSlogan] = useState("");

  // Recover state
  const [recCode, setRecCode] = useState("");
  const [newPassword, setNewPassword] = useState("");

  const submitInFlightRef = React.useRef(false);
  const sectsFetchedRef = React.useRef(false);

  useEffect(() => {
    if (tab !== "register" || sectsFetchedRef.current) return;
    sectsFetchedRef.current = true;
    fetch("/api/sects?summary=1", { cache: "no-store" })
      .then((r) => r.json())
      .then((data) => {
        if (Array.isArray(data.sects)) {
          setSects(data.sects);
          if (data.sects.length > 0) setSectId(data.sects[0].id);
        }
      })
      .catch(() => {
        sectsFetchedRef.current = false;
      });
  }, [tab]);

  async function handleRegister(e: React.FormEvent) {
    e.preventDefault();
    if (submitInFlightRef.current) return;
    submitInFlightRef.current = true;
    setError(null);
    setLoading(true);
    try {
      const payload: Record<string, unknown> = {
        username,
        password,
        daoHieu,
        spiritRoot,
        nascentForm,
      };
      if (sectMode === "custom") {
        payload.customSect = {
          name: customSectName,
          slogan: customSectSlogan,
          element: spiritRoot,
          recruitBots: true,
        };
      } else {
        payload.sectId = sectId;
      }

      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Đăng ký thất bại.");
        setLoading(false);
        return;
      }
      setRecoveryCodeIssued(data.recoveryCode);
    } catch {
      setError("Lỗi kết nối máy chủ.");
    } finally {
      submitInFlightRef.current = false;
      setLoading(false);
    }
  }

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    if (submitInFlightRef.current) return;
    submitInFlightRef.current = true;
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Đăng nhập thất bại.");
        setLoading(false);
        return;
      }
      await onAuthenticated(data?.user?.realm ? (data as AuthPayload) : undefined, greeting);
    } catch {
      setError("Lỗi kết nối máy chủ.");
    } finally {
      submitInFlightRef.current = false;
      setLoading(false);
    }
  }

  async function handleRecover(e: React.FormEvent) {
    e.preventDefault();
    if (submitInFlightRef.current) return;
    submitInFlightRef.current = true;
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/recover", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username,
          recoveryCode: recCode,
          newPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Khôi phục thất bại.");
        setLoading(false);
        return;
      }
      await onAuthenticated();
    } catch {
      setError("Lỗi kết nối máy chủ.");
    } finally {
      submitInFlightRef.current = false;
      setLoading(false);
    }
  }

  function copyRecoveryCode() {
    if (!recoveryCodeIssued) return;
    navigator.clipboard.writeText(recoveryCodeIssued).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <div className="auth-page">
      <section className="auth-art-side">
        <div className="auth-art-bg" />
        <div className="auth-art-scrim" />

        <div className="auth-art-content stack-sm">
          <div className="brand-block">
            <div className="seal-mark">靜</div>
            <div>
              <div className="brand-title">Tĩnh Tâm Tiên Lộ</div>
              <div style={{ fontSize: "0.82rem", opacity: 0.78 }}>
                Pomodoro Tu Tiên Giới
              </div>
            </div>
          </div>
        </div>

        <div className="auth-art-content stack-md" style={{ maxWidth: 440 }}>
          <h1 style={{ fontSize: "2.1rem", lineHeight: 1.25 }}>
            Một phiên tĩnh tâm, một bước gần Tiên đạo.
          </h1>
          <p style={{ opacity: 0.84, fontSize: "0.94rem" }}>
            Chọn đạo hiệu, tìm tông môn và bắt đầu phiên bế quan đầu tiên.
            Mỗi phút tập trung đều tích lũy linh khí trên đường phi thăng.
          </p>
          <div className="row-wrap" style={{ opacity: 0.82, fontSize: "0.83rem" }}>
            <span>• 10 Đại Cảnh Giới (46 tiểu bậc)</span>
            <span>• Đạo hữu ảo cùng học</span>
            <span>• Xuất Ngọc Giản lưu Google Drive</span>
          </div>
          <p
            className="font-serif"
            style={{
              marginTop: 6,
              paddingTop: 12,
              borderTop: "1px solid rgba(226, 196, 132, 0.28)",
              fontSize: "0.86rem",
              fontStyle: "italic",
              color: "#e8cfa0",
              letterSpacing: "0.02em",
            }}
          >
            ✦ Thế giới được vận hành bởi Thiên Đạo mang tên Lewis
          </p>
        </div>
      </section>

      <section className="auth-form-side">
        <div className="auth-card">
          {recoveryCodeIssued ? (
            <div className="stack-md">
              <div className="row-wrap">
                <ShieldCheck size={24} color="var(--accent-secondary)" />
                <h2 style={{ fontSize: "1.3rem" }}>Nhập Môn Thành Công!</h2>
              </div>
              <p className="surface-subtitle">
                Vì hệ thống không cần Gmail, đây là <strong>Ngọc Bài Khôi Phục</strong>{" "}
                hiển thị duy nhất một lần để bạn đặt lại mật khẩu nếu sau này quên.
                Hãy sao chép và cất vào Google Drive hoặc ghi chú cá nhân:
              </p>
              <div className="code-block" style={{ fontSize: "1.15rem", textAlign: "center", letterSpacing: "0.08em" }}>
                {recoveryCodeIssued}
              </div>
              <div className="row-wrap" style={{ justifyContent: "space-between" }}>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={copyRecoveryCode}
                  id="btn-copy-recovery"
                >
                  {copied ? <Check size={16} /> : <Copy size={16} />}
                  {copied ? "Đã sao chép" : "Sao chép Ngọc Bài"}
                </button>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => onAuthenticated(undefined, true)}
                  id="btn-enter-dongphu"
                >
                  <Sparkles size={16} />
                  Vào Động Phủ Tu Luyện
                </button>
              </div>
            </div>
          ) : (
            <div className="stack-md">
              <div className="mode-switch" style={{ width: "100%", marginBottom: 4 }}>
                <button
                  type="button"
                  className={`mode-btn ${tab === "register" ? "active" : ""}`}
                  style={{ flex: 1 }}
                  onClick={() => {
                    setTab("register");
                    setError(null);
                  }}
                  id="tab-auth-register"
                >
                  Tạo Tài Khoản
                </button>
                <button
                  type="button"
                  className={`mode-btn ${tab === "login" ? "active" : ""}`}
                  style={{ flex: 1 }}
                  onClick={() => {
                    setTab("login");
                    setError(null);
                  }}
                  id="tab-auth-login"
                >
                  Đăng Nhập
                </button>
                <button
                  type="button"
                  className={`mode-btn ${tab === "recover" ? "active" : ""}`}
                  style={{ flex: 1 }}
                  onClick={() => {
                    setTab("recover");
                    setError(null);
                  }}
                  id="tab-auth-recover"
                >
                  Khôi Phục
                </button>
              </div>

              {error && <div className="alert-box alert-error">{error}</div>}

              {tab === "register" && (
                <form className="stack-md" onSubmit={handleRegister}>
                  <div className="grid-two-col" style={{ gap: 12 }}>
                    <div className="field-group">
                      <label className="field-label" htmlFor="reg-username">
                        Tên đăng nhập (không dấu)
                      </label>
                      <input
                        id="reg-username"
                        className="input"
                        placeholder="vd: thanhtam99"
                        value={username}
                        onChange={(e) => setUsername(e.target.value)}
                        required
                      />
                    </div>
                    <div className="field-group">
                      <label className="field-label" htmlFor="reg-password">
                        Mật khẩu
                      </label>
                      <PasswordField
                        id="reg-password"
                        autoComplete="new-password"
                        className="input"
                        placeholder="Tối thiểu 4 ký tự"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        required
                      />
                    </div>
                  </div>

                  <div className="field-group">
                    <label className="field-label" htmlFor="reg-daohieu">
                      Đạo Hiệu (tên hiển thị trong Tu Tiên Giới)
                    </label>
                    <input
                      id="reg-daohieu"
                      className="input"
                      placeholder="vd: Thanh Phong Đạo Nhân"
                      value={daoHieu}
                      onChange={(e) => setDaoHieu(e.target.value)}
                      required
                    />
                  </div>

                  <div className="grid-two-col" style={{ gap: 12 }}>
                    <div className="field-group">
                      <label className="field-label" htmlFor="reg-element">
                        Ngũ Hành Linh Căn (Luyện Khí)
                      </label>
                      <select
                        id="reg-element"
                        className="select"
                        value={spiritRoot}
                        onChange={(e) => setSpiritRoot(e.target.value)}
                      >
                        {SPIRIT_ELEMENTS.map((el) => (
                          <option key={el.code} value={el.code}>
                            {el.name} — {el.technique}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="field-group">
                      <label className="field-label" htmlFor="reg-nascent">
                        Định hướng Nguyên Anh
                      </label>
                      <select
                        id="reg-nascent"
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

                  <div className="field-group">
                    <span className="field-label">Lựa chọn Tông Môn</span>
                    <div className="row-wrap">
                      <button
                        type="button"
                        className={`preset-chip ${sectMode === "existing" ? "active" : ""}`}
                        onClick={() => setSectMode("existing")}
                      >
                        Bái nhập Tông Môn có sẵn
                      </button>
                      <button
                        type="button"
                        className={`preset-chip ${sectMode === "custom" ? "active" : ""}`}
                        onClick={() => setSectMode("custom")}
                      >
                        Tự Khai Tông Lập Phái
                      </button>
                    </div>
                  </div>

                  {sectMode === "existing" ? (
                    <div className="field-group">
                      <select
                        id="reg-sect"
                        className="select"
                        value={sectId}
                        onChange={(e) => setSectId(Number(e.target.value))}
                      >
                        {sects.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name} ({s.memberCount ?? 0} đạo hữu) — {s.slogan}
                          </option>
                        ))}
                      </select>
                    </div>
                  ) : (
                    <div className="stack-sm">
                      <input
                        id="reg-custom-sect-name"
                        className="input"
                        placeholder="Tên Tông Môn của bạn (vd: Tinh Thần Các)"
                        value={customSectName}
                        onChange={(e) => setCustomSectName(e.target.value)}
                        required
                      />
                      <input
                        id="reg-custom-sect-slogan"
                        className="input"
                        placeholder="Tôn chỉ Tông Môn (tùy chọn)"
                        value={customSectSlogan}
                        onChange={(e) => setCustomSectSlogan(e.target.value)}
                      />
                      <div className="list-item-sub">
                        Hệ thống sẽ tự động chiêu mộ 2 đệ tử Bot đầu tiên đồng hành cùng Tông Môn của bạn.
                      </div>
                    </div>
                  )}

                  <button
                    type="submit"
                    className="btn btn-primary"
                    disabled={loading}
                    id="btn-submit-register"
                    style={{ width: "100%" }}
                  >
                    <UserPlus size={17} />
                    {loading ? "Đang khắc tên vào Tiên Bảng..." : "Tạo Tài Khoản & Nhập Môn Ngay"}
                  </button>
                </form>
              )}

              {tab === "login" && (
                <form className="stack-md" onSubmit={handleLogin}>
                  <div className="field-group">
                    <label className="field-label" htmlFor="login-username">
                      Tên đăng nhập
                    </label>
                    <input
                      id="login-username"
                      className="input"
                      placeholder="Nhập tên đăng nhập của bạn"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      required
                    />
                  </div>
                  <div className="field-group">
                    <label className="field-label" htmlFor="login-password">
                      Mật khẩu
                    </label>
                    <PasswordField
                      id="login-password"
                      autoComplete="current-password"
                      className="input"
                      placeholder="Nhập mật khẩu"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      required
                    />
                  </div>
                  <label className="greeting-choice">
                    <input type="checkbox" checked={greeting} disabled={loading} onChange={e=>{
                      const checked=e.currentTarget.checked;
                      setGreeting(checked);
                      try {localStorage.setItem("tienlo:greeting",checked?"yes":"no")} catch {}
                    }}/>
                    <span>Phát lời chào của Lewis khi đăng nhập<small>Ghi nhớ trên trình duyệt này</small></span>
                  </label>
                  <button
                    type="submit"
                    className="btn btn-primary"
                    disabled={loading}
                    id="btn-submit-login"
                    style={{ width: "100%" }}
                  >
                    {loading ? "Đang mở Động Phủ..." : "Đăng Nhập Động Phủ"}
                  </button>
                </form>
              )}

              {tab === "recover" && (
                <form className="stack-md" onSubmit={handleRecover}>
                  <p className="surface-subtitle">
                    Dùng <strong>Ngọc Bài Khôi Phục</strong> đã nhận khi đăng ký để đặt mật khẩu mới (không cần Gmail).
                  </p>
                  <div className="field-group">
                    <label className="field-label" htmlFor="rec-username">
                      Tên đăng nhập
                    </label>
                    <input
                      id="rec-username"
                      className="input"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      required
                    />
                  </div>
                  <div className="field-group">
                    <label className="field-label" htmlFor="rec-code">
                      Mã Ngọc Bài Khôi Phục (XXXX-XXXX-XXXX)
                    </label>
                    <input
                      id="rec-code"
                      className="input font-mono"
                      placeholder="VD: AB3K-9PQ2-MN7X"
                      value={recCode}
                      onChange={(e) => setRecCode(e.target.value)}
                      required
                    />
                  </div>
                  <div className="field-group">
                    <label className="field-label" htmlFor="rec-newpass">
                      Mật khẩu mới
                    </label>
                    <PasswordField
                      id="rec-newpass"
                      autoComplete="new-password"
                      className="input"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      required
                    />
                  </div>
                  <button
                    type="submit"
                    className="btn btn-jade"
                    disabled={loading}
                    id="btn-submit-recover"
                    style={{ width: "100%" }}
                  >
                    <KeyRound size={16} />
                    {loading ? "Đang xác nhận..." : "Đặt Lại Mật Khẩu"}
                  </button>
                </form>
              )}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}

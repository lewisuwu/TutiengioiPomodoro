import {seal} from "./seal16";
import { prisma } from "./prisma";
import { getRealmByLevel, parsePreferences } from "./realms";

export async function buildUserBackupPayload(userId: string) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: {
      sect: true,
      tasks: { orderBy: { createdAt: "asc" } },
      focusSessions: { orderBy: { startedAt: "asc" } },
    },
  });

  if (!user) return null;

  const payload={
    schemaVersion: "1.0",
    exportedAt: new Date().toISOString(),
    user: {
      username: user.username,
      daoHieu: user.daoHieu,
      spiritRoot: user.spiritRoot,
      nascentForm: user.nascentForm,
      realmLevel: user.realmLevel,
      realmName: getRealmByLevel(user.realmLevel).fullName,
      currentExp: user.currentExp,
      spiritStones: user.spiritStones,
      streakDays: user.streakDays,
      lastFocusDate: user.lastFocusDate,
      preferences: parsePreferences(user.preferences),
      createdAt: user.createdAt,
    },
    sect: user.sect
      ? {
          name: user.sect.name,
          slogan: user.sect.slogan,
          element: user.sect.element,
          accentColor: user.sect.accentColor,
          isCustom: user.sect.isCustom,
        }
      : null,
    tasks: user.tasks.map((t) => ({
      title: t.title,
      category: t.category,
      targetSessions: t.targetSessions,
      completedSessions: t.completedSessions,
      status: t.status,
      createdAt: t.createdAt,
    })),
    focusSessions: user.focusSessions.filter(s=>s.status!=="IN_PROGRESS").map((s) => ({
      mode: s.mode,subjectCode:s.subjectCode,companionCode:s.companionCode,
      plannedMinutes: s.plannedMinutes,
      startedAt: s.startedAt,
      endedAt: s.endedAt,
      status: s.status,
      expEarned: s.expEarned,
      stonesEarned: s.stonesEarned,
      contributionEarned: s.contributionEarned,
    })),
  };
  return {...payload,signature:seal(userId,payload)};
}

export function isValidAppsScriptUrl(url: string): boolean {
  return (
    url.startsWith("https://script.google.com/") ||
    url.startsWith("https://script.googleusercontent.com/")
  );
}

export async function syncUserBackupToDrive(
  userId: string,
  overrideUrl?: string
): Promise<{
  ok: boolean;
  fileName?: string;
  folder?: string;
  fileUrl?: string | null;
  error?: string;
}> {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) return { ok: false, error: "Không tìm thấy dữ liệu user." };

  const prefs = parsePreferences(user.preferences);
  const webhookUrl = String(overrideUrl || prefs.driveWebhookUrl || "").trim();

  if (!webhookUrl || !isValidAppsScriptUrl(webhookUrl)) {
    return {
      ok: false,
      error:
        "Vui lòng nhập đường dẫn Google Apps Script Web App hợp lệ (bắt đầu bằng https://script.google.com/...).",
    };
  }

  const payload = await buildUserBackupPayload(user.id);
  if (!payload) return { ok: false, error: "Không thể đóng gói Ngọc Giản." };

  const upstream = await fetch(webhookUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });

  const text = await upstream.text();
  let result: Record<string, unknown> = {};
  try {
    result = JSON.parse(text);
  } catch {
    result = { raw: text.slice(0, 200) };
  }

  if (!upstream.ok || result.ok === false) {
    return {
      ok: false,
      error: String(result.error || "Google Apps Script trả về lỗi."),
    };
  }

  return {
    ok: true,
    fileName: String(result.fileName || `tu-tien-${user.username}.json`),
    folder: String(
      result.folder || `Pomodoro-Tu-Tien-Backups/${user.username}`
    ),
    fileUrl: typeof result.fileUrl === "string" ? result.fileUrl : null,
  };
}

/**
 * Triggers automatic Google Drive backup silently if the user enabled
 * `autoDriveBackup` and configured a valid Google Apps Script URL.
 */
export async function maybeAutoBackupToDrive(userId: string): Promise<boolean> {
  try {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { preferences: true },
    });
    if (!user) return false;
    const prefs = parsePreferences(user.preferences);
    if (!prefs.autoDriveBackup || !isValidAppsScriptUrl(prefs.driveWebhookUrl.trim())) {
      return false;
    }
    const res = await syncUserBackupToDrive(userId);
    return res.ok;
  } catch (err) {
    console.error("Auto Drive backup failed (non-fatal):", err);
    return false;
  }
}

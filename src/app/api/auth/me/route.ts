import { revisionOf, validProfile } from "@/lib/gpaPersistence";
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { recordUserJoinedOnce } from "@/lib/joinDedup";
import { prisma } from "@/lib/prisma";
import { parsePreferences } from "@/lib/realms";
import { buildUserSessionPayload } from "@/lib/userProfile";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET(request: Request) {
  const headers = { "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0" };
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ user: null }, { headers });
    }

    const persisted = JSON.parse(user.preferences);
    if (!persisted || typeof persisted !== "object" || Array.isArray(persisted)) {
      return NextResponse.json({error:"Cần phục hồi thiết lập."}, {status:409, headers});
    }
    const isBoot = new URL(request.url).searchParams.get("boot") === "1";

    if (isBoot && !user.isBot) {
      const isThienDao = user.username.toLowerCase() === "lewis";
      void recordUserJoinedOnce({
        userId: user.id,
        sectName: user.sect?.name ?? null,
        message: isThienDao
          ? "Thiên Đạo Lewis vừa xuất trần!"
          : `Đạo hữu ${user.daoHieu} vừa quay trở lại tu luyện!`,
        cooldownMs: 90_000,
      }).catch(() => {});
    }

    const payload = await buildUserSessionPayload(user);
    return NextResponse.json(payload, { headers });
  } catch (err) {
    console.error("GET /api/auth/me error:", err);
    return NextResponse.json({ error: "Lỗi máy chủ." }, { status: 500, headers });
  }
}

export async function PATCH(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Chưa đăng nhập." }, { status: 401 });
    }

    const raw = await request.text();
    if (raw.length > 2_000_000) return NextResponse.json({error: "Dữ liệu quá lớn."}, {status: 413});
    const body = JSON.parse(raw);
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return NextResponse.json({error: "Yêu cầu không hợp lệ."}, {status: 400});
    }
    if (body.expectedAccount !== undefined && body.expectedAccount !== user.id) {
      return NextResponse.json({error: "Tài khoản đã thay đổi."}, {status:403});
    }
    const stored = JSON.parse(user.preferences);
    if (!stored || typeof stored !== "object" || Array.isArray(stored)) {
      return NextResponse.json({error: "Cần phục hồi thiết lập."}, {status: 409});
    }
    if (body.preferences && Object.hasOwn(body.preferences, "gpaProfile")) {
      const profile = body.preferences.gpaProfile;
      if (body.expectedAccount !== user.id) {
        return NextResponse.json({error: "Tài khoản đã thay đổi. Hãy đăng nhập lại."}, {status: 403});
      }
      if (!validProfile(profile) || !profile.revision || typeof profile.revision !== "string" ||
          !/^[a-f0-9-]{36}$/i.test(profile.revision) || typeof profile.updatedAt !== "string" ||
          !Number.isFinite(Date.parse(profile.updatedAt))) {
        return NextResponse.json({error: "Bảng điểm hoặc mã phiên bản không hợp lệ."}, {status: 422});
      }
      let snapshot = user.preferences;
      for (let attempt = 0; attempt < 4; attempt++) {
        const prefs = JSON.parse(snapshot);
        const current = revisionOf(prefs.gpaProfile);
        if (profile.revision === current && JSON.stringify(profile) === JSON.stringify(prefs.gpaProfile)) {
          return NextResponse.json({ok: true, revision: current});
        }
        if (profile.revision === current || body.baseRevision !== current) break;
        const result = await prisma.user.updateMany({
          where: { id: user.id, preferences: snapshot },
          data: { preferences: JSON.stringify({...prefs, gpaProfile: profile}) },
        });
        if (result.count === 1) return NextResponse.json({ok: true, revision: profile.revision});
        snapshot = (await prisma.user.findUniqueOrThrow({where: {id:user.id}, select:{preferences:true}})).preferences;
      }
      return NextResponse.json({error: "Xung đột phiên bản. Bảng điểm trên máy chủ đã thay đổi."}, {status:409});
    }
    const currentPrefs = parsePreferences(user.preferences);
    const requestedDailyGoal = Number(body.preferences?.dailyGoalMinutes);
    const nextPrefs = body.preferences
      ? { ...currentPrefs, ...body.preferences,
          smartCalendarCache: currentPrefs.smartCalendarCache,
          smartCalendarRateWindow: currentPrefs.smartCalendarRateWindow,
          aiAdvisorRateWindow: currentPrefs.aiAdvisorRateWindow,
          cancelCount: currentPrefs.cancelCount,
          cancelCountResetDate: currentPrefs.cancelCountResetDate,
          cancelCountResetCycleStart: currentPrefs.cancelCountResetCycleStart,
          dailyGoalMinutes: body.preferences.dailyGoalMinutes === undefined
            ? currentPrefs.dailyGoalMinutes
            : Number.isFinite(requestedDailyGoal)
              ? Math.max(1, Math.min(1440, Math.round(requestedDailyGoal)))
              : currentPrefs.dailyGoalMinutes,
          dailyGoalStreak: currentPrefs.dailyGoalStreak,
          dailyGoalLastAchievedDate: currentPrefs.dailyGoalLastAchievedDate,
          dailyGoalHistory: currentPrefs.dailyGoalHistory,
          mortalMinutesDone: currentPrefs.mortalMinutesDone }
      : currentPrefs;

    const daoHieu =
      typeof body.daoHieu === "string" && body.daoHieu.trim().length >= 2
        ? body.daoHieu.trim().slice(0, 32)
        : user.daoHieu;

    const spiritRoot =
      typeof body.spiritRoot === "string"
        ? body.spiritRoot.toUpperCase()
        : user.spiritRoot;

    const nascentForm =
      typeof body.nascentForm === "string" && body.nascentForm.trim()
        ? body.nascentForm.trim()
        : user.nascentForm;

    const updated = await prisma.user.update({
      where: { id: user.id, preferences: user.preferences },
      data: {
        daoHieu,
        spiritRoot,
        nascentForm,
        preferences: JSON.stringify(nextPrefs),
      },
      include: { sect: true },
    });

    return NextResponse.json({
      ok: true,
      preferences: parsePreferences(updated.preferences),
      daoHieu: updated.daoHieu,
      spiritRoot: updated.spiritRoot,
      nascentForm: updated.nascentForm,
    });
  } catch (err) {
    if (err instanceof SyntaxError) return NextResponse.json({error: "JSON không hợp lệ."}, {status:400});
    if (err && typeof err === "object" && "code" in err && err.code === "P2025") {
      return NextResponse.json({error: "Thiết lập vừa thay đổi. Vui lòng thử lại."}, {status:409});
    }
    return NextResponse.json(
      { error: "Không thể cập nhật thiết lập." },
      { status: 500 }
    );
  }
}

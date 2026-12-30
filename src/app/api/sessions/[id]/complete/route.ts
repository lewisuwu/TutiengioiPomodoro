import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  getVietnamDateKey,
  calculateFocusExp,
  getNextRealm,
  parsePreferences,
} from "@/lib/realms";
import { maybeAutoBackupToDrive } from "@/lib/driveBackup";

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Chưa đăng nhập." }, { status: 401 });
    }

    const { id } = await context.params;
    const session = await prisma.focusSession.findFirst({
      where: { id, userId: user.id },
    });

    if (!session) {
      return NextResponse.json(
        { error: "Không tìm thấy phiên bế quan." },
        { status: 404 },
      );
    }

    if(session.pausedAt)return NextResponse.json({error:"Phiên đang tạm dừng."},{status:400});
    if (session.status !== "IN_PROGRESS") {
      return NextResponse.json(
        { error: "Phiên bế quan này đã kết thúc trước đó." },
        { status: 409 },
      );
    }

    const now = new Date();
    const elapsedSeconds = Math.floor(
      (now.getTime() - session.startedAt.getTime()) / 1000,
    );
    const requiredSeconds = Math.max(10, session.plannedMinutes * 60 - 10);

    if (elapsedSeconds < requiredSeconds) {
      return NextResponse.json(
        {
          error: `Chưa đủ thời gian bế quan (còn thiếu ${requiredSeconds - elapsedSeconds} giây).`,
        },
        { status: 400 },
      );
    }

    let expEarned = 0;
    let stonesEarned = 0;
    let contributionEarned = 0;
    let newStreak = user.streakDays;
    let newLastFocusDate = user.lastFocusDate;

    if (session.mode === "FOCUS") {
      const todayIso = getVietnamDateKey(now);
      const yesterdayIso = getVietnamDateKey(
        new Date(now.getTime() - 86400000),
      );

      if (user.lastFocusDate === todayIso) {
        newStreak = Math.max(1, user.streakDays);
      } else if (user.lastFocusDate === yesterdayIso) {
        newStreak = user.streakDays + 1;
      } else {
        newStreak = 1;
      }
      newLastFocusDate = todayIso;

      // 15 minutes = 50 Linh Khí (proportional); every full 30 minutes awards random 0..50 Linh Thạch
      expEarned = calculateFocusExp(session.plannedMinutes);
      const thirtyMinBlocks = Math.floor(session.plannedMinutes / 30);
      stonesEarned = 0;
      for (let i = 0; i < thirtyMinBlocks; i++) {
        stonesEarned += Math.floor(Math.random() * 51);
      }
      contributionEarned = Math.max(
        5,
        Math.round(session.plannedMinutes * 1.2),
      );
    }

    const result = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "User" WHERE id=${user.id} FOR UPDATE`;
      const latest=await tx.user.findUniqueOrThrow({where:{id:user.id}});
      const claim = await tx.focusSession.updateMany({
        where: { id: session.id, status: "IN_PROGRESS", pausedAt:null,startedAt:session.startedAt },
        data: {
          status: "COMPLETED",
          endedAt: now,
          expEarned,
          stonesEarned,
          contributionEarned,
        },
      });
      if (!claim.count)
        return NextResponse.json(
          { error: "Phiên đã được xử lý ở cửa sổ khác." },
          { status: 409 },
        );

      if (session.mode === "FOCUS") {
        const prefs = parsePreferences(latest.preferences);
        const dailyGoalMinutes = Math.max(1, Math.min(1440, Math.round(prefs.dailyGoalMinutes || 400)));
        const todayKey = getVietnamDateKey(now);
        const historyStart = new Date(
          `${getVietnamDateKey(new Date(now.getTime() - 29 * 86400000))}T00:00:00+07:00`,
        );
        const goalWindowSessions = await tx.focusSession.findMany({
          where: {
            userId: user.id,
            status: "COMPLETED",
            mode: "FOCUS",
            endedAt: { gte: historyStart, lte: now },
          },
          select: { endedAt: true, plannedMinutes: true },
        });
        const minutesByVietnamDate = new Map<string, number>();
        for (const completedSession of goalWindowSessions) {
          if (!completedSession.endedAt) continue;
          const dateKey = getVietnamDateKey(completedSession.endedAt);
          minutesByVietnamDate.set(dateKey, (minutesByVietnamDate.get(dateKey) ?? 0) + completedSession.plannedMinutes);
        }
        const previousGoalHistory = new Map((prefs.dailyGoalHistory ?? []).map((entry) => [entry.date, entry] as const));
        const nextGoalHistory = Array.from({ length: 30 }, (_, index) => {
          const dateKey = getVietnamDateKey(new Date(now.getTime() - (29 - index) * 86400000));
          const previous = previousGoalHistory.get(dateKey);
          const goalMinutes = dateKey === todayKey ? dailyGoalMinutes : previous?.goalMinutes ?? dailyGoalMinutes;
          const minutes = minutesByVietnamDate.get(dateKey) ?? 0;
          return { date: dateKey, minutes, goalMinutes, achieved: minutes >= goalMinutes };
        });
        const historyByDate = new Map(nextGoalHistory.map((entry) => [entry.date, entry] as const));
        const todayAchieved = historyByDate.get(todayKey)?.achieved ?? false;
        const yesterdayKey = getVietnamDateKey(new Date(now.getTime() - 86400000));
        let streakDate = todayAchieved ? todayKey : yesterdayKey;
        let goalStreak = 0;
        let streakStartDate = streakDate;
        while (goalStreak < 30) {
          const entry = historyByDate.get(streakDate);
          if (!entry?.achieved) break;
          goalStreak += 1;
          streakStartDate = streakDate;
          streakDate = getVietnamDateKey(new Date(new Date(`${streakDate}T12:00:00+07:00`).getTime() - 86400000));
        }
        const resetCancelCount = goalStreak >= 4 && prefs.cancelCountResetCycleStart !== streakStartDate;
        const nextCancelCount = resetCancelCount ? 0 : prefs.cancelCount;

        let nextRealmLevel = latest.realmLevel;
        let restoredFromMortal = false;
        let nextMortalMinutes = prefs.mortalMinutesDone || 0;

        if (latest.realmLevel === 0) {
          nextMortalMinutes += session.plannedMinutes;
          if (nextMortalMinutes >= 30) {
            nextRealmLevel = 1; // Re-enter Luyện Khí Tầng 1!
            nextMortalMinutes = 0;
            restoredFromMortal = true;
          }
        }

        const updatedUser = await tx.user.update({
          where: { id: user.id, preferences: latest.preferences },
          data: {
            realmLevel: nextRealmLevel,
            currentExp: { increment: expEarned },
            spiritStones: { increment: stonesEarned },
            streakDays: newStreak,
            lastFocusDate: newLastFocusDate,
            preferences: JSON.stringify({
              ...prefs,
              cancelCount: nextCancelCount,
              ...(resetCancelCount ? { cancelCountResetDate: todayKey, cancelCountResetCycleStart: streakStartDate } : {}),
              dailyGoalMinutes,
              dailyGoalStreak: goalStreak,
              dailyGoalLastAchievedDate: todayAchieved ? todayKey : historyByDate.get(yesterdayKey)?.achieved ? yesterdayKey : prefs.dailyGoalLastAchievedDate,
              dailyGoalHistory: nextGoalHistory,
              mortalMinutesDone: nextMortalMinutes,
            }),
          },
        });

        if (session.taskId) {
          await tx.task.update({
            where: { id: session.taskId },
            data: { completedSessions: { increment: 1 } },
          });
        }

        if (user.sectId) {
          await tx.sect.update({
            where: { id: user.sectId },
            data: { totalContribution: { increment: contributionEarned } },
          });
        }

        await tx.worldLog.create({
          data: {
            userId: user.id,
            sectName: user.sect?.name ?? null,
            eventType: restoredFromMortal ? "BREAKTHROUGH" : "SESSION_DONE",
            message: restoredFromMortal
              ? `Đạo hữu ${user.daoHieu} đã hoàn thành đủ 30 phút tĩnh tâm, khôi phục linh căn tái nhập Luyện Khí Tầng 1!`
              : `${user.daoHieu} (${user.sect?.name ?? "Tán Tu"}) hoàn thành ${session.plannedMinutes} phút bế quan, thu hoạch +${expEarned} Linh Khí và +${contributionEarned} Cống Hiến.`,
          },
        });

        const nextRealm = getNextRealm(updatedUser.realmLevel);
        const canBreakthrough =
          updatedUser.realmLevel > 0 && nextRealm
            ? updatedUser.currentExp >= nextRealm.requiredExp
            : false;

        return NextResponse.json({
          ok: true,
          mode: session.mode,
          expEarned,
          stonesEarned,
          contributionEarned,
          newExp: updatedUser.currentExp,
          streakDays: newStreak,
          canBreakthrough,
          restoredFromMortal,
          cancelCount: nextCancelCount,
          cancelCountReset: resetCancelCount,
          dailyGoalMinutes,
          dailyGoalStreak: goalStreak,
          dailyGoalAchievedToday: todayAchieved,
          dailyGoalHistory: nextGoalHistory.slice(-4),
          mortalMinutesDone: nextMortalMinutes,
        });
      }

      return NextResponse.json({
        ok: true,
        mode: session.mode,
        expEarned: 0,
        stonesEarned: 0,
        contributionEarned: 0,
        canBreakthrough: false,
      });
    });
    if (result.ok && session.mode === "FOCUS")
      void maybeAutoBackupToDrive(user.id);
    return result;
  } catch (err) {
    console.error("Complete session error:", err);
    return NextResponse.json(
      { error: "Không thể hoàn thành phiên bế quan." },
      { status: 500 },
    );
  }
}

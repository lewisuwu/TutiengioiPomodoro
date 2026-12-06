import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  getNextRealm,
  getRealmByLevel,
  parsePreferences,
  REALMS,
} from "@/lib/realms";

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user || user.username.toLowerCase() !== "lewis") {
      return NextResponse.json(
        { error: "Chỉ có Thiên Đạo (Lewis) mới có quyền vận dụng pháp tắc này!" },
        { status: 403 }
      );
    }

    const body = await request.json();
    const action = String(body.action || "");
    const prefs = parsePreferences(user.preferences);

    if (action === "set_realm") {
      const targetLevel = Math.max(
        0,
        Math.min(REALMS.length, Math.floor(Number(body.level) || 0))
      );
      const targetRealm = getRealmByLevel(targetLevel);
      await prisma.user.update({
        where: { id: user.id },
        data: {
          realmLevel: targetLevel,
          currentExp: targetRealm.requiredExp,
          preferences: JSON.stringify({
            ...prefs,
            mortalMinutesDone: targetLevel === 0 ? 0 : prefs.mortalMinutesDone,
          }),
        },
      });
      return NextResponse.json({
        ok: true,
        message: `Đã điều chỉnh cảnh giới sang ${targetRealm.fullName}!`,
      });
    }

    if (action === "fill_next_realm") {
      const next = getNextRealm(user.realmLevel);
      if (!next) {
        return NextResponse.json({
          ok: true,
          message: "Đã đạt cảnh giới tối đa Tiên Giới!",
        });
      }
      await prisma.user.update({
        where: { id: user.id },
        data: {
          realmLevel: Math.max(1, user.realmLevel),
          currentExp: Math.max(user.currentExp, next.requiredExp),
        },
      });
      return NextResponse.json({
        ok: true,
        message: `Đã đổ đầy ${next.requiredExp.toLocaleString("vi-VN")} Linh Khí — sẵn sàng đột phá ${next.fullName}!`,
      });
    }

    if (action === "add_exp") {
      const amount = Math.floor(Number(body.amount) || 0);
      const nextExp = Math.max(0, user.currentExp + amount);
      await prisma.user.update({
        where: { id: user.id },
        data: { currentExp: nextExp },
      });
      return NextResponse.json({
        ok: true,
        message: `Linh Khí hiện tại: ${nextExp.toLocaleString("vi-VN")}.`,
      });
    }

    if (action === "add_stones") {
      const amount = Math.floor(Number(body.amount) || 0);
      const nextStones = Math.max(0, user.spiritStones + amount);
      await prisma.user.update({
        where: { id: user.id },
        data: { spiritStones: nextStones },
      });
      return NextResponse.json({
        ok: true,
        message: `Linh Thạch hiện tại: ${nextStones.toLocaleString("vi-VN")}.`,
      });
    }

    if (action === "set_stats") {
      const nextCancel =
        typeof body.cancelCount === "number"
          ? Math.max(0, Math.min(20, Math.floor(body.cancelCount)))
          : prefs.cancelCount;
      const nextMortalMins =
        typeof body.mortalMinutesDone === "number"
          ? Math.max(0, Math.min(30, Math.floor(body.mortalMinutesDone)))
          : prefs.mortalMinutesDone;
      const nextStreak =
        typeof body.streakDays === "number"
          ? Math.max(0, Math.floor(body.streakDays))
          : user.streakDays;

      await prisma.user.update({
        where: { id: user.id },
        data: {
          streakDays: nextStreak,
          preferences: JSON.stringify({
            ...prefs,
            cancelCount: nextCancel,
            mortalMinutesDone: nextMortalMins,
          }),
        },
      });
      return NextResponse.json({
        ok: true,
        message: `Đã cập nhật: Hủy=${nextCancel}/15, Phàm Nhân=${nextMortalMins}/30p, Chuỗi=${nextStreak} ngày.`,
      });
    }

    if (action === "broadcast_log") {
      const message = String(body.message || "").trim().slice(0, 180);
      if (!message) {
        return NextResponse.json({ error: "Nhập nội dung truyền âm." }, { status: 400 });
      }
      const eventType =
        body.eventType === "USER_JOINED" ? "USER_JOINED" : "BREAKTHROUGH";
      await prisma.worldLog.create({
        data: {
          userId: user.id,
          sectName: "Thiên Đạo",
          eventType,
          message,
        },
      });
      return NextResponse.json({
        ok: true,
        message: `Đã phát truyền âm Thiên Đạo: "${message}"`,
      });
    }

    return NextResponse.json({ error: "Hành động không hợp lệ." }, { status: 400 });
  } catch (err) {
    console.error("Thien Dao API error:", err);
    return NextResponse.json({ error: "Lỗi Thiên Đạo." }, { status: 500 });
  }
}

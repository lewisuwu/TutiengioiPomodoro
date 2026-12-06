import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  getBreakthroughSuccessRate,
  getNextRealm,
  getRealmByLevel,
} from "@/lib/realms";
import { maybeAutoBackupToDrive } from "@/lib/driveBackup";

export async function POST() {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Chưa đăng nhập." }, { status: 401 });
    }

    if (user.realmLevel <= 0) {
      return NextResponse.json(
        {
          error:
            "Đạo hữu hiện là Phàm Nhân — cần hoàn thành đủ 30 phút Pomodoro tập trung để tái nhập Luyện Khí Tầng 1!",
        },
        { status: 400 }
      );
    }

    const currentRealm = getRealmByLevel(user.realmLevel);
    const nextRealm = getNextRealm(user.realmLevel);

    if (!nextRealm) {
      return NextResponse.json(
        { error: "Đạo hữu đã đạt đỉnh phong Tiên Giới!" },
        { status: 400 }
      );
    }

    if (user.currentExp < nextRealm.requiredExp) {
      return NextResponse.json(
        {
          error: `Tu Vi chưa đủ! Cần ${nextRealm.requiredExp.toLocaleString("vi-VN")} Linh Khí để xung kích ${nextRealm.fullName}.`,
        },
        { status: 400 }
      );
    }

    // Rule 2: Success rate scales down at higher realms
    const successRate = getBreakthroughSuccessRate(nextRealm.level);
    const roll = Math.random() * 100;
    const success = roll < successRate;

    if (success) {
      const isMajorBreakthrough = nextRealm.majorIndex > currentRealm.majorIndex;
      const bonusStones = isMajorBreakthrough ? 100 : 25;
      const bonusContribution = isMajorBreakthrough ? 150 : 30;

      const updated = await prisma.user.update({
        where: { id: user.id },
        data: {
          realmLevel: nextRealm.level,
          spiritStones: { increment: bonusStones },
        },
      });

      if (user.sectId) {
        await prisma.sect.update({
          where: { id: user.sectId },
          data: { totalContribution: { increment: bonusContribution } },
        });
      }

      await prisma.worldLog.create({
        data: {
          userId: user.id,
          sectName: user.sect?.name ?? null,
          eventType: "BREAKTHROUGH",
          message: isMajorBreakthrough
            ? `Vạn cổ kỳ quan! ${user.daoHieu} (${user.sect?.name ?? "Tán Tu"}) vượt qua thiên lôi, hoa sen nở rộ tiến giai ${nextRealm.fullName}!`
            : `${user.daoHieu} (${user.sect?.name ?? "Tán Tu"}) độ kiếp thành công, đột phá lên ${nextRealm.fullName}!`,
        },
      });

      void maybeAutoBackupToDrive(user.id);

      return NextResponse.json({
        ok: true,
        success: true,
        successRate,
        newRealm: nextRealm,
        isMajorBreakthrough,
        bonusStones,
        bonusContribution,
        realmLevel: updated.realmLevel,
      });
    } else {
      // Breakthrough failed -> struck by heavenly lightning, drop 1 realm level!
      const droppedLevel = Math.max(1, user.realmLevel - 1);
      const droppedRealm = getRealmByLevel(droppedLevel);
      const expAfterPenalty = Math.max(
        droppedRealm.requiredExp,
        Math.round(user.currentExp * 0.8)
      );

      await prisma.user.update({
        where: { id: user.id },
        data: {
          realmLevel: droppedLevel,
          currentExp: expAfterPenalty,
        },
      });

      await prisma.worldLog.create({
        data: {
          userId: user.id,
          sectName: user.sect?.name ?? null,
          eventType: "DEVIATION",
          message: `Lôi kiếp vô tình! ${user.daoHieu} đột phá ${nextRealm.fullName} thất bại (tỉ lệ ${successRate}%), bị thiên lôi đánh tơi tả hạ xuống ${droppedRealm.fullName}!`,
        },
      });

      void maybeAutoBackupToDrive(user.id);

      return NextResponse.json({
        ok: true,
        success: false,
        successRate,
        droppedRealm,
        targetRealm: nextRealm,
        realmLevel: droppedLevel,
      });
    }
  } catch (err) {
    console.error("Breakthrough error:", err);
    return NextResponse.json(
      { error: "Không thể đột phá lúc này." },
      { status: 500 }
    );
  }
}

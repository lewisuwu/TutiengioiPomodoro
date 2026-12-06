import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getNextRealm, getRealmByLevel } from "@/lib/realms";
import { maybeAutoBackupToDrive } from "@/lib/driveBackup";

export async function POST() {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Chưa đăng nhập." }, { status: 401 });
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
          error: `Tu Vi chưa đủ! Cần ${nextRealm.requiredExp} Linh Khí để đột phá ${nextRealm.fullName}.`,
        },
        { status: 400 }
      );
    }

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
          ? `Vạn cổ kỳ quan! ${user.daoHieu} (${user.sect?.name ?? "Tán Tu"}) vượt qua đại bình cảnh, chính thức bước vào ${nextRealm.fullName}!`
          : `${user.daoHieu} (${user.sect?.name ?? "Tán Tu"}) đột phá thành công lên ${nextRealm.fullName}!`,
      },
    });

    void maybeAutoBackupToDrive(user.id);

    return NextResponse.json({
      ok: true,
      newRealm: nextRealm,
      isMajorBreakthrough,
      bonusStones,
      bonusContribution,
      realmLevel: updated.realmLevel,
    });
  } catch (err) {
    console.error("Breakthrough error:", err);
    return NextResponse.json(
      { error: "Không thể đột phá lúc này." },
      { status: 500 }
    );
  }
}

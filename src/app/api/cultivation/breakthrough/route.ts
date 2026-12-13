import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  BREAKTHROUGH_BOOST_STEP_PCT,
  getBreakthroughStoneCostPer5Pct,
  getBreakthroughSuccessRate,
  getNextRealm,
  getRealmByLevel,
} from "@/lib/realms";
import { maybeAutoBackupToDrive } from "@/lib/driveBackup";

export async function POST(request: Request) {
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
        { status: 400 },
      );
    }

    const currentRealm = getRealmByLevel(user.realmLevel);
    const nextRealm = getNextRealm(user.realmLevel);

    if (!nextRealm) {
      return NextResponse.json(
        { error: "Đạo hữu đã đạt đỉnh phong Tiên Giới!" },
        { status: 400 },
      );
    }

    if (user.currentExp < nextRealm.requiredExp) {
      return NextResponse.json(
        {
          error: `Tu Vi chưa đủ! Cần ${nextRealm.requiredExp.toLocaleString("vi-VN")} Linh Khí để xung kích ${nextRealm.fullName}.`,
        },
        { status: 400 },
      );
    }

    let requestedSteps = 0;
    try {
      const body = await request.json();
      if (
        body &&
        typeof body.boostSteps === "number" &&
        Number.isFinite(body.boostSteps)
      ) {
        requestedSteps = Math.max(0, Math.floor(body.boostSteps));
      }
    } catch {
      // Empty body is fine (0 boost)
    }

    const baseRate = Math.round(getBreakthroughSuccessRate(nextRealm.level));
    const costPerStep = getBreakthroughStoneCostPer5Pct(nextRealm.level);
    const maxUsefulSteps = Math.ceil(
      Math.max(0, 100 - baseRate) / BREAKTHROUGH_BOOST_STEP_PCT,
    );
    const boostSteps = Math.min(requestedSteps, maxUsefulSteps);
    const stonesSpent = boostSteps * costPerStep;

    if (stonesSpent > user.spiritStones) {
      return NextResponse.json(
        {
          error: `Không đủ Linh Thạch! Cần ${stonesSpent.toLocaleString("vi-VN")} Linh Thạch (hiện có ${user.spiritStones.toLocaleString("vi-VN")}).`,
        },
        { status: 400 },
      );
    }

    const boostPct = boostSteps * BREAKTHROUGH_BOOST_STEP_PCT;
    const successRate = Math.min(100, baseRate + boostPct);

    // >80% auto-succeeds; <=80% rolls RNG
    const success = successRate > 80 ? true : Math.random() * 100 < successRate;

    const result = await prisma.$transaction(async (tx) => {
      const [live] = await tx.$queryRaw<
        Array<{ realmLevel: number; currentExp: number; spiritStones: number }>
      >`SELECT "realmLevel","currentExp","spiritStones" FROM "User" WHERE id=${user.id} FOR UPDATE`;
      if (
        !live ||
        live.realmLevel !== user.realmLevel ||
        live.currentExp !== user.currentExp ||
        live.spiritStones !== user.spiritStones
      )
        return NextResponse.json(
          { error: "Tiến trình đã thay đổi. Hãy đồng bộ lại." },
          { status: 409 },
        );
      if (success) {
        const isMajorBreakthrough =
          nextRealm.majorIndex > currentRealm.majorIndex;
        const bonusStones = isMajorBreakthrough ? 100 : 25;
        const bonusContribution = isMajorBreakthrough ? 150 : 30;
        const netStonesDelta = bonusStones - stonesSpent;

        const updated = await tx.user.update({
          where: { id: user.id },
          data: {
            realmLevel: nextRealm.level,
            spiritStones: { increment: netStonesDelta },
          },
        });

        if (user.sectId) {
          await tx.sect.update({
            where: { id: user.sectId },
            data: { totalContribution: { increment: bonusContribution } },
          });
        }

        await tx.worldLog.create({
          data: {
            userId: user.id,
            sectName: user.sect?.name ?? null,
            eventType: "BREAKTHROUGH",
            message: `Đạo hữu ${user.daoHieu} đã đột phá thành công lên ${nextRealm.fullName}!`,
          },
        });

        return NextResponse.json({
          ok: true,
          success: true,
          currentExp: updated.currentExp,
          successRate,
          stonesSpent,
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
          Math.round(user.currentExp * 0.8),
        );

        await tx.user.update({
          where: { id: user.id },
          data: {
            realmLevel: droppedLevel,
            currentExp: expAfterPenalty,
            ...(stonesSpent > 0
              ? { spiritStones: { decrement: stonesSpent } }
              : {}),
          },
        });

        await tx.worldLog.create({
          data: {
            userId: user.id,
            sectName: user.sect?.name ?? null,
            eventType: "DEVIATION",
            message: `Đạo hữu ${user.daoHieu} đột phá thất bại, bị thiên kiếp đánh tơi tả!`,
          },
        });

        return NextResponse.json({
          ok: true,
          success: false,
          currentExp: expAfterPenalty,
          successRate,
          stonesSpent,
          droppedRealm,
          targetRealm: nextRealm,
          realmLevel: droppedLevel,
        });
      }
    });
    if (result.ok) void maybeAutoBackupToDrive(user.id);
    return result;
  } catch (err) {
    console.error("Breakthrough error:", err);
    return NextResponse.json(
      { error: "Không thể đột phá lúc này." },
      { status: 500 },
    );
  }
}

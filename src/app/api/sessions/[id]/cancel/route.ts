import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getRealmByLevel, parsePreferences } from "@/lib/realms";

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
      where: { id, userId: user.id, status: "IN_PROGRESS" },
    });

    if (!session) {
      return NextResponse.json({ ok: true, expLost: 0, demoted: false });
    }

    const result = await prisma.$transaction(async (tx) => {
      const claim = await tx.focusSession.updateMany({
        where: { id: session.id, status: "IN_PROGRESS" },
        data: {
          status: "FAILED",
          endedAt: new Date(),
        },
      });
      if (!claim.count)
        return NextResponse.json(
          { error: "Phiên đã được xử lý ở cửa sổ khác." },
          { status: 409 },
        );

      const prefs = parsePreferences(user.preferences);
      let expLost = 0;
      let demoted = false;
      let becameMortal = false;
      let newRealmLevel = user.realmLevel;
      let newExp = user.currentExp;
      let nextCancelCount = prefs.cancelCount || 0;
      let nextMortalMinutes = prefs.mortalMinutesDone || 0;

      if (session.mode === "FOCUS") {
        nextCancelCount += 1;

        // Optional strict mode EXP loss
        if (prefs.strictMode && user.realmLevel > 0) {
          const currentRealm = getRealmByLevel(user.realmLevel);
          const excessExp = Math.max(
            0,
            user.currentExp - currentRealm.requiredExp,
          );
          expLost = Math.min(
            excessExp,
            Math.max(15, Math.round(excessExp * 0.05)),
          );
          newExp = Math.max(0, newExp - expLost);
        }

        // Rule 1: Canceling more than 15 times -> drop 2 realm levels (or fall to Mortal level 0)
        if (nextCancelCount > 15) {
          demoted = true;
          nextCancelCount = 0;

          if (user.realmLevel <= 2) {
            newRealmLevel = 0; // Phàm Nhân
            newExp = 0;
            becameMortal = true;
            nextMortalMinutes = 0;
          } else {
            newRealmLevel = user.realmLevel - 2;
            const demotedRealm = getRealmByLevel(newRealmLevel);
            newExp = Math.min(newExp, demotedRealm.requiredExp);
          }

          const demotedRealmInfo = getRealmByLevel(newRealmLevel);
          await tx.worldLog.create({
            data: {
              userId: user.id,
              sectName: user.sect?.name ?? null,
              eventType: "DEVIATION",
              message: becameMortal
                ? `Đạo hữu ${user.daoHieu} hủy bế quan quá 15 lần, đạo tâm sụp đổ bị đọa xuống làm Phàm Nhân! Phải hoàn thành 30 phút Pomodoro mới có thể tái nhập Tiên Lộ.`
                : `Đạo hữu ${user.daoHieu} hủy bế quan quá 15 lần, tẩu hỏa nhập ma bị hạ 2 bậc xuống ${demotedRealmInfo.fullName}!`,
            },
          });
        }

        await tx.user.update({
          where: { id: user.id, preferences: user.preferences },
          data: {
            realmLevel: newRealmLevel,
            currentExp: newExp,
            preferences: JSON.stringify({
              ...prefs,
              cancelCount: nextCancelCount,
              mortalMinutesDone: nextMortalMinutes,
            }),
          },
        });
      }

      return NextResponse.json({
        ok: true,
        mode: session.mode,
        countedAsCancel: session.mode === "FOCUS",
        expLost,
        cancelCount: nextCancelCount,
        demoted,
        becameMortal,
        newRealmName: getRealmByLevel(newRealmLevel).fullName,
      });
    });
    return result;
  } catch (err) {
    console.error("Cancel session error:", err);
    return NextResponse.json(
      { error: "Không thể hủy phiên bế quan." },
      { status: 500 },
    );
  }
}

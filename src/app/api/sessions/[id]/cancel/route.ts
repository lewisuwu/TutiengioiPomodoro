import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getRealmByLevel, parsePreferences } from "@/lib/realms";

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> }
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
      return NextResponse.json({ ok: true, expLost: 0 });
    }

    await prisma.focusSession.update({
      where: { id: session.id },
      data: {
        status: "FAILED",
        endedAt: new Date(),
      },
    });

    const prefs = parsePreferences(user.preferences);
    let expLost = 0;

    if (session.mode === "FOCUS" && prefs.strictMode) {
      const currentRealm = getRealmByLevel(user.realmLevel);
      const excessExp = Math.max(0, user.currentExp - currentRealm.requiredExp);
      expLost = Math.min(excessExp, Math.max(15, Math.round(excessExp * 0.05)));
      if (expLost > 0) {
        await prisma.user.update({
          where: { id: user.id },
          data: { currentExp: { decrement: expLost } },
        });
      }
      await prisma.worldLog.create({
        data: {
          userId: user.id,
          sectName: user.sect?.name ?? null,
          eventType: "DEVIATION",
          message: `${user.daoHieu} đạo tâm dao động giữa chừng (Tẩu Hỏa Nhập Ma), hao tổn ${expLost} Linh Khí.`,
        },
      });
    }

    return NextResponse.json({ ok: true, expLost });
  } catch (err) {
    console.error("Cancel session error:", err);
    return NextResponse.json(
      { error: "Không thể hủy phiên bế quan." },
      { status: 500 }
    );
  }
}

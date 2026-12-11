import { prisma } from "@/lib/prisma";

const globalForJoinDedup = globalThis as unknown as {
  __ttJoinLockMap?: Map<string, number>;
};

function getJoinLockMap(): Map<string, number> {
  if (!globalForJoinDedup.__ttJoinLockMap) {
    globalForJoinDedup.__ttJoinLockMap = new Map<string, number>();
  }
  return globalForJoinDedup.__ttJoinLockMap;
}

/**
 * Atomically checks (in-process synchronous lock + DB cooldown window) whether
 * a USER_JOINED broadcast should be recorded, preventing duplicate pop-ups
 * caused by React StrictMode double-mounts, login + boot=1 overlap, or rapid refreshes.
 */
export async function recordUserJoinedOnce(params: {
  userId: string;
  sectName: string | null;
  message: string;
  cooldownMs: number;
}): Promise<boolean> {
  const { userId, sectName, message, cooldownMs } = params;
  const nowMs = Date.now();
  const lockMap = getJoinLockMap();
  const lastMemMs = lockMap.get(userId) || 0;

  if (nowMs - lastMemMs < cooldownMs) {
    return false;
  }

  // Claim lock synchronously before any await so concurrent requests cannot race
  lockMap.set(userId, nowMs);

  try {
    const recentDbJoin = await prisma.worldLog.findFirst({
      where: {
        userId,
        eventType: "USER_JOINED",
        createdAt: { gte: new Date(nowMs - cooldownMs) },
      },
      select: { id: true, createdAt: true },
    });

    if (recentDbJoin) {
      lockMap.set(userId, recentDbJoin.createdAt.getTime());
      return false;
    }

    await prisma.worldLog.create({
      data: {
        userId,
        sectName,
        eventType: "USER_JOINED",
        message,
        createdAt: new Date(nowMs),
      },
    });
    return true;
  } catch (err) {
    // Release lock on unexpected DB failure
    if (lockMap.get(userId) === nowMs) {
      lockMap.delete(userId);
    }
    console.error("recordUserJoinedOnce error:", err);
    return false;
  }
}

export function clearUserJoinLock(userId: string) {
  getJoinLockMap().delete(userId);
}

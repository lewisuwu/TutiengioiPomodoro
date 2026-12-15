import { prisma } from "./prisma";
import { calculateFocusExp, getNextRealm, getRealmByLevel } from "./realms";
import { BotProfile, ensureWorldSeeded } from "./seedData";

function parseBotProfile(raw: string | null): BotProfile {
  const fallback: BotProfile = {
    archetype: "STEADY",
    activeStartHour: 8,
    activeEndHour: 22,
    preferredMinutes: 25,
    sessionsPerHourChance: 0.5,
    title: "Tán Tu",
  };
  if (!raw) return fallback;
  try {
    return { ...fallback, ...JSON.parse(raw) };
  } catch {
    return fallback;
  }
}

function deterministicHash(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h) / 2147483647;
}

export interface ActiveMeditatingBot {
  id: string;
  daoHieu: string;
  sectName: string;
  sectColor: string;
  realmName: string;
  tier: string;
  archetype: string;
  plannedMinutes: number;
  elapsedSeconds: number;
  remainingSeconds: number;
  activityText: string;
}

const MEDITATION_PHRASES = [
  "Đang vận chuyển chu thiên hấp thu linh khí",
  "Đang bế quan ổn định đan điền",
  "Đang nghiền ngẫm cổ tịch tâm pháp",
  "Đang tọa thiền tĩnh tâm trừ tạp niệm",
  "Đang điều tức chuẩn bị xung kích bình cảnh",
];

let lastWorldSimMs = 0;

/**
 * Lazy Simulation Engine:
 * Runs only when a user opens/syncs the app (zero 24/7 server cost).
 * Catches up all Bot cultivators from their `lastSimulatedAt` up to `now`.
 */
export async function simulateWorldBots(): Promise<void> {
  await ensureWorldSeeded();

  const nowMs = Date.now();
  if (nowMs - lastWorldSimMs < 30_000) return;
  lastWorldSimMs = nowMs;

  const now = new Date(nowMs);
  const bots = await prisma.user.findMany({
    where: { isBot: true },
    select: {
      id: true,
      daoHieu: true,
      botProfile: true,
      sectId: true,
      realmLevel: true,
      currentExp: true,
      spiritStones: true,
      lastSimulatedAt: true,
      sect: { select: { name: true } },
    },
  });

  const sectContribDeltas = new Map<number, number>();
  const botUpdates: Array<ReturnType<typeof prisma.user.update>> = [];
  const newLogs: Array<{
    userId: string;
    sectName: string | null;
    eventType: string;
    message: string;
    createdAt: Date;
  }> = [];

  for (const bot of bots) {
    const elapsedMinutes = Math.floor(
      (now.getTime() - bot.lastSimulatedAt.getTime()) / 60000
    );
    // Simulate smoothly every 3+ minutes so Bots visibly progress during a study session
    if (elapsedMinutes < 3) continue;

    // Cap catch-up window to 48 hours so bots don't jump impossibly far after a long hiatus
    const cappedMinutes = Math.min(elapsedMinutes, 60 * 48);
    const profile = parseBotProfile(bot.botProfile);
    const possibleSlots = Math.max(1, Math.min(10, Math.floor(cappedMinutes / 30)));

    let earnedExp = 0;
    let earnedStones = 0;
    let earnedContribution = 0;
    let completedCount = 0;

    for (let slot = 0; slot < possibleSlots; slot++) {
      const slotTime = new Date(
        bot.lastSimulatedAt.getTime() + (slot + 1) * 45 * 60000
      );
      const hour = slotTime.getHours();
      const inActiveWindow =
        profile.activeStartHour <= profile.activeEndHour
          ? hour >= profile.activeStartHour && hour <= profile.activeEndHour
          : hour >= profile.activeStartHour || hour <= profile.activeEndHour;

      const roll = deterministicHash(`${bot.id}-${slotTime.getTime()}`);
      const threshold = inActiveWindow
        ? profile.sessionsPerHourChance
        : profile.sessionsPerHourChance * 0.25;

      if (roll < threshold) {
        const mins = profile.preferredMinutes;
        const exp = calculateFocusExp(mins);
        const contrib = Math.round(mins * 1.2);
        earnedExp += exp;
        earnedStones += Math.max(5, Math.round(mins / 2));
        earnedContribution += contrib;
        completedCount++;

        if (completedCount === 1 && roll < threshold * 0.55) {
          newLogs.push({
            userId: bot.id,
            sectName: bot.sect?.name ?? "Tán Tu",
            eventType: "SESSION_DONE",
            message: `${bot.daoHieu} (${bot.sect?.name ?? "Tán Tu"}) hoàn thành ${mins} phút bế quan, hấp thu +${exp} Linh Khí.`,
            createdAt: slotTime,
          });
        }
      } else if (profile.archetype === "CASUAL" && roll > 0.94) {
        newLogs.push({
          userId: bot.id,
          sectName: bot.sect?.name ?? "Tán Tu",
          eventType: "DEVIATION",
          message: `${bot.daoHieu} (${bot.sect?.name ?? "Tán Tu"}) giữa chừng phân tâm, suýt tẩu hỏa nhập ma nên phải tạm xuất quan điều tức.`,
          createdAt: slotTime,
        });
      }
    }

    const nextExp = bot.currentExp + earnedExp;
    let nextLevel = bot.realmLevel;

    // Auto breakthrough for bots when crossing EXP thresholds
    while (true) {
      const nextRealm = getNextRealm(nextLevel);
      if (!nextRealm || nextExp < nextRealm.requiredExp) break;
      nextLevel = nextRealm.level;
      newLogs.push({
        userId: bot.id,
        sectName: bot.sect?.name ?? "Tán Tu",
        eventType: "BREAKTHROUGH",
        message: `Thiên địa dị tượng! ${bot.daoHieu} (${bot.sect?.name ?? "Tán Tu"}) đã đột phá thành công lên ${nextRealm.fullName}!`,
        createdAt: now,
      });
    }

    botUpdates.push(
      prisma.user.update({
        where: { id: bot.id },
        data: {
          currentExp: nextExp,
          spiritStones: bot.spiritStones + earnedStones,
          realmLevel: nextLevel,
          lastSimulatedAt: now,
        },
      })
    );

    if (bot.sectId && earnedContribution > 0) {
      sectContribDeltas.set(
        bot.sectId,
        (sectContribDeltas.get(bot.sectId) ?? 0) + earnedContribution
      );
    }
  }

  const sectUpdates = Array.from(sectContribDeltas.entries()).map(([sectId, delta]) =>
    prisma.sect.update({
      where: { id: sectId },
      data: { totalContribution: { increment: delta } },
    })
  );

  if (botUpdates.length > 0 || sectUpdates.length > 0) {
    await prisma.$transaction([...botUpdates, ...sectUpdates]);
  }

  // Insert up to 12 most recent generated logs
  const sortedLogs = newLogs
    .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
    .slice(0, 12);

  if (sortedLogs.length > 0) {
    await prisma.worldLog.createMany({
      data: sortedLogs,
    });
  }

  // Keep WorldLog table tidy (max 80 latest entries)
  const totalLogs = await prisma.worldLog.count();
  if (totalLogs > 80) {
    const oldestToKeep = await prisma.worldLog.findMany({
      orderBy: { createdAt: "desc" },
      skip: 80,
      select: { id: true },
    });
    if (oldestToKeep.length > 0) {
      await prisma.worldLog.deleteMany({
        where: { id: { in: oldestToKeep.map((l) => l.id) } },
      });
    }
  }
}

/**
 * Generates a realistic live list of Bots currently meditating right now
 * based on deterministic time blocks so their timers stay consistent across refreshes!
 */
export async function getActiveMeditatingBots(): Promise<ActiveMeditatingBot[]> {
  const bots = await prisma.user.findMany({
    where: { isBot: true },
    select: {
      id: true,
      daoHieu: true,
      botProfile: true,
      realmLevel: true,
      sect: { select: { name: true, accentColor: true } },
    },
  });

  const nowSec = Math.floor(Date.now() / 1000);
  const currentHour = new Date().getHours();
  const active: ActiveMeditatingBot[] = [];

  for (const bot of bots) {
    const profile = parseBotProfile(bot.botProfile);
    const cycleSec = (profile.preferredMinutes + 10) * 60; // study + short rest cycle
    const offset = Math.floor(deterministicHash(bot.id) * cycleSec);
    const posInCycle = (nowSec + offset) % cycleSec;
    const studySec = profile.preferredMinutes * 60;

    // Show bots that are currently inside the study portion of their cycle
    const isPeakHour =
      profile.activeStartHour <= profile.activeEndHour
        ? currentHour >= profile.activeStartHour && currentHour <= profile.activeEndHour
        : currentHour >= profile.activeStartHour || currentHour <= profile.activeEndHour;

    if (posInCycle < studySec && (isPeakHour || deterministicHash(bot.id + currentHour) > 0.45)) {
      const realm = getRealmByLevel(bot.realmLevel);
      const phraseIdx = Math.floor(
        deterministicHash(`${bot.id}-${Math.floor(nowSec / 1800)}`) *
          MEDITATION_PHRASES.length
      );
      active.push({
        id: bot.id,
        daoHieu: bot.daoHieu,
        sectName: bot.sect?.name ?? "Tán Tu",
        sectColor: bot.sect?.accentColor ?? "#2E6F5E",
        realmName: realm.fullName,
        tier: realm.tier,
        archetype: profile.archetype,
        plannedMinutes: profile.preferredMinutes,
        elapsedSeconds: posInCycle,
        remainingSeconds: studySec - posInCycle,
        activityText: MEDITATION_PHRASES[phraseIdx],
      });
    }
  }

  return active.slice(0, 8);
}

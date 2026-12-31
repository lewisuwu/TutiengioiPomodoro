import type { ElementInfo, RealmStage, UserPreferences } from "./realms";

export interface SectSummary {
  id: number;
  name: string;
  slogan: string;
  element: string;
  accentColor: string;
  isCustom: boolean;
  founderUsername: string | null;
  totalContribution: number;
  memberCount?: number;
  rank?: number;
}

export interface UserProfile {
  id: string;
  username: string;
  daoHieu: string;
  isThienDao?: boolean;
  spiritRoot: string;
  elementInfo: ElementInfo;
  nascentForm: string;
  sectId: number | null;
  sect: SectSummary | null;
  realmLevel: number;
  realm: RealmStage;
  nextRealm: RealmStage | null;
  canBreakthrough: boolean;
  currentExp: number;
  spiritStones: number;
  streakDays: number;
  lastFocusDate: string | null;
  preferences: UserPreferences;
  createdAt: string;
  totalFocusMinutes: number;
  totalCompletedSessions: number;
  dailyStats: Array<{ date: string; label: string; minutes: number }>;
}

export interface TaskItem {
  id: string;
  title: string;
  category: string;
  subject?: string | null;
  topic?: string | null;
  classificationSource?: "UNCLASSIFIED" | "AI" | "MANUAL";
  classificationConfidence?: number | null;
  targetSessions: number;
  completedSessions: number;
  status: "TODO" | "DONE";
  createdAt: string;
}

export interface FocusSessionItem {
  pausedAt?: string | null; subjectCode?:string|null; companionCode?:string|null;
  id: string;
  mode: "FOCUS" | "SHORT_BREAK" | "LONG_BREAK";
  plannedMinutes: number;
  startedAt: string;
  endedAt: string | null;
  status: "IN_PROGRESS" | "COMPLETED" | "FAILED";
  expEarned: number;
  stonesEarned: number;
  contributionEarned: number;
  taskId: string | null;
  task?: { id: string; title: string } | null;
}

export interface ActiveBotItem {
  id: string;
  daoHieu: string;
  sectName: string;
  sectColor: string;
  realmName: string;
  tier: string;
  archetype: string;
  isRealUser?: boolean;
  plannedMinutes: number;
  elapsedSeconds: number;
  remainingSeconds: number;
  activityText: string;
}

export interface CultivatorRankItem {
  rank: number;
  id: string;
  username: string;
  daoHieu: string;
  isBot: boolean;
  sectName: string;
  sectColor: string;
  realmLevel: number;
  realmName: string;
  tier: string;
  currentExp: number;
  streakDays: number;
}

export interface WorldLogItem {
  id: string;
  sectName: string | null;
  eventType: string;
  message: string;
  createdAt: string;
}

export interface MemberDailyPoint {
  date: string;
  label: string;
  minutes: number;
}

export interface RealMemberItem {
  id: string;
  username: string;
  daoHieu: string;
  sectName: string;
  sectColor: string;
  realmName: string;
  tier: string;
  currentExp: number;
  streakDays: number;
  createdAt: string;
  lastActiveAt?: string | null;
  totalFocusMinutes?: number;
  totalCompletedSessions?: number;
  dayMinutes?: number;
  weekMinutes?: number;
  monthMinutes?: number;
  dailySeries?: MemberDailyPoint[];
}

export interface RecentLoginItem {
  userId: string;
  daoHieu: string;
  timestamp: number;
}

export interface DailyQuoteItem {
  id: string;
  dateKey: string;
  message: string;
  author: string;
  createdAt: string;
}

export interface WorldSyncData {
  syncedAt: string;
  activeBots: ActiveBotItem[];
  sectLeaderboard: SectSummary[];
  cultivatorLeaderboard: CultivatorRankItem[];
  realMembers: RealMemberItem[];
  worldLogs: WorldLogItem[];
  recentLogins?: RecentLoginItem[];
  dailyQuote?: DailyQuoteItem | null;
}

export type TruyenAmStyle =
  | "ancient_scroll"
  | "imperial_gold"
  | "jade_slip"
  | "violet_thunder"
  | "crimson_edict";

export interface TruyenAmConfig {
  style: TruyenAmStyle;
  title: string;
  seal: string;
  durationSec: number; // 0 = stay until manually closed
  align?: "left" | "center";
}

export interface BroadcastItem {
  id: string;
  userId: string | null;
  eventType: string;
  message: string;
  createdAt: string;
  isThienDao?: boolean;
  truyenAmConfig?: TruyenAmConfig | null;
}

export interface BroadcastResponse {
  broadcasts: BroadcastItem[];
}

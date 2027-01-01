export type RealmTier = "Hạ Cảnh Giới" | "Trung Cảnh Giới" | "Thượng Cảnh Giới" | "Tiên Giới";

export interface RealmStage {
  level: number;
  majorIndex: number; // 1..10
  majorName: string;
  subName: string;
  fullName: string;
  tier: RealmTier;
  requiredExp: number; // Total cumulative EXP required to reach this level
  lore: string;
  breakthroughNote: string;
}

export interface ElementInfo {
  code: string;
  name: string;
  technique: string;
  description: string;
  color: string;
}

export const SPIRIT_ELEMENTS: ElementInfo[] = [
  {
    code: "MOC",
    name: "Mộc Linh Căn",
    technique: "Trường Xuân Công",
    description: "Sinh cơ bền bỉ, hồi phục đạo tâm nhanh, phù hợp tu luyện đường dài.",
    color: "#2E6F5E",
  },
  {
    code: "KIM",
    name: "Kim Linh Căn",
    technique: "Thanh Trúc Phong Vân Kiếm",
    description: "Sắc bén quyết đoán, tập trung cao độ cắt đứt tạp niệm.",
    color: "#A67C37",
  },
  {
    code: "THUY",
    name: "Thủy Linh Căn",
    technique: "Huyền Băng Tĩnh Tâm Quyết",
    description: "Tâm tĩnh như mặt hồ thu, bền bỉ lắng đọng qua từng phiên bế quan.",
    color: "#2C6582",
  },
  {
    code: "HOA",
    name: "Hỏa Linh Căn",
    technique: "Phần Quyết Đan Hỏa",
    description: "Nhiệt huyết bùng nổ, đột phá mạnh mẽ trong các phiên học chuyên sâu.",
    color: "#A63B2E",
  },
  {
    code: "THO",
    name: "Thổ Linh Căn",
    technique: "Hậu Thổ Bất Động Minh Vương",
    description: "Đạo tâm vững như bàn thạch, ít bị ngoại cảnh làm dao động.",
    color: "#7E5B3A",
  },
];

export const NASCENT_FORMS = [
  { id: "Đạo Anh", label: "Đạo Anh (Chính Tông)", desc: "Phôi thai hài đồng ánh kim, thần thông quảng đại." },
  { id: "Kiếm Anh", label: "Kiếm Anh", desc: "Luyện Nguyên Anh thành thanh tiên kiếm, nhất kiếm phá vạn pháp." },
  { id: "Thái Dương", label: "Thái Dương Nguyên Anh", desc: "Rực sáng như nhật luân, xua tan mọi tâm ma." },
  { id: "Bảo Tháp", label: "Huyền Thiên Bảo Tháp", desc: "Trấn áp tạp niệm, vững vàng như cửu trọng bảo tháp." },
  { id: "Long Anh", label: "Chân Long Nguyên Anh", desc: "Hóa hình Long Châu thành Chân Long ngao du vân hải." },
];

const MAJOR_LORE: Record<
  string,
  { tier: RealmTier; lore: string; breakthroughNote: string }
> = {
  "Luyện Khí Kỳ": {
    tier: "Hạ Cảnh Giới",
    lore: "Chắt lọc tinh hoa thiên địa hấp thu vào đan điền dưới dạng khí. Tu sĩ vận chuyển công pháp Ngũ Hành qua 13 tầng để tích lũy căn cơ.",
    breakthroughNote: "Đan điền khí tức sung mãn, kinh mạch mở rộng tiến thêm một tầng.",
  },
  "Trúc Cơ Kỳ": {
    tier: "Hạ Cảnh Giới",
    lore: "Tái cấu trúc cơ thể, bồi đắp kinh mạch cứng cáp như ngọc để chịu đựng linh khí nguyên tố. Thời cổ tu sĩ thường mượn Trúc Cơ Đan để phá cảnh.",
    breakthroughNote: "Thoát thai hoán cốt, chính thức bước chân vào hàng ngũ tu chân chân chính.",
  },
  "Kết Đan Kỳ": {
    tier: "Hạ Cảnh Giới",
    lore: "Linh khí trong đan điền chuyển từ thể khí sang thể lỏng rồi ngưng tụ thành viên Kim Đan rắn chắc. Kim Đan càng tôi luyện càng tỏa ánh hào quang.",
    breakthroughNote: "Khí lỏng ngưng tụ, một viên Kim Đan tròn đầy thành hình trong đan điền.",
  },
  "Nguyên Anh Kỳ": {
    tier: "Hạ Cảnh Giới",
    lore: "Dùng tín niệm gọt rũa Kim Đan hóa thành phôi thai Nguyên Anh mang đặc tính riêng (Đạo Anh, Kiếm, Thái Dương, Bảo Tháp hoặc Long Anh).",
    breakthroughNote: "Phá Đan Thành Anh — nguyên thần bất diệt, đã có thể khai tông lập phái.",
  },
  "Hóa Thần Kỳ": {
    tier: "Hạ Cảnh Giới",
    lore: "Đỉnh phong Hạ Cảnh Giới, cho phép tu sĩ cảm ứng rõ ràng thiên địa nguyên khí xung quanh, Nguyên Anh bước vào cảnh giới ẩn hình xuất nhập.",
    breakthroughNote: "Thần thức dung hợp thiên địa, mở ra cánh cửa bước vào Trung Cảnh Giới.",
  },
  "Luyện Hư Kỳ": {
    tier: "Trung Cảnh Giới",
    lore: "Bậc đầu của Trung Cảnh Giới: hợp nhất Ngũ Hành Linh Căn, rèn luyện linh hồn và tinh thần lên tầm cao mới tương tự tôi luyện Kim Đan thuở xưa.",
    breakthroughNote: "Ngũ hành quy nhất, linh hồn thoát khỏi trói buộc phàm tục.",
  },
  "Hợp Thể Kỳ": {
    tier: "Trung Cảnh Giới",
    lore: "Nhục thân, Nguyên Anh và thiên địa nguyên khí dung hòa làm một, cử thủ đầu túc đều mang theo uy thế sơn hà.",
    breakthroughNote: "Thân tâm hợp nhất, nội ngoại tương thông không còn kẽ hở.",
  },
  "Đại Thừa Kỳ": {
    tier: "Trung Cảnh Giới",
    lore: "Thấu hiểu sâu sắc đạo lý và thiên địa phép tắc, Nguyên Anh xuất khiếu thần du vạn dặm, xoay chuyển nhân quả.",
    breakthroughNote: "Thiên địa phép tắc hiện rõ trước mắt, chỉ còn một bước tới Lôi Kiếp.",
  },
  "Độ Kiếp Kỳ": {
    tier: "Thượng Cảnh Giới",
    lore: "Cửa quan duy nhất của Thượng Cảnh Giới. Tu sĩ đón nhận Cửu Thiên Lôi Kiếp, vượt qua được ví như cá chép hóa rồng, chuẩn bị phi thăng.",
    breakthroughNote: "Cửu Thiên Lôi Kiếp rèn luyện đạo tâm — vượt kiếp tất thành Tiên!",
  },
  "Phi Thăng Tiên Giới": {
    tier: "Tiên Giới",
    lore: "Vượt qua Lôi Kiếp, bạch nhật phi thăng Tiên Giới, thọ ngang trời đất, đạo tâm bất hủ.",
    breakthroughNote: "Chúc mừng đạo hữu đã bạch nhật phi thăng, lưu danh vạn cổ!",
  },
};

function buildRealms(): RealmStage[] {
  const list: RealmStage[] = [];
  let level = 1;

  // 1. Luyện Khí Kỳ: 13 tầng (Level 1..13)
  // Designed so level 1 -> 2 takes 250 EXP (1 session of 25 min), scaling gently!
  const luyenKhiThresholds = [
    0, 250, 550, 900, 1300, 1750, 2250, 2800, 3400, 4100, 4900, 5800, 6800,
  ];
  for (let i = 1; i <= 13; i++) {
    const info = MAJOR_LORE["Luyện Khí Kỳ"];
    list.push({
      level: level++,
      majorIndex: 1,
      majorName: "Luyện Khí Kỳ",
      subName: `Tầng ${i}`,
      fullName: `Luyện Khí Tầng ${i}`,
      tier: info.tier,
      requiredExp: luyenKhiThresholds[i - 1],
      lore: info.lore,
      breakthroughNote: info.breakthroughNote,
    });
  }

  // 2..9: Trúc Cơ -> Độ Kiếp (each has 4 sub-stages)
  // Keep the early game approachable, then increase each later realm's
  // cumulative EXP threshold progressively so high-realm breakthroughs feel earned.
  const higherMajors: Array<{ name: string; subStages: string[]; baseExp: number; step: number }> = [
    { name: "Trúc Cơ Kỳ", subStages: ["Sơ Kỳ", "Trung Kỳ", "Hậu Kỳ", "Đại Viên Mãn"], baseExp: 8000, step: 1500 },
    { name: "Kết Đan Kỳ", subStages: ["Sơ Kỳ", "Trung Kỳ", "Hậu Kỳ", "Đại Viên Mãn"], baseExp: 16000, step: 3000 },
    { name: "Nguyên Anh Kỳ", subStages: ["Sơ Kỳ", "Trung Kỳ", "Hậu Kỳ", "Đại Viên Mãn"], baseExp: 32000, step: 5000 },
    { name: "Hóa Thần Kỳ", subStages: ["Sơ Kỳ", "Trung Kỳ", "Hậu Kỳ", "Đại Viên Mãn"], baseExp: 60000, step: 8000 },
    { name: "Luyện Hư Kỳ", subStages: ["Sơ Kỳ", "Trung Kỳ", "Hậu Kỳ", "Đại Viên Mãn"], baseExp: 105000, step: 14000 },
    { name: "Hợp Thể Kỳ", subStages: ["Sơ Kỳ", "Trung Kỳ", "Hậu Kỳ", "Đại Viên Mãn"], baseExp: 180000, step: 22000 },
    { name: "Đại Thừa Kỳ", subStages: ["Sơ Kỳ", "Trung Kỳ", "Hậu Kỳ", "Đại Viên Mãn"], baseExp: 290000, step: 35000 },
    { name: "Độ Kiếp Kỳ", subStages: ["Sơ Kỳ", "Trung Kỳ", "Hậu Kỳ", "Lôi Kiếp Viên Mãn"], baseExp: 460000, step: 55000 },
  ];

  higherMajors.forEach((major, idx) => {
    const info = MAJOR_LORE[major.name];
    major.subStages.forEach((sub, subIdx) => {
      list.push({
        level: level++,
        majorIndex: idx + 2,
        majorName: major.name,
        subName: sub,
        fullName: `${major.name.replace(" Kỳ", "")} ${sub}`,
        tier: info.tier,
        requiredExp: major.baseExp + subIdx * major.step,
        lore: info.lore,
        breakthroughNote: info.breakthroughNote,
      });
    });
  });

  // 10. Phi Thăng Tiên Giới (Level 46)
  const immortalInfo = MAJOR_LORE["Phi Thăng Tiên Giới"];
  list.push({
    level: level++,
    majorIndex: 10,
    majorName: "Phi Thăng Tiên Giới",
    subName: "Chân Tiên",
    fullName: "Chân Tiên (Phi Thăng)",
    tier: immortalInfo.tier,
    requiredExp: 850000,
    lore: immortalInfo.lore,
    breakthroughNote: immortalInfo.breakthroughNote,
  });

  return list;
}

export const REALMS: RealmStage[] = buildRealms();

export const MORTAL_REALM: RealmStage = {
  level: 0,
  majorIndex: 0,
  majorName: "Phàm Nhân",
  subName: "Phàm Trần",
  fullName: "Phàm Nhân",
  tier: "Hạ Cảnh Giới",
  requiredExp: 0,
  lore: "Đạo tâm dao động, hủy bỏ bế quan quá 15 lần nên bị đọa xuống làm Phàm Nhân. Cần hoàn thành đủ 30 phút Pomodoro tập trung mới có thể tái nhập Luyện Khí Tầng 1.",
  breakthroughNote: "Hoàn thành 30 phút tập trung để khôi phục linh căn, tái nhập Tu Tiên Giới!",
};

export function getRealmByLevel(level: number): RealmStage {
  if (level <= 0) return MORTAL_REALM;
  const clamped = Math.max(1, Math.min(REALMS.length, level));
  return REALMS[clamped - 1];
}

export function getNextRealm(level: number): RealmStage | null {
  if (level <= 0) return REALMS[0];
  if (level >= REALMS.length) return null;
  return REALMS[level];
}

// The higher realm thresholds first went live on Production at 2027-01-01 16:20:59.904 UTC.
// Accounts created before that deployment may have advanced under the former thresholds.
// Keep their prior stage-entry threshold as the progress baseline, but retain the new
// next-realm threshold as the actual breakthrough target.
export const REALM_EXP_REBALANCE_AT = Date.parse("2027-01-01T16:20:59.904Z");

export function getLegacyRealmRequiredExp(level: number): number {
  if (level <= 0) return 0;
  if (level <= 17) return getRealmByLevel(level).requiredExp;

  const legacyRanges = [
    { start: 18, base: 15000, step: 2500 },
    { start: 22, base: 26000, step: 4000 },
    { start: 26, base: 44000, step: 6000 },
    { start: 30, base: 70000, step: 9000 },
    { start: 34, base: 108000, step: 13000 },
    { start: 38, base: 162000, step: 18000 },
    { start: 42, base: 238000, step: 25000 },
  ];
  if (level === 46) return 350000;

  const range = legacyRanges.find((item) => level >= item.start && level < item.start + 4);
  return range
    ? range.base + (level - range.start) * range.step
    : getRealmByLevel(level).requiredExp;
}

/**
 * Breakthrough success rate (%) scales down as realm level climbs higher.
 * Luyện Khí: 92% -> 76% | Trúc Cơ: 70% -> 64% | Kết Đan: 58% -> 52% |
 * Nguyên Anh: 46% -> 40% | Hóa Thần+: 36% down to 15% at Phi Thăng.
 */
export function getBreakthroughSuccessRate(targetLevel: number): number {
  if (targetLevel <= 1) return 100;
  if (targetLevel <= 13) return Math.max(76, 94 - (targetLevel - 1) * 1.5);
  if (targetLevel <= 17) return 70 - (targetLevel - 14) * 2;
  if (targetLevel <= 21) return 58 - (targetLevel - 18) * 2;
  if (targetLevel <= 25) return 46 - (targetLevel - 22) * 2;
  if (targetLevel <= 29) return 36 - (targetLevel - 26) * 2;
  if (targetLevel <= 37) return Math.max(20, 28 - (targetLevel - 30));
  return Math.max(15, 20 - Math.floor((targetLevel - 38) * 0.7));
}

export const BREAKTHROUGH_BOOST_STEP_PCT = 5;

/**
 * Spirit Stones required per +5% breakthrough success boost, scaling with target realm tier.
 */
export function getBreakthroughStoneCostPer5Pct(targetLevel: number): number {
  if (targetLevel <= 13) return 15; // Luyện Khí
  if (targetLevel <= 17) return 35; // Trúc Cơ
  if (targetLevel <= 21) return 70; // Kết Đan
  if (targetLevel <= 25) return 120; // Nguyên Anh
  if (targetLevel <= 29) return 200; // Hóa Thần
  if (targetLevel <= 33) return 320; // Luyện Hư
  if (targetLevel <= 37) return 480; // Hợp Thể
  if (targetLevel <= 41) return 700; // Đại Thừa
  return 1000; // Độ Kiếp -> Chân Tiên
}

/** 15 phút = 50 Linh Khí, các mốc thời gian khác tính theo đúng tỉ lệ (50/15 Linh Khí/phút) */
export function calculateFocusExp(minutes: number): number {
  return Math.max(1, Math.round((Math.max(1, minutes) * 50) / 15));
}

export function getElementInfo(code: string): ElementInfo {
  return SPIRIT_ELEMENTS.find((e) => e.code === code) || SPIRIT_ELEMENTS[0];
}

export interface CustomSoundItem {
  id: string;
  name: string;
  url: string;
}

export interface ExamDeadlineItem {
  id: string;
  name: string;
  date: string; // YYYY-MM-DD (Asia/Ho_Chi_Minh)
  done: boolean;
  courseCode?: string;
  classCode?: string;
  examTime?: string;
  room?: string;
  examFormat?: string;
  note?: string;
  source?: "manual" | "import" | "ai";
  kind?: "exam" | "event";
  updatedAt?: string;
}

export interface SmartCalendarCacheEntry {
  kind: "schedule" | "courses";
  createdAt: string;
  model: string;
  items: unknown[];
}

export interface SmartCalendarRateWindow {
  windowStart: number;
  windowCount: number;
  dayKey: string;
  dayCount: number;
}

export interface UserPreferences {
  theme: "ink" | "night" | "jade" | "crimson" | "lotus" | "frost" | "bamboo" | "sun" | "muse";
  defaultFocusMinutes: number;
  shortBreakMinutes: number;
  longBreakMinutes: number;
  soundEnabled: boolean;
  ambientMode: string; // "silent" | "rain" | "wind" | customSoundId
  ambientVolume: number; // 0..1
  customSounds: CustomSoundItem[];
  strictMode: boolean;
  driveWebhookUrl: string;
  autoDriveBackup: boolean;
  cancelCount: number;
  cancelCountResetDate?: string;
  dailyGoalMinutes?: number;
  dailyGoalStreak?: number;
  dailyGoalLastAchievedDate?: string;
  cancelCountResetCycleStart?: string;
  dailyGoalHistory?: Array<{ date: string; minutes: number; goalMinutes: number; achieved: boolean }>;
  mortalMinutesDone: number;
  examDeadlines?: ExamDeadlineItem[];
  selectedCompanion?: string;
  cursorArt?: string;
  cursorSize?: string;
  cursorFx?: string;
  enrolledCoursesText?: string;
  smartCalendarCache?: Record<string, SmartCalendarCacheEntry>;
  smartCalendarRateWindow?: SmartCalendarRateWindow;
  gpaProfile?: import("./uitGpaEngine").UitGpaProfile;
  aiAdvisorRateWindow?: SmartCalendarRateWindow;
  studyPlannerProfile?: import("./studyPlannerEngine").StudyPlannerProfile;
  studyPlannerNotebook?: Array<{
    id: string;
    date: string;
    startTime: string;
    endTime: string;
    durationMinutes: number;
    courseCode: string;
    courseName: string;
    goal: string;
    focusType: import("./studyPlannerEngine").StudyFocusType;
    savedAt: string;
  }>;
  advisorChatHistory?: Array<{
    id: string;
    role: "user" | "assistant";
    content: string;
    usedAi?: boolean;
    modelUsed?: string;
    createdAt: string;
  }>;
  aiAdvisorState?: import("./sharedContextEngine").SharedConversationState;
  verifiedWeightsCache?: Record<
    string,
    {
      components: Array<{ name: string; weight: number; isFinal?: boolean }>;
      sourceTitle?: string;
      sourceUrl?: string;
      syllabusVersion?: string;
      status: "grounded_verified" | "syllabus_ai";
      verifiedAt: string;
    }
  >;
  academicKnowledge?: import("./uit/knowledge-provider").PersistedAcademicKnowledgeState;
}

export const DEFAULT_PREFERENCES: UserPreferences = {
  theme: "ink",
  defaultFocusMinutes: 25,
  shortBreakMinutes: 5,
  longBreakMinutes: 15,
  soundEnabled: true,
  ambientMode: "silent",
  ambientVolume: 0.6,
  customSounds: [],
  strictMode: false,
  driveWebhookUrl: "",
  autoDriveBackup: false,
  cancelCount: 0,
  dailyGoalMinutes: 400,
  dailyGoalStreak: 0,
  dailyGoalHistory: [],
  mortalMinutesDone: 0,
};

export function parsePreferences(raw?: string | null): UserPreferences {
  if (!raw) return { ...DEFAULT_PREFERENCES };
  try {
    const parsed = JSON.parse(raw);
    return { ...DEFAULT_PREFERENCES, ...parsed };
  } catch {
    return { ...DEFAULT_PREFERENCES };
  }
}

/**
 * Returns YYYY-MM-DD in Vietnam time (Asia/Ho_Chi_Minh, UTC+7)
 * so daily Thiên Đạo quotes reset cleanly at 00:00 Vietnam midnight.
 */
export function getVietnamDateKey(date: Date = new Date()): string {
  const vnMs = date.getTime() + 7 * 60 * 60 * 1000;
  return new Date(vnMs).toISOString().slice(0, 10);
}


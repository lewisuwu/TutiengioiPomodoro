import { prisma } from "./prisma";
import { hashPassword } from "./auth";

export interface BotProfile {
  archetype: "TRYHARD" | "STEADY" | "CASUAL";
  activeStartHour: number; // 0..23
  activeEndHour: number; // 0..23
  preferredMinutes: number; // 25 | 45 | 50
  sessionsPerHourChance: number; // 0..1
  title: string;
}

const DEFAULT_SECTS = [
  {
    name: "Thanh Vân Môn",
    slogan: "Đạo tâm như thanh vân, tĩnh lặng mà bền bỉ nghìn năm.",
    element: "MOC",
    accentColor: "#2E6F5E",
    totalContribution: 4820,
  },
  {
    name: "Thiên Kiếm Tông",
    slogan: "Nhất kiếm đoạn tạp niệm, kỷ luật thép rèn tiên lộ.",
    element: "KIM",
    accentColor: "#9A7434",
    totalContribution: 5190,
  },
  {
    name: "Đan Đỉnh Các",
    slogan: "Luyện tâm như luyện đan, từng phiên nhỏ tích thành đại đạo.",
    element: "HOA",
    accentColor: "#A63B2E",
    totalContribution: 4310,
  },
  {
    name: "Huyền Băng Cung",
    slogan: "Tâm tĩnh tựa hàn đàm, đêm sâu càng rõ đạo lý thiên địa.",
    element: "THUY",
    accentColor: "#2C6582",
    totalContribution: 4590,
  },
  {
    name: "Vô Cực Tông",
    slogan: "Phóng khoáng tự tại, nghịch thiên cải mệnh vượt qua phàm trần.",
    element: "THO",
    accentColor: "#7E5B3A",
    totalContribution: 3980,
  },
];

interface BotSeed {
  username: string;
  daoHieu: string;
  sectName: string;
  spiritRoot: string;
  nascentForm: string;
  realmLevel: number;
  currentExp: number;
  streakDays: number;
  profile: BotProfile;
}

const DEFAULT_BOTS: BotSeed[] = [
  {
    username: "bot_hanlap",
    daoHieu: "Hàn Lập",
    sectName: "Thanh Vân Môn",
    spiritRoot: "MOC",
    nascentForm: "Đạo Anh",
    realmLevel: 15, // Trúc Cơ Trung Kỳ
    currentExp: 9850,
    streakDays: 21,
    profile: { archetype: "TRYHARD", activeStartHour: 6, activeEndHour: 23, preferredMinutes: 45, sessionsPerHourChance: 0.72, title: "Lệ Phi Vũ" },
  },
  {
    username: "bot_namcunguyen",
    daoHieu: "Nam Cung Uyển",
    sectName: "Thanh Vân Môn",
    spiritRoot: "THUY",
    nascentForm: "Đạo Anh",
    realmLevel: 12, // Luyện Khí Tầng 12
    currentExp: 6020,
    streakDays: 14,
    profile: { archetype: "STEADY", activeStartHour: 8, activeEndHour: 21, preferredMinutes: 25, sessionsPerHourChance: 0.55, title: "Yểm Nguyệt Đệ Tử" },
  },
  {
    username: "bot_truongtieupham",
    daoHieu: "Trương Tiểu Phàm",
    sectName: "Thanh Vân Môn",
    spiritRoot: "THO",
    nascentForm: "Bảo Tháp",
    realmLevel: 8, // Luyện Khí Tầng 8
    currentExp: 2950,
    streakDays: 9,
    profile: { archetype: "STEADY", activeStartHour: 7, activeEndHour: 22, preferredMinutes: 25, sessionsPerHourChance: 0.52, title: "Đại Trúc Phong" },
  },
  {
    username: "bot_luctuyetky",
    daoHieu: "Lục Tuyết Kỳ",
    sectName: "Thiên Kiếm Tông",
    spiritRoot: "KIM",
    nascentForm: "Kiếm Anh",
    realmLevel: 16, // Trúc Cơ Hậu Kỳ
    currentExp: 11600,
    streakDays: 26,
    profile: { archetype: "TRYHARD", activeStartHour: 5, activeEndHour: 22, preferredMinutes: 50, sessionsPerHourChance: 0.76, title: "Thiên Gia Kiếm Chủ" },
  },
  {
    username: "bot_tanvu",
    daoHieu: "Tần Vũ",
    sectName: "Thiên Kiếm Tông",
    spiritRoot: "KIM",
    nascentForm: "Kiếm Anh",
    realmLevel: 11,
    currentExp: 5120,
    streakDays: 12,
    profile: { archetype: "STEADY", activeStartHour: 9, activeEndHour: 23, preferredMinutes: 45, sessionsPerHourChance: 0.58, title: "Tinh Thần Biến" },
  },
  {
    username: "bot_lamdong",
    daoHieu: "Lâm Động",
    sectName: "Thiên Kiếm Tông",
    spiritRoot: "HOA",
    nascentForm: "Thái Dương",
    realmLevel: 7,
    currentExp: 2350,
    streakDays: 6,
    profile: { archetype: "CASUAL", activeStartHour: 13, activeEndHour: 23, preferredMinutes: 25, sessionsPerHourChance: 0.45, title: "Vũ Tổ Truyền Nhân" },
  },
  {
    username: "bot_tieuviem",
    daoHieu: "Tiêu Viêm",
    sectName: "Đan Đỉnh Các",
    spiritRoot: "HOA",
    nascentForm: "Thái Dương",
    realmLevel: 14, // Trúc Cơ Sơ Kỳ
    currentExp: 8420,
    streakDays: 18,
    profile: { archetype: "TRYHARD", activeStartHour: 8, activeEndHour: 24, preferredMinutes: 45, sessionsPerHourChance: 0.7, title: "Viêm Đế Đan Sư" },
  },
  {
    username: "bot_bachtieuthuan",
    daoHieu: "Bạch Tiểu Thuần",
    sectName: "Đan Đỉnh Các",
    spiritRoot: "MOC",
    nascentForm: "Bảo Tháp",
    realmLevel: 9,
    currentExp: 3580,
    streakDays: 11,
    profile: { archetype: "CASUAL", activeStartHour: 10, activeEndHour: 22, preferredMinutes: 25, sessionsPerHourChance: 0.46, title: "Nhất Niệm Vĩnh Hằng" },
  },
  {
    username: "bot_muctran",
    daoHieu: "Mục Trần",
    sectName: "Đan Đỉnh Các",
    spiritRoot: "HOA",
    nascentForm: "Đạo Anh",
    realmLevel: 6,
    currentExp: 1890,
    streakDays: 5,
    profile: { archetype: "STEADY", activeStartHour: 8, activeEndHour: 20, preferredMinutes: 25, sessionsPerHourChance: 0.5, title: "Linh Trận Sư" },
  },
  {
    username: "bot_lieunhuyen",
    daoHieu: "Liễu Như Yên",
    sectName: "Huyền Băng Cung",
    spiritRoot: "THUY",
    nascentForm: "Đạo Anh",
    realmLevel: 15, // Trúc Cơ Trung Kỳ
    currentExp: 10120,
    streakDays: 19,
    profile: { archetype: "TRYHARD", activeStartHour: 18, activeEndHour: 24, preferredMinutes: 45, sessionsPerHourChance: 0.68, title: "Hàn Nguyệt Tiên Tử" },
  },
  {
    username: "bot_vuonglam",
    daoHieu: "Vương Lâm",
    sectName: "Huyền Băng Cung",
    spiritRoot: "THUY",
    nascentForm: "Kiếm Anh",
    realmLevel: 18, // Kết Đan Sơ Kỳ
    currentExp: 15800,
    streakDays: 31,
    profile: { archetype: "TRYHARD", activeStartHour: 0, activeEndHour: 23, preferredMinutes: 50, sessionsPerHourChance: 0.65, title: "Tiên Nghịch Tán Tu" },
  },
  {
    username: "bot_tominh",
    daoHieu: "Tô Minh",
    sectName: "Huyền Băng Cung",
    spiritRoot: "THUY",
    nascentForm: "Bảo Tháp",
    realmLevel: 10,
    currentExp: 4320,
    streakDays: 8,
    profile: { archetype: "STEADY", activeStartHour: 7, activeEndHour: 21, preferredMinutes: 25, sessionsPerHourChance: 0.52, title: "Cầu Ma Hành Giả" },
  },
  {
    username: "bot_dieppham",
    daoHieu: "Diệp Phàm",
    sectName: "Vô Cực Tông",
    spiritRoot: "THO",
    nascentForm: "Long Anh",
    realmLevel: 17, // Trúc Cơ Đại Viên Mãn
    currentExp: 13200,
    streakDays: 22,
    profile: { archetype: "TRYHARD", activeStartHour: 6, activeEndHour: 23, preferredMinutes: 45, sessionsPerHourChance: 0.7, title: "Thánh Thể Diệp Thiên" },
  },
  {
    username: "bot_thachhao",
    daoHieu: "Thạch Hạo",
    sectName: "Vô Cực Tông",
    spiritRoot: "HOA",
    nascentForm: "Long Anh",
    realmLevel: 13, // Luyện Khí Tầng 13
    currentExp: 7150,
    streakDays: 15,
    profile: { archetype: "STEADY", activeStartHour: 9, activeEndHour: 23, preferredMinutes: 25, sessionsPerHourChance: 0.58, title: "Hoang Thiên Đế" },
  },
  {
    username: "bot_phuongnguyen",
    daoHieu: "Phương Nguyên",
    sectName: "Vô Cực Tông",
    spiritRoot: "THO",
    nascentForm: "Bảo Tháp",
    realmLevel: 14,
    currentExp: 8780,
    streakDays: 24,
    profile: { archetype: "TRYHARD", activeStartHour: 5, activeEndHour: 23, preferredMinutes: 50, sessionsPerHourChance: 0.74, title: "Cổ Chân Nhân" },
  },
  {
    username: "bot_manhhao",
    daoHieu: "Mạnh Hạo",
    sectName: "Thanh Vân Môn",
    spiritRoot: "MOC",
    nascentForm: "Đạo Anh",
    realmLevel: 19, // Kết Đan Trung Kỳ
    currentExp: 18200,
    streakDays: 29,
    profile: { archetype: "TRYHARD", activeStartHour: 6, activeEndHour: 23, preferredMinutes: 45, sessionsPerHourChance: 0.72, title: "Phong Yêu Cửu Sơn" },
  },
  {
    username: "bot_tranbinhan",
    daoHieu: "Trần Bình An",
    sectName: "Thiên Kiếm Tông",
    spiritRoot: "KIM",
    nascentForm: "Kiếm Anh",
    realmLevel: 12, // Luyện Khí Tầng 12
    currentExp: 6150,
    streakDays: 17,
    profile: { archetype: "STEADY", activeStartHour: 7, activeEndHour: 22, preferredMinutes: 25, sessionsPerHourChance: 0.62, title: "Kiếm Lai Hành Giả" },
  },
  {
    username: "bot_tanmuc",
    daoHieu: "Tần Mục",
    sectName: "Đan Đỉnh Các",
    spiritRoot: "HOA",
    nascentForm: "Thái Dương",
    realmLevel: 16, // Trúc Cơ Hậu Kỳ
    currentExp: 11200,
    streakDays: 20,
    profile: { archetype: "TRYHARD", activeStartHour: 8, activeEndHour: 24, preferredMinutes: 45, sessionsPerHourChance: 0.69, title: "Mục Thần Ký" },
  },
  {
    username: "bot_kyninh",
    daoHieu: "Kỷ Ninh",
    sectName: "Huyền Băng Cung",
    spiritRoot: "THUY",
    nascentForm: "Kiếm Anh",
    realmLevel: 22, // Nguyên Anh Sơ Kỳ
    currentExp: 27400,
    streakDays: 42,
    profile: { archetype: "TRYHARD", activeStartHour: 5, activeEndHour: 23, preferredMinutes: 50, sessionsPerHourChance: 0.78, title: "Bắc Minh Kiếm Tiên" },
  },
  {
    username: "bot_cotruongca",
    daoHieu: "Cố Trường Ca",
    sectName: "Vô Cực Tông",
    spiritRoot: "KIM",
    nascentForm: "Long Anh",
    realmLevel: 20, // Kết Đan Hậu Kỳ
    currentExp: 20800,
    streakDays: 34,
    profile: { archetype: "TRYHARD", activeStartHour: 6, activeEndHour: 24, preferredMinutes: 45, sessionsPerHourChance: 0.73, title: "Thiên Mệnh Đại Đế" },
  },
];

let worldSeeded = false;
let seedingPromise: Promise<void> | null = null;

export async function ensureWorldSeeded(): Promise<void> {
  if (worldSeeded) return;
  if (seedingPromise) return seedingPromise;

  seedingPromise = (async () => {
    const [sectCount, botCount, logCount, thienDaoUser] = await Promise.all([
      prisma.sect.count(),
      prisma.user.count({ where: { isBot: true } }),
      prisma.worldLog.count(),
      prisma.user.findUnique({ where: { username: "lewis" } }),
    ]);

    if (
      sectCount >= DEFAULT_SECTS.length &&
      botCount >= DEFAULT_BOTS.length &&
      logCount > 0 &&
      thienDaoUser
    ) {
      worldSeeded = true;
      return;
    }

    const sectMap = new Map<string, number>();
    for (const s of DEFAULT_SECTS) {
      const created = await prisma.sect.upsert({
        where: { name: s.name },
        update: {},
        create: s,
      });
      sectMap.set(created.name, created.id);
    }

    // Seed exclusive Thiên Đạo account (user: Lewis / pass: binpros345)
    if (!thienDaoUser) {
      const lewisHash = await hashPassword("binpros345");
      const firstSectId = sectMap.get("Thanh Vân Môn") ?? null;
      await prisma.user.upsert({
        where: { username: "lewis" },
        update: {},
        create: {
          username: "lewis",
          passwordHash: lewisHash,
          daoHieu: "Thiên Đạo Lewis",
          isBot: false,
          spiritRoot: "KIM",
          nascentForm: "Long Anh",
          sectId: firstSectId,
          realmLevel: 14, // Trúc Cơ Sơ Kỳ (can adjust freely to 0..46 in Thiên Đạo panel)
          currentExp: 9500,
          spiritStones: 99999,
          streakDays: 99,
        },
      });
    }

    const now = new Date();
    for (const b of DEFAULT_BOTS) {
      const sectId = sectMap.get(b.sectName) ?? null;
      await prisma.user.upsert({
        where: { username: b.username },
        update: {},
        create: {
          username: b.username,
          daoHieu: b.daoHieu,
          isBot: true,
          botProfile: JSON.stringify(b.profile),
          spiritRoot: b.spiritRoot,
          nascentForm: b.nascentForm,
          sectId,
          realmLevel: b.realmLevel,
          currentExp: b.currentExp,
          spiritStones: Math.floor(b.currentExp / 10),
          streakDays: b.streakDays,
          lastSimulatedAt: new Date(now.getTime() - 1000 * 60 * 35),
        },
      });
    }

    if (logCount === 0) {
      const initialLogs = [
        {
          sectName: "Thiên Kiếm Tông",
          eventType: "BREAKTHROUGH",
          message: "Lục Tuyết Kỳ (Thiên Kiếm Tông) bế quan 50 phút, kiếm ý viên mãn đột phá Trúc Cơ Hậu Kỳ!",
        },
        {
          sectName: "Thanh Vân Môn",
          eventType: "SESSION_DONE",
          message: "Hàn Lập (Thanh Vân Môn) vận chuyển Trường Xuân Công hoàn thành 45 phút tọa thiền (+450 Linh Khí).",
        },
        {
          sectName: "Huyền Băng Cung",
          eventType: "SESSION_DONE",
          message: "Vương Lâm (Huyền Băng Cung) ngộ đạo trong tĩnh thất 50 phút, cống hiến 50 điểm cho Tông Môn.",
        },
        {
          sectName: "Đan Đỉnh Các",
          eventType: "SESSION_DONE",
          message: "Tiêu Viêm (Đan Đỉnh Các) điều hỏa luyện tâm 45 phút, tích lũy 450 Linh Khí.",
        },
      ];

      for (let i = 0; i < initialLogs.length; i++) {
        await prisma.worldLog.create({
          data: {
            ...initialLogs[i],
            createdAt: new Date(now.getTime() - (i + 1) * 1000 * 60 * 12),
          },
        });
      }
    }
    worldSeeded = true;
  })();

  try {
    await seedingPromise;
  } catch (err) {
    seedingPromise = null;
    throw err;
  } finally {
    seedingPromise = null;
  }
}

export const RECRUITABLE_BOT_NAMES = [
  "Tần Mục",
  "Lý Thất Dạ",
  "Mạnh Hạo",
  "Trần Bình An",
  "Lạc Ly",
  "Cố Trường Ca",
  "Từ Khuyết",
  "Ninh Khuyết",
  "Diệp Thần",
  "Lăng Hàn",
  "Tô Dịch",
  "Vân Triệt",
  "Chu Nguyên",
  "Kỷ Ninh",
  "La Phong",
  "Tống Thư Hàng",
];

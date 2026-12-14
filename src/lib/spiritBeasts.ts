export type SpiritBeastMotionStyle =
  | "serpent_coil"
  | "tiger_prowl"
  | "phoenix_flap"
  | "tortoise_bastion"
  | "fox_grace"
  | "crane_glide"
  | "qilin_prance"
  | "frost_wing";

export type SpiritBeastParticleKind =
  | "lightning"
  | "wind_slash"
  | "ember"
  | "water_rune"
  | "sakura_wisp"
  | "jade_feather"
  | "prismatic_mote"
  | "jade_orb"
  | "constellation"
  | "snowflake";

export interface SpiritBeastDef {
  id: string; // e.g. "beast:thanh-long"
  slug: string;
  name: string;
  title: string;
  element: string;
  rarity: "Thần Thú" | "Thánh Thú" | "Linh Thú";
  at: number; // minutes required to unlock
  lore: string;
  image: string;
  primaryColor: string;
  secondaryColor: string;
  glowRgba: string;
  motionStyle: SpiritBeastMotionStyle;
  particleKind: SpiritBeastParticleKind;
  /** Approximate normalized eye glow positions [x (0..1), y (0..1)] */
  eyes: Array<[number, number]>;
  /** Short badge describing signature motion */
  motionLabel: string;
}

export const SPIRIT_BEASTS: SpiritBeastDef[] = [
  {
    id: "beast:thanh-long",
    slug: "thanh-long",
    name: "Thanh Long",
    title: "Đông Phương Thanh Long",
    element: "Lôi · Mộc",
    rarity: "Thần Thú",
    at: 0,
    lore: "Thần long uốn lượn giữa biển mây thanh ngọc, lôi quang hộ thể dẫn thiên địa linh khí quy tụ.",
    image: "/images/spirit-beasts/thanh-long.webp",
    primaryColor: "#38e8c6",
    secondaryColor: "#5ee7ff",
    glowRgba: "rgba(56, 232, 198, 0.48)",
    motionStyle: "serpent_coil",
    particleKind: "lightning",
    eyes: [
      [0.39, 0.27],
      [0.35, 0.28],
    ],
    motionLabel: "Uốn lượn · Lôi quang",
  },
  {
    id: "beast:tien-hac",
    slug: "tien-hac",
    name: "Tiên Hạc",
    title: "Bích Ngọc Tiên Hạc",
    element: "Phong · Ngọc",
    rarity: "Linh Thú",
    at: 0,
    lore: "Hạc trắng điểm thanh ngọc, vỗ cánh rẽ sương mai dẫn đường vượt tầng mây tiên cảnh.",
    image: "/images/spirit-beasts/tien-hac.webp",
    primaryColor: "#78f3e2",
    secondaryColor: "#fde68a",
    glowRgba: "rgba(120, 243, 226, 0.44)",
    motionStyle: "crane_glide",
    particleKind: "jade_feather",
    eyes: [[0.42, 0.31]],
    motionLabel: "Vỗ cánh · Vân vụ",
  },
  {
    id: "beast:ho-ly",
    slug: "ho-ly",
    name: "Hồ Ly Linh Thú",
    title: "Đào Hoa Linh Hồ",
    element: "Huyễn · Linh",
    rarity: "Linh Thú",
    at: 0,
    lore: "Linh hồ tuyết bạch ôm minh châu tím hồng, linh quang dập dìu giúp an định đạo tâm.",
    image: "/images/spirit-beasts/ho-ly.webp",
    primaryColor: "#f5a3e6",
    secondaryColor: "#c4b5fd",
    glowRgba: "rgba(245, 163, 230, 0.46)",
    motionStyle: "fox_grace",
    particleKind: "sakura_wisp",
    eyes: [
      [0.39, 0.31],
      [0.29, 0.31],
    ],
    motionLabel: "Đuôi mềm · Linh châu",
  },
  {
    id: "beast:bach-ho",
    slug: "bach-ho",
    name: "Bạch Hổ",
    title: "Tây Phương Bạch Hổ",
    element: "Kim · Phong",
    rarity: "Thần Thú",
    at: 30,
    lore: "Thánh thú Canh Kim uy dũng, phong nhận quấn quanh móng vuốt, trảm trừ tạp niệm ngoại ma.",
    image: "/images/spirit-beasts/bach-ho.webp",
    primaryColor: "#e2f3ff",
    secondaryColor: "#f3d58d",
    glowRgba: "rgba(202, 236, 255, 0.46)",
    motionStyle: "tiger_prowl",
    particleKind: "wind_slash",
    eyes: [
      [0.26, 0.44],
      [0.34, 0.44],
    ],
    motionLabel: "Hô hấp · Phong nhận",
  },
  {
    id: "beast:chu-tuoc",
    slug: "chu-tuoc",
    name: "Chu Tước",
    title: "Nam Phương Chu Tước",
    element: "Hỏa · Viêm",
    rarity: "Thần Thú",
    at: 60,
    lore: "Hỏa phượng rực lửa đỏ vàng, mỗi nhịp vỗ cánh làm hỏa tinh tỏa sáng hun đúc ý chí kiên định.",
    image: "/images/spirit-beasts/chu-tuoc.webp",
    primaryColor: "#ff6b3d",
    secondaryColor: "#fde047",
    glowRgba: "rgba(255, 114, 58, 0.5)",
    motionStyle: "phoenix_flap",
    particleKind: "ember",
    eyes: [[0.45, 0.25]],
    motionLabel: "Vỗ cánh · Hỏa tinh",
  },
  {
    id: "beast:huyen-vu",
    slug: "huyen-vu",
    name: "Huyền Vũ",
    title: "Bắc Phương Huyền Vũ",
    element: "Thủy · Huyền",
    rarity: "Thần Thú",
    at: 120,
    lore: "Quy xà hợp nhất khắc cổ văn thủy khí, vững như thái sơn hộ trì đạo tâm bất động.",
    image: "/images/spirit-beasts/huyen-vu.webp",
    primaryColor: "#38bdf8",
    secondaryColor: "#34d399",
    glowRgba: "rgba(56, 189, 248, 0.46)",
    motionStyle: "tortoise_bastion",
    particleKind: "water_rune",
    eyes: [
      [0.24, 0.56],
      [0.61, 0.19],
    ],
    motionLabel: "Thủy trận · Uy nghi",
  },
  {
    id: "beast:bang-dieu",
    slug: "bang-dieu",
    name: "Băng Điểu",
    title: "Hàn Băng Huyền Điểu",
    element: "Băng · Tuyết",
    rarity: "Thánh Thú",
    at: 180,
    lore: "Băng phượng thanh lam kết tinh từ hàn tuyết thiên sơn, cánh vỗ gieo tinh thể băng thanh tịnh.",
    image: "/images/spirit-beasts/bang-dieu.webp",
    primaryColor: "#7dd3fc",
    secondaryColor: "#e0f2fe",
    glowRgba: "rgba(125, 211, 252, 0.48)",
    motionStyle: "frost_wing",
    particleKind: "snowflake",
    eyes: [[0.59, 0.34]],
    motionLabel: "Băng cánh · Tuyết hoa",
  },
  {
    id: "beast:linh-xa",
    slug: "linh-xa",
    name: "Linh Xà",
    title: "Thanh Ngọc Linh Xà",
    element: "Mộc · Linh",
    rarity: "Linh Thú",
    at: 240,
    lore: "Linh xà ngọc bích uốn mình thủ hộ linh châu cổ đại, tỏa sương lục thanh lọc kinh mạch.",
    image: "/images/spirit-beasts/linh-xa.webp",
    primaryColor: "#4ade80",
    secondaryColor: "#fde68a",
    glowRgba: "rgba(74, 222, 128, 0.46)",
    motionStyle: "serpent_coil",
    particleKind: "jade_orb",
    eyes: [[0.43, 0.25]],
    motionLabel: "Uốn thân · Ngọc châu",
  },
  {
    id: "beast:ky-lan",
    slug: "ky-lan",
    name: "Kỳ Lân",
    title: "Thụy Thú Kỳ Lân",
    element: "Ngũ Hành · Thụy",
    rarity: "Thánh Thú",
    at: 360,
    lore: "Thụy thú vảy ngọc sừng vàng đạp tường vân ngũ sắc, mang lại cơ duyên và cát tường khi độ kiếp.",
    image: "/images/spirit-beasts/ky-lan.webp",
    primaryColor: "#fbbf24",
    secondaryColor: "#34d399",
    glowRgba: "rgba(251, 191, 36, 0.5)",
    motionStyle: "qilin_prance",
    particleKind: "prismatic_mote",
    eyes: [[0.34, 0.27]],
    motionLabel: "Đạp vân · Ngũ sắc",
  },
  {
    id: "beast:cuu-vi-ho",
    slug: "cuu-vi-ho",
    name: "Cửu Vĩ Hồ",
    title: "Thiên Hồ Cửu Vĩ",
    element: "Nguyệt · Mị",
    rarity: "Thánh Thú",
    at: 480,
    lore: "Thiên hồ chín đuôi dệt tinh hà hoa đào, ánh sáng chảy dọc cửu vĩ hóa giải mọi phiền não.",
    image: "/images/spirit-beasts/cuu-vi-ho.webp",
    primaryColor: "#f9a8d4",
    secondaryColor: "#fde047",
    glowRgba: "rgba(249, 168, 212, 0.52)",
    motionStyle: "fox_grace",
    particleKind: "constellation",
    eyes: [
      [0.35, 0.33],
      [0.41, 0.33],
    ],
    motionLabel: "Cửu vĩ · Tinh hà",
  },
];

export const SPIRIT_BEAST_MAP: Record<string, SpiritBeastDef> = Object.fromEntries(
  SPIRIT_BEASTS.map((b) => [b.id, b])
);

export function isSpiritBeastArt(art?: string | null): boolean {
  return Boolean(art && art.startsWith("beast:") && SPIRIT_BEAST_MAP[art]);
}

export function getSpiritBeast(art?: string | null): SpiritBeastDef | null {
  if (!art) return null;
  return SPIRIT_BEAST_MAP[art] ?? null;
}

export function isSpiritBeastUnlocked(
  art: string,
  minutes: number,
  master: boolean
): boolean {
  const beast = SPIRIT_BEAST_MAP[art];
  if (!beast) return false;
  return master || minutes >= beast.at;
}

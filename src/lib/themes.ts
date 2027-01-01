import type { UserPreferences } from "./realms";
export const THEMES: Array<{
  id: UserPreferences["theme"];
  name: string;
  desc: string;
  swatches: string[];
  background: string;
}> = [
  {
    id: "ink",
    name: "Thủy Mặc Tiên Sơn",
    desc: "Toàn màn hình sơn thủy mây mù cổ phong, thẻ giấy tuyên mờ & viền kim cổ.",
    swatches: ["#efe4ce", "#241911", "#9b2c22", "#a87c32"],
    background: "/images/realms/realm-1.webp",
  },
  {
    id: "night",
    name: "Cửu Thiên Tinh Hải",
    desc: "Toàn cảnh tiên sơn đêm trăng khuyết, kính ngọc huyền mặc, kim quang & thanh ngọc.",
    swatches: ["#0a111a", "#f2e8d5", "#d4aa58", "#3ea88b"],
    background: "/images/realms/realm-8.webp",
  },
  {
    id: "jade",
    name: "Tử Tiêu Đạo Điện",
    desc: "Núi đêm tím u huyền không chói mắt, kính ngọc trầm sâu, kim quang & tử vân tiên khí.",
    swatches: ["#0d0b1a", "#efe8fa", "#a88bfa", "#deb766"],
    background: "/images/realms/realm-9.webp",
  },
  {
    id: "crimson",
    name: "Huyết Nguyệt Ma Tông",
    desc: "Núi đêm ánh huyết nguyệt, sơn mài hắc ám, ấn chu sa rực lửa & vàng đồng.",
    swatches: ["#140a0d", "#f5e7dc", "#c23730", "#d8a352"],
    background: "/images/realms/realm-3.webp",
  },
  {id:"lotus",name:"Liên Hoa Bạch Ngọc",desc:"Sen hồng trên nền lụa trắng và mây ngọc.",swatches:["#fff6f5","#441d32","#a1385a","#926229"],background:"/images/realms/realm-6.webp"},
  {id:"frost",name:"Hàn Băng Kiếm Các",desc:"Đỉnh tuyết lam bạc dưới trời đêm.",swatches:["#102339","#e6f6ff","#87dafe","#f0cc8a"],background:"/images/realms/realm-4.webp"},
  {id:"bamboo",name:"Trúc Lâm U Cốc",desc:"Rừng trúc xanh thẫm, ánh đom đóm và vàng lá.",swatches:["#092b26","#ebfff0","#64e2b7","#e9cd87"],background:"/images/realms/realm-7.webp"},
  {id:"sun",name:"Kim Ô Thiên Khuyết",desc:"Nắng sớm trên mái điện, sắc hổ phách và mực nâu.",swatches:["#fff0cb","#472912","#944112","#885207"],background:"/images/realms/realm-5.webp"},
  {
    id: "muse",
    name: "Mộng Ảnh",
    desc: "Cảnh nền Pinterest bạn gửi — một lựa chọn mới cho không gian tập trung.",
    swatches: ["#171321", "#f2eaf7", "#b18dcc", "#dfbd8d"],
    background: "https://i.pinimg.com/736x/76/52/95/76529594ea381e4d4cd1f821ef19e56e.jpg",
  },
];


import type { Metadata } from "next";
import {
  Be_Vietnam_Pro,
  Cormorant_Garamond,
  JetBrains_Mono,
  Noto_Serif,
} from "next/font/google";
import "./globals.css";
import "./v16.css";

const beVietnam = Be_Vietnam_Pro({
  subsets: ["latin", "vietnamese"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-sans",
  display: "swap",
});

const notoSerif = Noto_Serif({
  subsets: ["latin", "vietnamese"],
  weight: ["500", "600", "700"],
  variable: "--font-serif",
  display: "swap",
});

const cormorant = Cormorant_Garamond({
  subsets: ["latin", "vietnamese"],
  weight: ["600", "700"],
  style: ["normal", "italic"],
  variable: "--font-xianxia",
  display: "swap",
});

const jetBrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  variable: "--font-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Tĩnh Tâm Tiên Lộ V16 — Vạn Giới Tiên Đồ",
  description:
    "Ứng dụng Pomodoro phiên bản Tu Tiên Giới: bế quan tọa thiền tích lũy Tu Vi qua 9 đại cảnh giới, khai tông lập phái, tu luyện cùng các đạo hữu Bot và sao lưu Ngọc Giản bền vững.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="vi"
      data-theme="ink"
      className={`${beVietnam.variable} ${notoSerif.variable} ${cormorant.variable} ${jetBrainsMono.variable}`}
    >
      <body>{children}</body>
    </html>
  );
}

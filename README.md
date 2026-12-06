# Tĩnh Tâm Tiên Lộ — Pomodoro Tu Tiên Giới

Ứng dụng web Full-stack (Next.js App Router + TypeScript + Vanilla CSS + Prisma) giúp tập trung học tập & làm việc theo phương pháp Pomodoro kết hợp hệ thống tu luyện Tiên Hiệp.

## Các Tính Năng Chính
- **Tạo tài khoản chủ động không cần Gmail / xác thực email:** Chỉ cần `Tên đăng nhập + Mật khẩu + Đạo Hiệu`, tặng kèm **Ngọc Bài Khôi Phục** dùng đặt lại mật khẩu khi cần.
- **9 Đại Cảnh Giới (46 tiểu bậc):**
  - *Hạ Cảnh Giới:* Luyện Khí (13 tầng + công pháp Ngũ Hành), Trúc Cơ, Kết Đan (Kim Đan), Nguyên Anh (tùy chọn Đạo Anh / Kiếm Anh / Thái Dương / Bảo Tháp / Long Anh), Hóa Thần.
  - *Trung Cảnh Giới:* Luyện Hư, Hợp Thể, Đại Thừa.
  - *Thượng Cảnh Giới:* Độ Kiếp → Phi Thăng Tiên Giới (Chân Tiên).
- **Tông Môn & Bot Đạo Hữu cùng học:** 5 Tông Môn có sẵn, tự do **Khai Tông Lập Phái** và chiêu mộ thêm đệ tử Bot vào Tông Môn của bạn; 15+ Bot đạo hữu tự mô phỏng tiến độ học tập theo khung giờ thực tế (*Lazy Simulation*).
- **Nhiều tùy chọn trong web:** 4 giao diện (*Thủy Mặc Cổ Phong*, *Huyền Huyễn Đêm Sâu*, *Tiên Sơn Bích Ngọc*, *Huyết Nguyệt Ma Tông*), tùy chỉnh phút tập trung/nghỉ, chuông thiền + âm thanh nền (mưa rừng / gió núi) bằng Web Audio API, chế độ Nghiêm Khắc.
- **Sao lưu theo từng User lên Google Drive:** Nút **Xuất Ngọc Giản (`.json`)** / **Khôi phục** và hỗ trợ **Đồng bộ 1-click lên Google Drive** qua Google Apps Script Web App.

## Cấu Trúc Thư Mục (Đâu là FE, BE, DB?)
- `prisma/schema.prisma` — **[DB]** Khai báo các bảng `Sect`, `User`, `Task`, `FocusSession`, `WorldLog`.
- `src/app/api/**` — **[BE]** Toàn bộ API Backend (Auth, Sessions, Breakthrough, Tasks, Sects, World Sync, Backup/Drive Sync).
- `src/lib/**` — **[BE/Core]** Kết nối Prisma, mã hóa mật khẩu & JWT Cookie, 46 cảnh giới, thuật toán mô phỏng Bot (`botSimulator.ts`), Web Audio (`audio.ts`).
- `src/components/**` & `src/app/globals.css` — **[FE]** Toàn bộ giao diện và 4 chủ đề Vanilla CSS.

## Chạy Thử Trên Máy
```bash
npm install
npx prisma db push
npm run dev
```
Mở `http://localhost:3000`.

## Chuyển Sang Dùng Cloud Miễn Phí Lâu Dài (Vercel + Neon PostgreSQL)
1. Tạo database PostgreSQL miễn phí tại `https://neon.tech` và copy `DATABASE_URL`.
2. Đổi `provider = "sqlite"` thành `provider = "postgresql"` trong `prisma/schema.prisma`.
3. Đẩy code lên GitHub → Import vào Vercel → thêm biến môi trường `DATABASE_URL` và `JWT_SECRET` → chạy `npx prisma db push` để tạo bảng trên Neon.

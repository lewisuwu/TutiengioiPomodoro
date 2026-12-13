# Tĩnh Tâm Tiên Lộ — Pomodoro Tu Tiên Giới

Ứng dụng web Full-stack (Next.js App Router + TypeScript + Vanilla CSS + Prisma) giúp tập trung học tập & làm việc theo phương pháp Pomodoro kết hợp hệ thống tu luyện Tiên Hiệp.

## Các Tính Năng Chính
- **Tạo tài khoản chủ động không cần Gmail / xác thực email:** Chỉ cần `Tên đăng nhập + Mật khẩu + Đạo Hiệu`, tặng kèm **Ngọc Bài Khôi Phục** dùng đặt lại mật khẩu khi cần.
- **10 Đại Cảnh Giới (46 tiểu bậc):**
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

## Bản V3 · Động Thiên

- Dùng mũi tên dưới đồng hồ để chọn một trong mười phong cảnh. Nhấn vào tên để trở lại chế độ tự đổi theo cảnh giới.
- Phím F bật Tĩnh Tâm, Esc để thoát. Khi chưa chạy đồng hồ, dùng 1, 2, 3 để chọn bế quan, điều tức hoặc tĩnh dưỡng.
- Đặt mục tiêu từ 1 đến 720 phút mỗi ngày. Mặc định là 60 phút. Mục tiêu và cảnh nền được lưu theo tài khoản trên trình duyệt hiện tại.
- Sổ bảy ngày tính phút của các phiên bế quan đã hoàn tất theo ngày kết thúc tại Việt Nam. Các phiên cũ không có giờ kết thúc dùng giờ bắt đầu. Dữ liệu chuỗi ngày cũ không được tính lại.
- Chọn Tiên Lộ để xem các bậc tu luyện. Việc đổi hình nền không ảnh hưởng đến cấp hay phần thưởng.

## Chạy trên Windows

Cài Node.js 22.12 trở lên. Mở PowerShell trong thư mục có package.json. Với dự án cũ, giữ nguyên .env và cơ sở dữ liệu, sao lưu trước khi thay mã nguồn. Bản này không thay đổi schema Prisma. Nếu chạy từ thư mục mới, hãy kiểm tra đường dẫn DATABASE_URL để tránh mở nhầm một cơ sở dữ liệu trống.

Lệnh dưới tạo cấu hình SQLite cho lần cài mới nếu chưa có .env.

```powershell
if (!(Test-Path .env)) {
  $secret = node -p "require('crypto').randomBytes(32).toString('hex')"
  @('DATABASE_URL="file:./dev.db"', "JWT_SECRET=$secret") | Set-Content -Encoding ascii .env
}
npm ci
npx prisma generate
npx prisma db push --skip-generate
npm run dev
```

Mở http://localhost:3000 trong trình duyệt. Lần đầu cần mạng để tải các gói và phông chữ. Giữ riêng tệp .env và dữ liệu của bạn.

## Chuyển Sang Dùng Cloud Miễn Phí Lâu Dài (Vercel + Neon PostgreSQL)
1. Tạo database PostgreSQL miễn phí tại `https://neon.tech` và copy `DATABASE_URL`.
2. Đổi `provider = "sqlite"` thành `provider = "postgresql"` trong `prisma/schema.prisma`.
3. Đẩy code lên GitHub → Import vào Vercel → thêm biến môi trường `DATABASE_URL` và `JWT_SECRET` → chạy `npx prisma db push` để tạo bảng trên Neon.

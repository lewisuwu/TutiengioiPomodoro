# V14 — Linh Thú Thiên Kiếp

Nguồn: Tu-Tien-V13-Vercel-Full.zip. Không thay schema Prisma, API, mật khẩu, điều kiện mở khóa, công thức EXP hoặc xác suất đột phá. Không cần thay database. Chưa chạy build Next.js/kiểm thử trình duyệt hoặc kết nối PostgreSQL trong môi trường hiện tại.

## Thay đổi
- 27 linh thú, 108 ảnh PNG 64×64 tạo sẵn, nhân vật tối đa 52 px, điểm bấm giữa 32×32. Data URI được đóng gói trong module; đổi con trỏ đồng bộ, không render canvas hoặc chờ tải ảnh riêng khi chọn. Trình duyệt vẫn cần thời gian decode/paint.
- pointerdown cập nhật tư thế ngay; phục hồi sau 65/125/190 ms. Tim giới hạn 8, không chặn click; dọn listeners/timers khi đổi. Reduced motion giữ con trỏ tĩnh.
- Gallery đều ô, ảnh 86×80, 2 cột mobile, highlight vàng ngọc và focus rõ. Button :active không transition delay.
- Độ kiếp giữ 5,6 giây; thêm vòng ấn pháp, màu theo theme cảnh giới, 2/3/4 đợt lôi theo nhóm cảnh giới, giảm mật độ flash/rung và hạt ở chế độ nhẹ; reduced motion giảm chuyển động và tắt lôi liên tục ở pha lightning. Giữ renderer thành công/thất bại của V13. HUD tên cảnh giới và tiến trình.
- Sửa cache sprite bị lỗi để có thể tải lại. Có script tùy chọn tái tạo cursor: sau npm ci, cài skia-canvas riêng với `npm install --no-save --package-lock=false skia-canvas`, chạy `node scripts/generate-companion-cursors.cjs` (không cần chạy khi deploy).

## GitHub (gói patch)
1. Sao lưu branch hiện tại và database; kiểm tra repo đang là V13. Tạo nhánh `git switch -c feature/v14-linh-thu-thien-kiep`.
2. Giải nén gói GitHub Patch vào thư mục repository (cùng cấp package.json), ghi đè các file cùng tên. Không xóa các file còn lại.
3. `npm ci`, `npx prisma generate`, `npx tsc --noEmit`, `npm run dev`. Dùng DATABASE_URL của database test và JWT_SECRET riêng. Nếu cần tạo DB test, dùng `npx prisma db push` trên DB test, không dùng DB production.
4. Kiểm tra các tiêu chí QA bên dưới. `git add src scripts V14-UPDATE.md`, `git commit -m "feat: v14 companion cursor and realm tribulation"`, `git push -u origin feature/v14-linh-thu-thien-kiep`. Mở PR, review, merge sau QA. Không commit .env hoặc JWT_SECRET.

## Vercel full
Giải nén gói Full, đưa source lên GitHub (giữ .git nếu cập nhật repo cũ, không ghi đè .env). Import repo vào Vercel hoặc kết nối repo đang dùng. Framework Next.js, root thư mục package.json, Node 22. Cài đặt DATABASE_URL và JWT_SECRET từ cấu hình Vercel hiện tại (không đổi secret nếu muốn giữ phiên đăng nhập). Build script gốc chạy prisma generate + prisma db push + next build; dùng database preview riêng và sao lưu trước khi deploy production. Deploy Preview trước, sau khi QA đạt mới merge/deploy Production. Nếu lỗi, rollback deployment trước. Không có biến môi trường bí mật trong hai gói.

## QA
- Kiểm tra đủ 27 cursor bằng tài khoản Thiên Đạo; tài khoản thường chỉ chọn nhân vật đã mở. Kiểm tra hotspot đúng, click nhanh, đổi liên tục, hover textbox, dialog, bàn phím, zoom 125/150% và reload.
- Kiểm tra timer, nhiệm vụ, EXP, đổi mật khẩu, login, backup, mobile 360px và desktop; đảm bảo preview không ghi DB.
- Kiểm tra 10 cảnh giới (thành công/thất bại), reduced motion và perf-lite; đo FPS/long tasks trước khi quảng cáo hiệu năng. Chạy `npm run build` trên database test hoặc Vercel Preview.
- Kiểm tra JWT_SECRET production bắt buộc có giá trị mạnh: V13 có fallback mặc định trong auth.ts, chưa sửa để không đổi logic xác thực. Không deploy khi thiếu biến môi trường.

## Roadmap
P0: regression test, đo latency và FPS, bảo vệ JWT_SECRET, review database deployment. P1: slider kích thước con trỏ 48/64/80px, lựa chọn tắt tim, nút bỏ qua VFX sau khi server xác nhận kết quả, quality preset Auto/Low/High. P2: hiệu ứng riêng từng tiểu cảnh giới, bộ sưu tập linh thú, phụ kiện theo giờ học, thiết lập đa thiết bị. P3: dashboard học tập, nhiệm vụ tuần, tối ưu asset và code splitting; xem xét bản PWA.

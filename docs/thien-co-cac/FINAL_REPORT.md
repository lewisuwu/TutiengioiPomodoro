# 天機閣 — THIÊN CƠ CÁC · FINAL REPORT

## 1. Tổng quan các thay đổi
Tái thiết kế và nâng cấp toàn diện module **Thiên Cơ Các (天機閣)** trên nền tảng hiện có (`Next.js 16.5.0`, `React 19.3.1`, `Prisma 6.19.3`, `TypeScript`), áp dụng hệ thống thiết kế **Xianxia Scholarly** cho cả Dark Mode và Light Mode, tối ưu kiến trúc thông tin, nâng cấp trải nghiệm **Quân Sư AI**, và giữ nguyên 100% lõi tính toán GPA UIT + toàn vẹn dữ liệu.

## 2. Các chức năng đã hoàn thành
- **Xianxia Design System (Dark + Light)**:
  - Dark Theme: Obsidian (`#0a0f14`), Deep Jade (`#0f1e1d`), Emerald (`#10b981`), Antique Gold (`#d4af68`), Muted Ivory (`#f1eadc`).
  - Light Theme (`ink`, `lotus`, `sun`): Jade White (`#f6f9f7`), Warm Ivory (`#fbf8f1`), Soft Emerald (`#1b6b56`), Antique Gold (`#9a7128`), Ink (`#1c2320`).
  - Ấn triện `天機閣` + viền kim loại mảnh, số liệu căn cột `tabular-nums`, tiêu đề bảng `sticky` (sentence case), vòng focus WCAG AA, hỗ trợ `prefers-reduced-motion` và mobile/tablet responsive.
- **Kiến trúc thông tin rõ ràng**:
  - 6 tab mạch lạc: `Học vụ & Điểm`, `Trọng số`, `Thiên Cơ suy diễn (GPA)`, `Phân tích & Mô phỏng`, `Nhiệm vụ học`, `Quân Sư AI`.
  - Thu gọn Hồ sơ học vụ & Quy chế UIT thành thanh đóng/mở; rút gọn 10 thẻ tín chỉ thành 1 thanh pill gọn nhẹ.

## 3. Những chức năng được nâng cấp
- **Quản lý học phần & Nhập điểm nhanh**: Tìm kiếm tức thì, lọc trạng thái (gồm lọc môn có **LT & TH**), sắp xếp, nhân bản môn, điều hướng bàn phím kiểu Excel (`Tab`, `Shift+Tab`, `Enter`, `↑`, `↓`), nhãn `Thủ công` / `Tự tính`.
- **Ghép ảnh Bảng điểm + TKB thông minh (SAFE MERGE)**: Tự suy luận học kỳ cho dòng `HK hiện tại`, tự gộp điểm vào lớp TKB đơn trùng mã, tự căn chỉnh `classCode` với lớp TKB đã lưu, giữ tách riêng tuyệt đối lớp **LT** và **TH** (`IT001.R11` vs `IT001.R11.1`), mở khóa nút **Đồng ý & Lưu**.
- **Thiên Cơ suy diễn (GPA Simulator & Optimizer)**: Chỉnh trực tiếp điểm dự kiến ngay trong 3 phương án **An toàn / Cân bằng / Bứt phá** (`0–10`, nút `±0.5`, chọn nhanh `C/B/B+/A/A+`, tự tính lại GPA qua `computeFullGpaReport`), không bao giờ ghi đè điểm chính thức.
- **Phân tích & Mô phỏng What-If (`AcademyAnalyticsTab.tsx`)**: Tải động (`next/dynamic`), thanh tiến độ tín chỉ, danh sách môn cần lưu ý, lịch thi sắp tới, biểu đồ diễn tiến GPA theo học kỳ, phân bố điểm chữ, xếp hạng môn mạnh/yếu, và sandbox What-If độc lập.
- **Trọng số học phần (`CourseWeightsTab.tsx`)**: Thanh tiến độ tổng `%` + xem trước điểm tích lũy theo tỷ trọng, chuyển nhanh **LT ↔ TH**, mẫu 1 chạm, kéo-thả/dán đề cương tự trích xuất `%` (0 ms local cho văn bản + AI cho ảnh/PDF), nâng rate limit tra cứu (`20/10 phút`, `60/ngày`) và báo rõ khi tự chuyển model dự phòng.
- **Quân Sư AI (`AiAdvisorChat.tsx`)**: Thanh ngữ cảnh học vụ thực tế từ lõi UIT (`ĐTBC Chính thức`, `Dự kiến`, `Mục tiêu`, `Thiếu điểm`, `Chưa đủ %`), 5 bộ gợi ý chiến lược theo đúng 5 vai trò cố vấn, bảo vệ không bịa số / không tự sửa điểm chính thức.

## 4. Danh sách file quan trọng đã thay đổi / tạo mới
- **Tạo mới**:
  - `docs/thien-co-cac/PROJECT_AUDIT.md`
  - `docs/thien-co-cac/FINAL_REPORT.md`
  - `src/components/AcademyAnalyticsTab.tsx`
  - `src/lib/syllabusParser.ts`
  - `tests/syllabus-parser.test.ts`
  - `.agents/skills/gemini-frontend-design/SKILL.md`
  - `.agents/skills/ui-ux-pro-max/SKILL.md`
  - `.agents/skills/saas-academic-design-system/SKILL.md`
  - `.agents/skills/academic-dashboard-ux/SKILL.md`
- **Chỉnh sửa**:
  - `src/app/v16.css`
  - `src/components/AcademyHall.tsx`
  - `src/components/CourseWeightsTab.tsx`
  - `src/components/AiAdvisorChat.tsx`
  - `src/app/api/gpa/weights-lookup/route.ts`

## 5. Skills đã cài và kết quả xác minh
- `gemini-frontend-design` (`google-gemini/demolab`) → `.agents/skills/gemini-frontend-design` — **Đã cài & đọc SKILL.md** (`Safe · Low Risk`).
- `ui-ux-pro-max` (`nextlevelbuilder/ui-ux-pro-max-skill`) → `.agents/skills/ui-ux-pro-max` — **Đã cài & đọc SKILL.md** (`Safe · Low Risk`).
- `saas-academic-design-system` & `academic-dashboard-ux` → Antigravity registry (`list_skills` xác nhận) + `.agents/skills/`.

## 6. Kết quả TypeScript
- `npx tsc --noEmit`: **PASS (0 lỗi)**.

## 7. Kết quả ESLint
- `npx eslint src/components/AcademyHall.tsx src/components/AcademyAnalyticsTab.tsx src/components/CourseWeightsTab.tsx src/components/AiAdvisorChat.tsx src/lib/syllabusParser.ts src/app/api/gpa/weights-lookup/route.ts`: **PASS (0 lỗi, 0 cảnh báo)**.
- `npm run lint` toàn dự án: tồn tại **3 lỗi có sẵn ngoài phạm vi Thiên Cơ Các** tại `src/components/ExpandedVisuals.tsx` và `src/components/Guardian.tsx`.

## 8. Kết quả Tests
- `npm test`: **PASS — 144 / 144 tests passed** (`0 failed`).

## 9. Kết quả Production Build
- `npm run build`: **PASS** (324/324 cursor PNG hợp lệ, Prisma Client generated, Next.js webpack build thành công).

## 10. Các lỗi còn tồn tại
- 3 lỗi ESLint pre-existing ngoài phạm vi Thiên Cơ Các (`ExpandedVisuals.tsx`, `Guardian.tsx`).

## 11. Giới hạn do môi trường
- Chưa chạy kiểm thử trình duyệt trực tiếp đối với môi trường Neon/Vercel production (không có thông tin đăng nhập production trong VM).

## 12. Hướng dẫn chạy và kiểm tra sản phẩm
```bash
npm install
npm test
npx tsc --noEmit
npm run build
npm run dev
```
Sau đó mở mục **天機閣 · Thiên Cơ Các**, kiểm tra chuyển đổi Dark/Light theme, thử nhập điểm bằng bàn phím (`Tab`/`Enter`/`↑`/`↓`), thử kéo-thả ảnh Bảng điểm + TKB, chỉnh trực tiếp điểm dự kiến trong tab **Thiên Cơ suy diễn (GPA)**, xem biểu đồ & What-If ở **Phân tích & Mô phỏng**, và hỏi **Quân Sư AI**.

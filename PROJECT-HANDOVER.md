# PROJECT HANDOVER — THIÊN CƠ CÁC & TOKEN OPTIMIZATION

- **Baseline commit**: `0db594e` (`https://github.com/lewisuwu/TutiengioiPomodoro`)
- **Protected files verified untouched**: `prisma/schema.prisma`, `src/components/BreakthroughModal.tsx`

## 1. Tính năng hiện tại & đã hoàn thành
1. **Bảo toàn Học phủ cũ & Điều hướng mới "Thiên cơ"**:
   - Giữ nguyên 100% **Học phủ cũ** trong `src/components/ExpandedVisuals.tsx` (panel 4: nhật khóa, mục tiêu ngày, thống kê ngày/tuần/tháng/năm, độ thuần thục, quản lý công pháp, xuất CSV).
   - Bổ sung nút **Thiên cơ** ngay sau **Học phủ** và trước **Thiên âm** trên thanh Sơ Nhập Tiên Lộ (`Tiên đồ | Động phủ | Pháp bảo | Đồng hành | Học phủ | Thiên cơ | Thiên âm | Thiên kiếp | Ngắm cảnh`), mở module độc lập **Thiên Cơ Các — UIT GPA & AI Quân Sư** (không trùng lặp, không reset Pomodoro khi chuyển tab).
2. **Thiên Cơ Các (5 tab)**:
   - **Tab 1 — Bảng điểm & GPA**: Bảng Excel tương tác + Thẻ chi tiết, Smart GPA Import (Excel/CSV/PDF/Ảnh/Ctrl+V), đối chiếu & đồng bộ từ Thiên Đạo Học Lịch, quy chế UIT `790/QĐ-ĐHCNTT`.
   - **Tab 2 — Tỷ trọng học phần (`CourseWeightsTab.tsx`, `/api/gpa/weights-lookup`)**: Không ép 20-20-20-40 mặc định; cho phép thêm/xóa/đổi tên thành phần đánh giá (tổng = 100%), xác nhận giữ nguyên cấu hình thủ công (`userConfirmed`), Quân Sư tra cứu UIT có Google Search Grounding (trả về nguồn/URL thật từ `groundingMetadata`, cache kết quả xác minh vào `verifiedWeightsCache`), và tải/Ctrl+V ảnh/PDF đề cương.
   - **Tab 3 — Tối ưu GPA**: 3 phương án An toàn / Cân bằng / Bứt phá theo tỷ trọng riêng từng môn, điểm cần đạt từng ô trống, khoảng dự phòng, nút Quân Sư đề xuất (cache theo hash), Áp dụng & Hoàn tác (Undo).
   - **Tab 4 — Thời khóa biểu (`StudyPlannerTab.tsx`, `/api/study-planner/generate`)**: 3 chế độ (Thư thái / Cân bằng / Tăng tốc), kiểm tra xung đột lịch học & giờ ngủ, xem Tuần (kéo thả) / Ngày, đồng bộ read-only mục tiêu ngày & tiến độ Pomodoro từ Học phủ cũ, nút Bắt đầu tu luyện.
   - **Tab 5 — AI Quân Sư (`AiAdvisorChat.tsx`, `/api/ai-advisor/chat`)**: Đồng bộ bảng điểm, lịch thi, Study Planner, Pomodoro, lưu lịch sử trên Neon (`user.preferences.advisorChatHistory`), hỗ trợ áp dụng phương án điểm & lịch học, expose `usageMetadata` token counts, fallback deterministic khi thiếu key hoặc 429/503.
3. **Skills & Token Optimization**:
   - Đã cài workspace skills: `.agents/skills/gemini-api-dev`, `.agents/skills/neon`, `.agents/skills/neon-postgres`.
   - Đã tạo custom skill: `.agents/skills/token-optimizer/SKILL.md`.

## 2. File thay đổi / thêm mới
- Sửa: `src/components/ExpandedVisuals.tsx`, `src/components/TuTienApp.tsx`, `src/components/AcademyHall.tsx`, `src/components/AiAdvisorChat.tsx`, `src/app/v16.css`, `src/lib/uitGpaEngine.ts`, `src/lib/realms.ts`, `src/app/api/gpa/import/route.ts`, `src/app/api/ai-advisor/chat/route.ts`.
- Thêm mới: `src/components/CourseWeightsTab.tsx`, `src/components/StudyPlannerTab.tsx`, `src/lib/studyPlannerEngine.ts`, `src/app/api/gpa/weights-lookup/route.ts`, `src/app/api/study-planner/generate/route.ts`, `tests/academy.test.ts`, `.agents/skills/token-optimizer/SKILL.md`, `PROJECT-HANDOVER.md`.

## 3. Kết quả kiểm thử
- `npx tsc --noEmit`: **0 lỗi**.
- `npm test`: **91/91 pass** (86 regression tests + 5 suites cho UIT GPA, custom weights, Optimizer & Study Planner).
- `npm run build` (`validate:cursors` + `prisma generate` + `next build --webpack`): **pass** (exit 0).

## 4. Blocker & Công việc tiếp theo
- **DB Schema**: Không có blocker (lưu bền vững qua `User.preferences` trên Neon PostgreSQL).
- **Live Gemini / Browser**: Môi trường VM không có `GEMINI_API_KEY` / `DATABASE_URL` production nên chưa test gọi Gemini Search Grounding live; khi deploy Vercel với biến môi trường hiện có, các API route sẽ tự kích hoạt.

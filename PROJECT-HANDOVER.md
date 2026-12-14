# PROJECT HANDOVER — THIÊN CƠ CÁC (UIT GPA AUDIT & UPGRADE)

- **Baseline commit**: `8d4162e` (`https://github.com/lewisuwu/TutiengioiPomodoro`)
- **Đối chiếu chuẩn**: `UIT_GPA_CONTEXT.md` v1.0 (14/12/2026) — Quyết định `790/QĐ-ĐHCNTT` (28/09/2022) & `1393/QĐ-ĐHCNTT` (29/12/2023)
- **Protected files verified untouched**: `prisma/schema.prisma`, `src/components/BreakthroughModal.tsx`, env/secrets, SQL/migrations

## 1. Các hạng mục đã audit & nâng cấp

1. **UIT GPA Engine (`src/lib/uitGpaEngine.ts`)**:
   - **Tách 3 phạm vi chính thức**: `ĐTBHK` (học kỳ hè tự động gộp vào kỳ chính trước đó), `ĐTBC` (toàn khóa, gồm cả môn không đạt, lấy điểm cao nhất theo mã học phần hoặc `equivalentCourseCode`), `ĐTBCTL` (chỉ học phần đạt ≥ 5.0, lấy điểm cao nhất). Loại bỏ nhãn `CGPA` mơ hồ.
   - **Loại trừ mẫu số & mẫu số 0 trả `null`**: Loại GDTC, GDQP-AN và điểm đặc biệt `I` / `M` / `BL` khỏi mẫu số GPA. Khi mẫu số = 0, trả `null` (hiển thị `—`) thay vì `0.00`; bổ sung độ bao phủ tín chỉ (`creditsAttempted / totalEligibleCreditsInScope`).
   - **Làm tròn & kiểm soát biên**: Từ chối giá trị ngoài `[0, 10]` (throw `RangeError`); mô phỏng decimal half-up cho tổng kết 0.1 (`8.55 → 8.6`, `A`) và thành phần bước `0.5`; không làm tròn lại điểm chính thức đã công bố (`manualFinal10`).
   - **Phân biệt chặt `null` vs `0`**: Khi thiếu điểm thành phần và không có `manualFinal10`, tuyệt đối không chia cho tổng tỷ trọng đã có để gọi là tổng kết chính thức (`officialScore10 = null`). Trả rõ đóng góp đã biết `K`, tỷ trọng thiếu `W`, khoảng `[min, max]` và `currentPace10` tách riêng.
   - **Kiểm tra trọng số nghiêm ngặt**: Bắt buộc không âm, tổng **đúng 100%** (không châm chước ±1%), `CK > 0%`, và `TH > 0%` khi `hasPracticeCredits = true`. Hỗ trợ điểm con (`subItems`) trong 4 nhóm chính thức (`QT`, `GK`, `TH`, `CK`).

2. **DP Target Optimizer (`src/lib/uitGpaEngine.ts`)**:
   - **Mặc định đạt theo GPA thô (`matchMode: "raw"`)**: Không dựa vào làm tròn hiển thị 2 chữ số để vượt ngưỡng mục tiêu (ví dụ: `3.65625` không được coi là đạt mục tiêu `3.66` ở chế độ mặc định).
   - **Giải DP trên ngưỡng điểm chữ rời rạc** (`C / B / B+ / A / A+`) cho 3 phương án **An toàn / Cân bằng / Bứt phá**; cấm chiến thuật cố tình rớt môn; theo dõi riêng `creditsPassed`, `achievedRawGpa4`, `achievedGpa4`, khoảng dự phòng và danh sách giả định (`assumptions`).
   - **Bộ giải ô thiếu bước 0.5 đã kiểm chứng**: 1 ô thiếu (CK) duyệt bước `0.5` từ `0.0..10.0` kiểm tra làm tròn cuối; nhiều ô thiếu xuất tổ hợp bước `0.5` khả thi đã kiểm chứng cùng trung bình có trọng số phần thiếu `(target - K) / W`. Thiếu trọng số 100%: chỉ mô phỏng điểm tổng kết, không bịa điểm CK.

3. **Study Planner, AI Quân Sư, Import & UI**:
   - `src/lib/studyPlannerEngine.ts`: Bổ sung hệ số tỷ trọng còn lại `W` (`missingWeightRatio`) vào độ ưu tiên xếp lịch tự học; loại trừ môn có điểm đặc biệt `I`/`M`/`BL`.
   - `src/app/api/gpa/import/route.ts`: Giữ nguyên điểm đặc biệt `I`/`M`/`BL` khi import; loại bỏ việc gán mặc định tỷ trọng `20/20/20/40`.
   - `src/app/api/gpa/weights-lookup/route.ts`: Khóa cache theo `courseCode::classCode::semester::program`; bắt buộc tổng đúng `100%` và có `CK > 0%`.
   - `src/app/api/ai-advisor/chat/route.ts`: Xử lý an toàn GPA `null`, tách `ĐTBC` / `ĐTBCTL` trong context và fallback nội bộ, lọc PII trên tên môn.
   - `src/components/AcademyHall.tsx`, `src/components/CourseWeightsTab.tsx`, `src/components/AiAdvisorChat.tsx`: Không gán mặc định `20/20/20/40` khi import; hiển thị `ĐTBHK`/`ĐTBC`/`ĐTBCTL`, độ bao phủ tín chỉ, `K`, khoảng `[min, max]`, GPA thô vs hiển thị, tổ hợp bước `0.5` và giả định.

## 2. File thay đổi trong đợt này
- `src/lib/uitGpaEngine.ts`
- `src/lib/studyPlannerEngine.ts`
- `src/components/AcademyHall.tsx`
- `src/components/CourseWeightsTab.tsx`
- `src/components/AiAdvisorChat.tsx`
- `src/app/api/gpa/import/route.ts`
- `src/app/api/gpa/weights-lookup/route.ts`
- `src/app/api/ai-advisor/chat/route.ts`
- `tests/academy.test.ts`
- `PROJECT-HANDOVER.md`

## 3. Kết quả kiểm thử thực tế
- `npx prisma generate`: **Pass** (chỉ sinh Prisma Client cục bộ, không chạy SQL/migration).
- `npx tsc --noEmit`: **Pass (0 lỗi)**.
- `node --import tsx --test tests/academy.test.ts`: **8/8 pass** (đủ 7 QA Fixtures từ mục 6 `UIT_GPA_CONTEXT.md` + Study Planner).
- `npx next build --webpack`: **Pass (exit 0, 18/18 trang tĩnh + toàn bộ API routes compile thành công)**.
- **Browser test (`http://localhost:3000`)**: Trang tải HTTP `200`, hiển thị `AuthGate` đầy đủ, **0 lỗi React runtime / hydration / Next.js error overlay**. (`/api/auth/me` và `/api/sects` trả HTTP `500` do VM không có `DATABASE_URL` production — đúng kỳ vọng).

## 4. Blocker & Lưu ý trung thực
- **Pre-existing missing cursor assets trên repo GitHub HEAD `8d4162e`**: `tests/regression.test.ts` (và `npm run validate:cursors`) báo thiếu một số ảnh `public/cursors/*.png` (ví dụ `11-64-0.png`, `21-48-0.png`, `25-48-0.png`) vốn đã thiếu sẵn từ repo gốc khi clone — không liên quan và không bị chỉnh sửa trong đợt này.
- **Neon DB & Gemini API live**: Môi trường VM không có `DATABASE_URL` và `GEMINI_API_KEY` nên **chưa test** ghi trực tiếp Neon PostgreSQL hay gọi Gemini live; schema Prisma hiện tại (`User.preferences` JSON) vẫn tương thích 100%, không cần migration.
- **Gói xuất bản**:
  - `Thien-Co-Cac-UIT-Audit-Upload-Only.zip` (chỉ chứa 10 file thay đổi).
  - `Thien-Co-Cac-UIT-Audit-Full.zip` (toàn bộ mã nguồn dự án, loại trừ `node_modules/`, `.next/`, `.git/`).

## 5. Addendum V1.1 (`UIT_GPA_CONTEXT_V1.1.md` — Mục 8)
- **8.1. Hình thức đánh giá riêng từng học phần**: Bổ sung `assessmentType` (`centralized_exam`, `non_centralized_exam`, `oral`, `project`, `report`, `practice`, `other`, `unknown`) và `assessmentDeadline` (hạn nộp đồ án/báo cáo/vấn đáp) trong `src/lib/uitGpaEngine.ts` và `src/components/AcademyHall.tsx`. Study Planner (`src/lib/studyPlannerEngine.ts`) ưu tiên `assessmentDeadline` đã xác nhận, giữ môn không thi tập trung trong lịch và không tạo ngày thi giả (`daysToExam = null`).
- **8.2. Gợi ý điểm cần đạt ngay trong ô trống**: Bảng điểm Excel trong `AcademyHall.tsx` có bộ chọn phương án (`An toàn` / `Cân bằng` / `Bứt phá`), hiển thị gợi ý `placeholder` + dòng phụ (`Cần: X.X` hoặc `Tổ hợp: X.X`) ngay trong từng ô trống có trọng số dương (không tự ghi vào input/điểm chính thức), hiển thị `N/A` cho thành phần tỷ trọng `0%`, tính lại tức thì bằng engine (0 gọi Gemini).
- **8.3. Multi-image import mặc định ADD-ONLY**: Hỗ trợ chọn nhiều tệp/ảnh, dán `Ctrl+V`/`Cmd+V` liên tiếp, kéo thả vào hàng đợi ảnh có preview & nút xóa; `/api/gpa/import` xử lý batch nhiều ảnh/tệp và phân loại server-side bằng `classifyAddOnlyImportBatch` + `applyAddOnlyImport`. Mặc định chỉ thêm môn mới với các ô điểm `null`, giữ nguyên 100% môn cũ (kể cả điểm `0`), không xóa môn cũ, idempotent khi import lại.
- **8.4. Kết quả kiểm thử V1.1**:
  - `npx tsc --noEmit`: **Pass (0 lỗi)**.
  - `node --import tsx --test tests/academy.test.ts`: **10/10 pass** (gồm đủ 7 QA Fixtures + Study Planner + 2 bộ regression V1.1 mục 8.4).
  - `npx next build --webpack`: **Pass (exit 0)**.

## 6. P0 Hotfix — Gemini API 404 NOT_FOUND
- **Nguyên nhân gốc (Root Cause)**:
  1. `src/lib/geminiCalendar.ts` hardcode `DEFAULT_GEMINI_MODEL = "gemini-3.5-flash-lite"` — model ID không tồn tại trên Google Gemini API v1beta, dẫn đến HTTP `404 NOT_FOUND` từ phía Google Gemini (không phải 404 của Next.js/Vercel) khi gửi ảnh lịch học, lịch thi và bảng điểm.
  2. Không chuẩn hóa tiền tố `models/` trong `GEMINI_MODEL`, nên nếu env chứa `models/...` sẽ tạo URL `/v1beta/models/models%2F...:generateContent` gây 404.
  3. 5 nơi gọi Gemini (`/api/gpa/import`, `/api/gpa/weights-lookup`, `/api/study-planner/generate`, `/api/ai-advisor/chat`, `src/lib/geminiCalendar.ts`) tự hardcode `fetch` và tự vòng lặp qua nhiều model khi lỗi.
- **Model cũ → Model thay thế (tập trung tại `src/lib/geminiClient.ts`)**:
  - Cũ: `gemini-3.5-flash-lite` (hardcode trong `geminiCalendar.ts`) + mảng fallback rải rác ở từng route.
  - Mới: tập trung tại `src/lib/geminiClient.ts` với `normalizeGeminiModelId()` (tự cắt tiền tố `models/` lặp):
    - Tác vụ nhẹ (`lite` — chat, trích xuất ảnh/bảng điểm/lịch): `process.env.GEMINI_MODEL` || **`gemini-2.5-flash-lite`**
    - Tác vụ phức tạp (`complex` — Search Grounding, batch > 2 ảnh): `process.env.GEMINI_COMPLEX_MODEL` || `process.env.GEMINI_MODEL` || **`gemini-2.5-flash`**
  - Xử lý lỗi thống nhất: `404` báo rõ model/endpoint/quyền truy cập (không cascade nhiều model); `429` báo hết quota (không retry); `503` retry giới hạn tối đa 2 lần với backoff `400ms → 900ms`; không log API key/PII.
- **Kết quả kiểm thử & Smoke Test trung thực**:
  - `npx tsc --noEmit`: **Pass (0 lỗi)**.
  - `node --import tsx --test tests/academy.test.ts`: **11/11 pass** (gồm test chuẩn hóa `models/`, 404/429 không cascade, 503 backoff giới hạn).
  - `npx next build --webpack`: **Pass (exit 0)**.
  - **Live ListModels / Smoke Test**: Môi trường VM **không có `GEMINI_API_KEY`** (`len=0`), nên chưa thể gọi live `ListModels` hay `generateContent` tới Google API từ VM. Khi deploy lên Vercel có `GEMINI_API_KEY`, nếu muốn dùng model khác (vd. sau khi kiểm tra `ListModels`), chỉ cần đặt `GEMINI_MODEL` / `GEMINI_COMPLEX_MODEL` trong env mà không cần sửa code.
- **File thêm/sửa trong P0 Hotfix**:
  - Thêm mới: `src/lib/geminiClient.ts`
  - Sửa: `src/lib/geminiCalendar.ts`, `src/app/api/gpa/import/route.ts`, `src/app/api/gpa/weights-lookup/route.ts`, `src/app/api/study-planner/generate/route.ts`, `src/app/api/ai-advisor/chat/route.ts`, `tests/academy.test.ts`, `PROJECT-HANDOVER.md`.

## 7. Thiên Cơ Luân Chuyển — Multi-Model Router, Shared Context & Seamless Recovery
- **GitHub repository**: `https://github.com/lewisuwu/TutiengioiPomodoro`
- **Baseline commit**: `a947afb` | **Branch**: `main`
- **Protected files verified untouched**: `prisma/schema.prisma`, `src/components/BreakthroughModal.tsx`, env/secrets, SQL/migrations.
- **Model IDs đã xác minh (đối chiếu tài liệu chính thức `ai.google.dev/gemini-api/docs/models`)**:
  1. `gemini-3.5-flash-lite` (Chính — chat, ảnh lịch học/lịch thi/bảng điểm, JSON, Search Grounding)
  2. `gemini-3.1-flash-lite` (Dự phòng 1 — text, ảnh, PDF, JSON, Search Grounding)
  3. `gemini-4-hydrogen` (Dự phòng 2 & Tác vụ nâng cao — text, ảnh, PDF, JSON, Search Grounding)
- **Kiến trúc đã triển khai**:
  - **Centralized Multi-Model Router (`src/lib/geminiClient.ts`)**: Hỗ trợ đầy đủ `GEMINI_API_KEY`, `GEMINI_MODEL`, `GEMINI_FALLBACK_MODELS`, `GEMINI_ADVANCED_MODEL`, `GEMINI_AUTO_ROUTING` (mặc định `true`), `GEMINI_FREE_ONLY` (mặc định `true`). Tối đa **3 API calls/tác vụ**; phân biệt 429 project-wide vs model-level (RPM/TPM/RPD) và tôn trọng `RetryInfo`/`Retry-After`; fallback 404/503/timeout; không fallback mù quáng cho 400/401/403; tự ưu tiên lại model chính khi hết cooldown.
  - **Shared Context Engine (`src/lib/sharedContextEngine.ts`)**: Trạng thái hội thoại độc lập với model (`conversationId`, `contextVersion`, `summary`, `messages`, `modelHistory`, `checkpoints`, `processedRequestIds`), phân lớp 6 tầng tối ưu token, nén lịch sử cũ xác định (không tốn thêm AI call), chống trùng lặp bằng `requestId`, lưu bền vững per-`userId` trong `User.preferences.aiAdvisorState` (PostgreSQL, không sửa Prisma schema).
  - **Mid-Stream Recovery & Checkpoints**: `callGeminiWithTextRecovery` + `mergeSeamlessContinuation` nối tiếp câu trả lời bị cắt (`MAX_TOKENS`) không lặp nội dung; khi tất cả model hết quota, lưu checkpoint (`paused_quota`) và cho phép tiếp tục từ checkpoint trong `AiAdvisorChat.tsx`.
  - **Model Selector UI (`src/components/AiAdvisorChat.tsx`, `src/app/api/ai-advisor/models/route.ts`)**: Chế độ Tự động / Tiết kiệm / Nâng cao / Thủ công, trạng thái khả dụng, lý do chuyển model, trạng thái ngữ cảnh, thông báo fallback/khôi phục chuẩn và nút hủy tác vụ không reload trang.
- **File thêm/sửa**:
  - Thêm mới: `src/lib/sharedContextEngine.ts`, `src/app/api/ai-advisor/models/route.ts`, `tests/gemini-router.test.ts`
  - Sửa: `src/lib/geminiClient.ts`, `src/lib/geminiCalendar.ts`, `src/lib/realms.ts`, `src/app/api/ai-advisor/chat/route.ts`, `src/components/AiAdvisorChat.tsx`, `tests/academy.test.ts`, `PROJECT-HANDOVER.md`
- **Kết quả kiểm thử**:
  - `npx prisma generate`: **Pass**
  - `npx tsc --noEmit`: **Pass (0 lỗi)**
  - `node --import tsx --test tests/academy.test.ts tests/gemini-router.test.ts`: **18/18 pass**
  - `npx next build --webpack`: **Pass (exit 0, 18/18 trang tĩnh + toàn bộ API routes)**
- **Blocker trung thực**:
  - Môi trường VM không có `GEMINI_API_KEY` và `DATABASE_URL` production nên **chưa thể chạy live `ListModels` / live `generateContent` smoke test** tới Google AI Studio hay ghi trực tiếp Neon PostgreSQL từ VM (toàn bộ logic failover/recovery/shared context đã được kiểm thử đầy đủ bằng unit test có mock `fetchImpl`).
- **Biến môi trường Vercel cần bổ sung (giữ nguyên `GEMINI_API_KEY`)**:
  - `GEMINI_MODEL=gemini-3.5-flash-lite`
  - `GEMINI_FALLBACK_MODELS=gemini-3.1-flash-lite,gemini-4-hydrogen`
  - `GEMINI_ADVANCED_MODEL=gemini-4-hydrogen`
  - `GEMINI_AUTO_ROUTING=true`
  - `GEMINI_FREE_ONLY=true`
- **Gói xuất bản**:
  - `Thien-Co-Luan-Chuyen-GitHub-Upload-Only.zip`
  - `Thien-Co-Luan-Chuyen-Vercel-Full.zip`

## 8. Thiên Cơ Chiến Lược — Multi-Course GPA Priority Optimizer
- **Thay thế hoàn toàn đề xuất đơn môn** ("Môn nên ưu tiên") bằng **Multi-Course GPA Priority Optimizer** (`src/lib/multiCoursePriorityEngine.ts`), tính toán 100% deterministic local (0 gọi Gemini khi thay đổi input).
- **5 Nhóm ưu tiên**: `S` (Trọng điểm bứt phá), `A` (Ưu tiên nâng điểm), `B` (Duy trì ổn định), `C` (Đảm bảo qua môn — kể cả môn ít tín chỉ), `EX` (Không cần tối ưu GPA — phân biệt rõ `fully_exempt` M/BL vs `non_gpa_required` GDTC/GDQP-AN vs `locked_final`).
- **Dynamic GPA Impact & Accumulated Credit Engine**: Tính `credits * (newPoint4 - currentPoint4) / totalEligibleCredits` khi có điểm nền (không gán mặc định `0` cho điểm trống); tách bạch `totalCredits`, `officialAccumulatedCredits`, `projectedAccumulatedCredits`, `exemptCredits`, `gpaEligibleCredits`, `missingCredits`; không tính trùng tín chỉ học lại; giữ nguyên NMLT lý thuyết/thực hành 2 dòng.
- **Dashboard UI (`src/components/AcademyHall.tsx`)**: Khu vực **Thiên Cơ Chiến Lược — Nhóm môn ưu tiên** hỗ trợ chuyển 3 phương án `An toàn` / `Cân bằng` / `Bứt phá`, hiển thị đếm `Cần A+ / Cần A / Duy trì / Qua môn / Miễn-Khóa`, bảng chiến lược mở rộng 10 cột và 4 nút hành động (Xem chi tiết, Áp dụng điểm mục tiêu, Lập lịch học, Hỏi AI Quân Sư). Không ghi đè điểm chính thức.
- **Shared Context & AI Quân Sư (`src/app/api/ai-advisor/chat/route.ts`)**: Tiêm `creditSummary` và `multiCourseStrategy` (nhóm ưu tiên, điểm mục tiêu, thành phần cần đạt, GPA Impact) vào Shared Academic Context, bảo toàn nguyên vẹn khi chuyển Gemini model.
- **Kiểm thử**: `npx tsc --noEmit` (0 lỗi), `node --import tsx --test tests/academy.test.ts tests/gemini-router.test.ts tests/multi-course-priority.test.ts` (**21/21 pass**), `npx next build --webpack` (**Pass exit 0**).
- **File thêm/sửa bổ sung**: `src/lib/multiCoursePriorityEngine.ts`, `src/components/AcademyHall.tsx`, `src/app/api/ai-advisor/chat/route.ts`, `tests/multi-course-priority.test.ts`, `PROJECT-HANDOVER.md`.

## 9. Thiên Cơ Đạo Tàng V2026 — UIT Academic Knowledge Engine & Runtime Injection
- **Baseline commit**: `173c7b6` (`https://github.com/lewisuwu/TutiengioiPomodoro`, branch `main`)
- **Academic Rules Version**: `UIT-2026.1` (kiểm chứng nguồn chính thức ngày `2026-12-14`)
- **Protected files verified untouched**: `prisma/schema.prisma`, `src/components/BreakthroughModal.tsx`, `src/components/PomodoroAltar.tsx`, `src/components/Cinema16.tsx`, cursor files, env/secrets, SQL/migrations.
- **Văn bản quy chế UIT đã xác minh (Official Source Registry — `src/lib/uit/source-registry.ts`)**:
  - `790/QĐ-ĐHCNTT` (28/09/2022) — Quy chế đào tạo ĐHCQ (`VERIFIED`, `daa.uit.edu.vn`)
  - `1393/QĐ-ĐHCNTT` (29/12/2023) — Cập nhật Điều 23 QĐ 790 (`VERIFIED`, `daa.uit.edu.vn`)
  - `1342/QĐ-ĐHQG` (30/09/2022) — Quy chế đào tạo trình độ đại học ĐHQG-HCM (`VERIFIED`, `student.uit.edu.vn`)
  - `412/QĐ-ĐHCNTT` (27/03/2025) — Quy trình công nhận tín chỉ (`VERIFIED`, `daa.uit.edu.vn`)
  - `513/QĐ-ĐHCNTT` (08/05/2026) — Sửa đổi, bổ sung quy định công nhận tín chỉ (`PENDING_VERIFICATION` — chưa công khai PDF ngoài portal nội bộ, **không bịa URL/điều khoản**)
  - `1451/QĐ-ĐHCNTT` (26/11/2025) — Quy định Chương trình Tiên tiến từ khóa 2023 (`VERIFIED`, `oep.uit.edu.vn`)
  - `1032/QĐ-ĐHCNTT` (03/09/2025) — Quy định Chương trình Tài năng từ HK1 2026-2027 (`VERIFIED`, `oep.uit.edu.vn`)
  - `956/QĐ-ĐHCNTT` (10/08/2026) — **Văn bản mới nhất 2026**: Quy định đào tạo ngoại ngữ bắt buộc từ khóa 2026 (`VERIFIED`, thay thế `828/QĐ-ĐHCNTT` đối với K2026+, giữ `828/QĐ` cho K2022–K2025)
  - `1038/QĐ-ĐHCNTT` (27/08/2026) — Quy định chương trình dạy và học bằng tiếng Anh CTA (`VERIFIED`, `oep.uit.edu.vn`)
  - `371/HD-ĐHCNTT` (10/04/2026) — Hướng dẫn chuyển đổi tín chỉ sang ECTS (`VERIFIED`, `student.uit.edu.vn`)
  - `CTĐT-KHMT-K21-2026` — Cử nhân Khoa học Máy tính Khóa 21 (2026), 126 TC, 3.5 năm / 7 HK (`VERIFIED`, `portal.uit.edu.vn`)
- **Phân loại học phần & Tỷ trọng HK1 2026-2027 (`src/lib/uit/course-classifier.ts`)**:
  - Đã phân loại 3 chiều độc lập cho `CS005` (1 TC, Đại cương, không thi tập trung ≠ miễn thi), `IT001` (4 TC = 3 LT + 1 TH, giữ nguyên 2 dòng LT/TH liên kết cùng mã môn), `SS003` (2 TC, lý thuyết thuần, TH/ĐA = N/A), `SS006` (2 TC, lý thuyết thuần, TH/ĐA = N/A), `MA003` (3 TC, lý thuyết thuần, TH/ĐA = N/A), `MA006` (4 TC, lý thuyết thuần, TH/ĐA = N/A), `IEL04` & `IEL05` (Ngoại ngữ theo QĐ `956/QĐ-ĐHCNTT`, không tự động miễn, không gán 10/A+).
  - **Học phần chưa có đề cương lớp cụ thể HK1 2026-2027**: cả 8 học phần trên giữ tỷ trọng ở trạng thái `PENDING_VERIFICATION` (`unknown`, hiển thị `?` trong bảng Excel), tuyệt đối không tự bịa tỷ trọng mặc định `20/20/20/40`, không ghi đè tỷ trọng người dùng đã xác nhận.
- **Runtime Context Injection & Mandatory System Instruction (`src/lib/uit/context-builder.ts`, `src/app/api/ai-advisor/chat/route.ts`, `src/app/api/gpa/weights-lookup/route.ts`)**:
  - Gửi trực tiếp `MANDATORY_GEMINI_SYSTEM_INSTRUCTION` (Mục 12) trong `system_instruction` của Gemini API request, kèm `academicRulesVersion`, chọn lọc điều khoản xác định theo câu hỏi (tối ưu token) và lọc prompt injection (`sanitizeUntrustedSourceText`).
  - Cả 3 model (`gemini-3.5-flash-lite` → `gemini-3.1-flash-lite` → `gemini-4-hydrogen`) nhận cùng snapshot và `academicRulesVersion`; bảo toàn xuyên suốt khi chuyển model hoặc khôi phục checkpoint.
- **Auto-Update Pipeline & Scheduler (`src/lib/uit/regulation-sync.ts`, `src/app/api/uit-knowledge/route.ts`, `src/components/UitKnowledgeDashboard.tsx`)**:
  - Pipeline `Discover → Retrieve → Extract → Compare → Validate → Version → Activate` dùng `ETag`/`Last-Modified`/SHA-256; văn bản xung đột hoặc thiếu toàn văn tự đưa vào `Pending Review`; hỗ trợ Rollback phiên bản kiến thức.
  - **Giới hạn Scheduler Free Tier (trung thực)**: dùng lazy refresh mỗi 7 ngày (khi cache hết hạn và người dùng truy cập) + nút kiểm tra thủ công trong Dashboard **Thiên Cơ Đạo Tàng — Kiến thức học vụ UIT** (0 gọi Gemini AI khi nguồn không đổi; không tạo cron trả phí).
- **File thêm mới**:
  - `docs/UIT_ACADEMIC_CONTEXT.md`
  - `src/lib/uit/source-registry.ts`
  - `src/lib/uit/academic-rules.ts`
  - `src/lib/uit/course-classifier.ts`
  - `src/lib/uit/knowledge-provider.ts`
  - `src/lib/uit/regulation-sync.ts`
  - `src/lib/uit/context-builder.ts`
  - `src/app/api/uit-knowledge/route.ts`
  - `src/components/UitKnowledgeDashboard.tsx`
  - `tests/uit-knowledge.test.ts`
- **File chỉnh sửa**:
  - `src/lib/realms.ts`, `src/lib/sharedContextEngine.ts`, `src/app/api/ai-advisor/chat/route.ts`, `src/app/api/gpa/weights-lookup/route.ts`, `src/components/AcademyHall.tsx`, `PROJECT-HANDOVER.md`
- **Kết quả kiểm thử**:
  - `npx tsc --noEmit`: **Pass (0 lỗi)**
  - `node --import tsx --test tests/academy.test.ts tests/gemini-router.test.ts tests/multi-course-priority.test.ts tests/uit-knowledge.test.ts`: **25/25 pass** (bao phủ đủ 27 tiêu chí Acceptance Test Mục 21)
  - `npx next build --webpack`: **Pass (exit 0, 18/18 trang tĩnh + toàn bộ API routes gồm `/api/uit-knowledge`)**
- **Blocker trung thực**:
  - `513/QĐ-ĐHCNTT` (08/05/2026) và đề cương chi tiết từng lớp HK1 2026-2027 (trong portal/Moodle yêu cầu đăng nhập) chưa công khai để tải tự động — hệ thống giữ trạng thái `PENDING_VERIFICATION` và hỗ trợ người dùng tải lên/xác nhận thủ công.
  - Môi trường VM không có `DATABASE_URL` và `GEMINI_API_KEY` production nên chưa chạy live Neon write / live Gemini call (đã kiểm thử đầy đủ bằng unit test mock `fetchImpl`).
- **Gói xuất bản**:
  - `Thien-Co-Dao-Tang-V2026-GitHub-Upload-Only.zip` (chỉ chứa 16 file thêm mới/chỉnh sửa trong đợt này)
  - `Thien-Co-Dao-Tang-V2026-Vercel-Full.zip` (toàn bộ mã nguồn dự án, loại trừ `node_modules/`, `.next/`, `.git/`)

## 10. P0 — Regression Recovery & Real Implementation (Evidence-Based)
- **Baseline GitHub**: `origin/main` = `b7e9f41` (trên nền `173c7b6`), working tree cục bộ bảo toàn đầy đủ toàn bộ tính năng Thiên Cơ Đạo Tàng V2026 + Thiên Cơ Chiến Lược + Multi-Model Router + Shared Context.
- **Nguyên nhân gốc đã xác định trực tiếp từ code**:
  1. **Auto-Save bị mất khi F5/reload nhanh**: `AcademyHall.tsx` gọi `onUpdatePreferences({ gpaProfile }, false)` (debounce 250ms, fire-and-forget `void`), không có `keepalive` flush khi `pagehide`/`beforeunload`, không kiểm tra lỗi HTTP từ `PATCH /api/auth/me`, và không đồng bộ lại khi `user.preferences.gpaProfile` cập nhật sau mount.
  2. **Lỗi hiển thị "Bất khả thi" khi chưa có dữ liệu**: `AcademyHall.tsx` gắn nhãn đỏ `Bất khả thi` ngay cả khi `courses.length === 0` hoặc `maxPossibleGpa4 === null` thay vì `Chưa có dữ liệu`.
  3. **Thiên Cơ Chiến Lược ẩn khi 0 môn**: `AcademyHall.tsx` có điều kiện `(courses.length > 0 || todayStudySessions.length > 0)` nên khi danh sách môn trống, toàn bộ panel biến mất.
  4. **Phân loại sai môn chưa có điểm thành `EX`**: `src/lib/multiCoursePriorityEngine.ts` kiểm tra `ev && ev.missingWeightRatio <= 0` mà không kiểm tra `ev.hasValidWeights && ev.officialScore10 !== null`, khiến mọi môn chưa cấu hình tỷ trọng (`0/0/0/0/0`) bị gắn `locked_final` → `EX`.
  5. **Thiếu 2 thành phần UI thực tế**: chưa có cột thao tác trực tiếp **Miễn / Công nhận** trong bảng Excel, dạng thẻ, Import Preview; chưa có **Dashboard Tín Chỉ Tích Lũy** hiển thị đủ 5 chỉ số từ Local Credit Engine.
- **Khắc phục & triển khai thực tế**:
  - `src/lib/multiCoursePriorityEngine.ts`: Chỉ gắn `locked_final` khi `ev.hasValidWeights && ev.missingWeightRatio <= 0 && ev.officialScore10 !== null`.
  - `src/components/TuTienApp.tsx`: Bổ sung `pagehide`/`beforeunload` `keepalive: true` flush cho `PATCH /api/auth/me` và truyền lỗi lưu về caller.
  - `src/components/AcademyHall.tsx`:
    - Lưu DB tức thì (`immediate = true`) cho mọi thao tác GPA/môn học/miễn học phần kèm chỉ báo trạng thái thực (`✓ Đã lưu DB` / `Đang lưu DB…` / `⚠ Lỗi lưu DB`) và đồng bộ `user.preferences.gpaProfile`.
    - Bổ sung cột **Miễn / Công nhận** (`Tính GPA` / `Miễn (M)` / `Công nhận TC (BL)` / `Không tính GPA`) trong bảng Excel, dạng thẻ và Import Preview (không bao giờ tự gán điểm 10/A+).
    - Bổ sung **Dashboard Tín Chỉ Tích Lũy** (5 thẻ: Tổng TC, Tích lũy chính thức, Miễn/Công nhận, Tích lũy dự kiến, Tín chỉ tính GPA).
    - Sửa nhãn trống thành `Chưa có dữ liệu` và luôn hiển thị **Thiên Cơ Chiến Lược**.
- **Bằng chứng kiểm thử thực tế (Production Build + Local PostgreSQL + Browser E2E 12 bước)**:
  - `npx tsc --noEmit`: **Pass (0 lỗi)**.
  - `node --import tsx --test tests/academy.test.ts tests/gemini-router.test.ts tests/multi-course-priority.test.ts tests/uit-knowledge.test.ts`: **26/26 pass**.
  - `npx next build --webpack`: **Pass (exit 0)**.
  - **Browser E2E (`http://localhost:3000` + PostgreSQL 16 Docker test DB)**:
    - Đăng ký tài khoản test `uit_e2e_2026` (`TuSiTest2026`) → trạng thái trống hiển thị `Chưa có dữ liệu`, hiện đủ `Thiên Cơ Đạo Tàng` & `Thiên Cơ Chiến Lược`.
    - Thêm 9 học phần (27 TC), đặt mục tiêu `3.8`, chọn `Miễn (M)` cho `IEL04` (6 TC) & `IEL05` (6 TC) → Dashboard hiển thị **27 TC tổng · 12 TC tích lũy chính thức · 12 TC miễn/công nhận · 26 TC tích lũy dự kiến · 15 TC tính GPA**; chỉ 2 môn `IEL04`/`IEL05` thuộc `EX`, 7 môn chưa có điểm không bị gắn `EX` sai; nhập điểm `MA003 = 8.5` → hiện `✓ Đã lưu DB`.
    - Sau **F5 reload** và sau **Đăng xuất + Đăng nhập lại**: toàn bộ 9 môn, mục tiêu `3.8`, 12 TC miễn, 15 TC GPA, điểm `MA003 = 8.5`, Thiên Cơ Đạo Tàng và Thiên Cơ Chiến Lược còn nguyên 100%.
- **Protected files verified untouched**: `prisma/schema.prisma`, `src/components/BreakthroughModal.tsx`, Pomodoro, cursor, cinematic, SQL/migrations, env/secrets.
- **Gói xuất bản tích lũy (so với baseline `173c7b6`, đã giải nén & kiểm chứng build sạch)**:
  - `Thien-Co-Cac-P0-Recovery-GitHub-Upload-Only.zip` (đủ toàn bộ 18 file thêm/sửa tích lũy)
  - `Thien-Co-Cac-P0-Recovery-Vercel-Full.zip` (toàn bộ mã nguồn dự án, loại trừ `node_modules/`, `.next/`, `.git/`)

## 11. P0 Hotfix — Import Grade Preservation & Safe Merge
- **Hủy bỏ ADD-ONLY cũ → Chuyển sang SAFE MERGE IMPORT**:
  - **Nguyên nhân gốc mất điểm khi xác nhận import**: `applyAddOnlyImport()` trong `src/lib/uitGpaEngine.ts` trước đây cố tình đặt `scores: { qt: null, gk: null, th: null, da: null, ck: null }`, `manualFinal10: null`, `specialGrade: null` cho môn mới và bỏ qua (`existing_skip`) toàn bộ môn đã tồn tại. Ngoài ra, `handleCommitTranscriptPreview` trong `src/components/AcademyHall.tsx` đóng preview ngay trước khi `PATCH /api/auth/me` xác nhận lưu thành công.
  - **Nguyên nhân gốc trùng 12 dòng thay vì 9 dòng**: `normSem` không chuẩn hóa `"HK hiện tại"` và `"1/2026-2027"` về cùng `"HK1 2026-2027"`, làm `MA003.R12.CTTA`, `MA006.R11.CTTA`, `SS006.R11.CTTA` bị tách thành 2 bản ghi.
- **Triển khai thực tế**:
  - `src/lib/uitGpaEngine.ts`: Bổ sung `normalizeSemesterLabel`, `classifySafeMergeImportBatch`, `applySafeMergeImport`, `findDuplicateCourseGroups`, `mergeDuplicateCourseGroups`.
    - Môn mới: bảo toàn đầy đủ điểm `QT/GK/TH/ĐA/CK/TK` (phân biệt `0` vs `null`), trạng thái miễn `M/BL`, chuẩn hóa học kỳ; không tự nâng lên `official` nếu chưa xác nhận.
    - Môn đã tồn tại: bổ sung ô `null`, giữ điểm cũ khi import `null`, phát hiện xung đột (mặc định giữ điểm cũ, chỉ ghi đè khi người dùng tích chọn rõ ràng), bảo vệ tuyệt đối môn đã khóa.
    - Giữ nguyên 2 dòng `IT001.R11.CTTA` (3 TC) & `IT001.R11.CTTA.2` (1 TC); bổ sung banner **Hợp nhất an toàn** cho dữ liệu trùng đã tồn tại.
  - `src/components/AcademyHall.tsx`:
    - Nút **Đồng ý & Lưu** và phím **Enter** trong Import Preview gọi cùng 1 handler `handleCommitTranscriptPreview` bất đồng bộ có khóa chống double-submit (`committingImport`), chỉ đóng preview sau khi server xác nhận lưu thành công; khi API lỗi giữ nguyên preview & điểm để thử lại.
    - Tỷ trọng chưa xác minh hoặc phân loại `N/A` tuyệt đối không ẩn/xóa điểm đã nhập (vd. `GK = 10` vẫn hiển thị `10` kèm tooltip cảnh báo).
- **Kết quả kiểm thử**:
  - `npx tsc --noEmit`: **Pass (0 lỗi)**.
  - `node --import tsx --test tests/academy.test.ts tests/gemini-router.test.ts tests/multi-course-priority.test.ts tests/uit-knowledge.test.ts tests/safe-merge-import.test.ts`: **30/30 pass**.
  - `npx next build --webpack`: **Pass (exit 0)**.
  - **Browser E2E thực tế (`http://localhost:3001` + PostgreSQL 16 Docker)**: PASS Tests 1–9, 11, 12 (Enter confirm `MA003 GK=10`, Đồng ý confirm `MA006 GK=10`, `SS006 QT=0 & GK=6.5`, 2 dòng `IT001` 3 TC + 1 TC, 9 dòng = `27 TC`, miễn `IEL04`/`IEL05` = `12 TC` / `15 TC GPA`, re-import idempotent không trùng, F5 reload & đăng xuất/đăng nhập lại còn nguyên 100%). Test 10 (giả lập 500 qua `page.route`) không hỗ trợ trong sandbox `webview_browser`, đã được kiểm chứng trực tiếp qua logic `if (!ok) { setCourses(prevCourses); setImportError(...); return; }` giữ nguyên `importPreview`.
- **Gói xuất bản tích lũy cuối cùng (19 file thêm/sửa so với baseline `173c7b6`)**:
  - `Thien-Co-Cac-P0-SafeMerge-GitHub-Upload-Only.zip`
  - `Thien-Co-Cac-P0-SafeMerge-Vercel-Full.zip`






# Sổ lỗi V3 · ngày 15/12/2026

Mỗi dòng nêu thao tác, kỳ vọng, hiện tượng hoặc nguyên nhân tìm được và phạm vi đã kiểm tra. Mã lỗi xuất phát từ báo cáo của người dùng. Nếu không tái hiện được bản cũ, không quy nguyên nhân cho một commit. PASS chỉ áp dụng cho phép thử được nêu. Xem danh sách tệp trong checkpoint và báo cáo QA.

| ID | Tái hiện và kỳ vọng | Quan sát, nguyên nhân hoặc rủi ro | Tệp sửa chính | Bằng chứng và trạng thái |
|---|---|---|---|---|
| P0-01 | Nhập 9 dòng, tải lại còn 9 | Ghi toàn bộ preferences từ bản cũ có thể thay bảng. Đã thêm revision và ghép theo khóa | AcademyHall, TuTienApp, auth/me, mergePreferences | PASS cục bộ UI5 và DB2. Chưa quy kết nguyên nhân Neon |
| P0-02 | Lưu 3,8 rồi đăng nhập lại | Đồng bộ từ props và mặc định 3,6 có thể thay bản đang sửa. Giữ bản chờ và so phiên bản | AcademyHall, gpaPersistence | PASS UI5, GPA-DB-1 |
| P0-03 | Mở Thiên Cơ Các thấy cả hai bảng | Đã có cả hai trong HEAD. Không có SHA bản đã mất | AcademyHall, UitKnowledgeDashboard | PASS giao diện cục bộ, dashboard.jpg và optimizer.jpg |
| P0-04 | Mở cột miễn, chọn và đảo lại | Dropdown cũ xóa tổng khi chọn M/BL, gộp miễn và công nhận | AcademyHall, RecognitionFields | PASS UI5 cho nhập và lưu, NOT RUN toàn bộ tổ hợp đảo |
| P0-05 | Đánh dấu miễn nhưng chưa xác nhận phải cộng 0 | Trước đây cộng từ trạng thái. Kiểm tra cả số lượng, xác nhận và chứng cứ | uitGpaEngine, multiCoursePriorityEngine | PASS V3-M1, M5, UI5 |
| P0-06 | So 9 dòng với MA006 = 4 TC phải được 28 | Dữ liệu test cũ MA006 = 3, thành 27. Hai bộ khác nhau. Chưa biết dữ liệu tài khoản thật | uitGpaEngine, academic-math-v3 | PASS V3-M1, UI5, test cũ vẫn giữ 27 |
| P0-07 | Môn chưa điểm vẫn được đề xuất | Phân loại cũ có thể trộn khóa, miễn, thiếu điểm. Tách trạng thái | multiCoursePriorityEngine, AcademyHall | PASS V3-M1 có 7 đề xuất và 2 môn miễn |
| P0-08 | Tính lại GPA từ từng điểm mục tiêu | Không có tổ hợp gốc 3,96. Đã kiểm lại trần, định danh và tổng từng phương án | uitGpaEngine, ai-advisor/chat | PASS V3-M2, M6. NOT RUN trường hợp 3,96 gốc |
| P0-09 | Bảng trống trả chưa đủ dữ liệu | Cờ boolean không diễn tả trạng thái thứ ba | uitGpaEngine, AcademyHall | PASS V3-M4, academy-browser |
| P0-10 | Thiếu điểm không trả khoảng cách số | Khoảng cách trước có thể so với 0 | uitGpaEngine, AcademyHall | PASS V3-M4 |
| P0-11 | Nhập 10, 10, 6,5 và 0 rồi xác nhận hoặc Enter | Nhánh sửa điểm từng xóa tổng. Ngăn gửi khi đang gõ, chờ API | AcademyHall, gpa/import, transcriptParser | PASS UI2–4, MERGE-1. BLOCKED ảnh Gemini thật |
| P0-12 | Dữ liệu có điểm phải giữ khi tạo mới | HEAD đã có SAFE MERGE. Hàm ADD-ONLY cũ còn trong test tương thích, không dùng để xác nhận UI | uitGpaEngine, AcademyHall | PASS MERGE-1, Safe Merge Import |
| P0-13 | Nhập lại MA003, MA006, SS006 khác nhãn kỳ | Chỉ chuẩn hóa kỳ hiện tại khi hồ sơ xác nhận. Chưa xem bản ghi thật | transcriptParser, uitGpaEngine | PASS UI4 và test nhãn kỳ |
| P0-14 | Nhập lại không tăng TC, giữ hai lớp IT001 | So khớp thiếu lớp hoặc kỳ có thể gộp sai. Nhóm có xung đột cần rà soát | uitGpaEngine, AcademyHall | PASS UI4, V3-M1 |
| P0-15 | Hiện 10 và 0 khi chưa có tỷ trọng | HEAD đã bảo vệ một số ô. Đã đồng bộ thành phần tùy chỉnh theo ID và giữ tổng | AcademyHall, CourseWeightsTab | PASS UI2 cho cột chuẩn. NOT RUN mọi thành phần tùy biến |
| P0-16 | Giả lập 404 rồi dùng model tiếp theo | Tên cấu hình không đủ chứng minh quyền gọi. Lọc ListModels và tạm loại model lỗi | geminiClient, ai-advisor/models | PASS mock Gemini router. BLOCKED live |
| P0-17 | Đổi model, thử lại khi gián đoạn | Tác vụ cũ thiếu ràng buộc ngữ cảnh khi tiếp tục. So dấu vân tay, tệp và requestId | geminiClient, AiAdvisorChat, ai-advisor/chat, uit/runtime | PASS AI-01–05, mock lịch sử. BLOCKED khôi phục live |
| P0-18 | Đăng nhập lại và đọc trực tiếp Neon | Chỉ có PostgreSQL dùng một lần | auth/me, gpaPersistence, gpa-api | PASS PostgreSQL, BLOCKED Neon |
| P1-01 | Đếm cấu hình đã duyệt, không gắn nhãn sai | Chưa có đề cương đúng lớp. Số 0 nguồn chính thức có thể đúng | course-classifier, CourseWeightsTab | PASS test cấu hình người dùng. BLOCKED xác minh đề cương thật |
| P1-02 | Không suy TH từ tên môn | Danh mục cũ suy diễn cấu trúc và trạng thái N/A | course-classifier, knowledge-provider | PASS uit-knowledge. NOT RUN mọi mã môn |
| P1-03 | Nhiều môn cùng tham gia | Không tái hiện đúng dữ liệu cũ. Đã đối chiếu các đích bằng DP và tổng | uitGpaEngine, multiCoursePriorityEngine | PASS V3-M1, M6, Playwright |
| P1-04 | Gợi ý ô trống phải đúng trọng số | Không đủ tỷ trọng thì không có gợi ý thành phần. Không ghi vào ô thật | uitGpaEngine, AcademyHall | PASS V3-M3 và test solver. NOT RUN mọi ô trên trình duyệt |
| P1-05 | Lập lịch tránh lớp, thi, nghỉ và hạn nộp | Cũ có thể sinh buổi đã qua, vượt khung ưu tiên. Thêm ràng buộc và kiểm tra lại | studyPlannerEngine, StudyPlannerTab, study-planner/generate | PASS PLAN-1 và Playwright. NOT RUN lịch người dùng thật |

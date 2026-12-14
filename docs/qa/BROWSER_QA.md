# Nghiệm thu Thiên Cơ Các trên trình duyệt và PostgreSQL

Ngày 15/12/2026 theo giờ Việt Nam. Máy thử cục bộ dùng Linux x64, Node 24.24, Next 16.5.0 dev webpack, PostgreSQL 19.0 từ gói thử nghiệm @embedded-postgres/linux-x64, Prisma 6.19.3, Playwright Python 1.62 và Chromium 158 headless. Ảnh JPG trong thư mục này chụp từ ứng dụng đang chạy, có chỉ báo của Next dev. Có cảnh báo React về khóa trùng khi đồng bộ thế giới trước khi vào Thiên Cơ Các. Phạm vi thử không xác định nguyên nhân của cảnh báo đó.

Dữ liệu thử là CSV tổng hợp của mục 14.1, 2 dòng IT001, GK của CS005 bằng 0, SS006 bằng 6.5, MA003 và MA006 bằng 10. Người dùng mới tạo ngẫu nhiên, chương trình chuẩn chỉ dùng thử. Không có tài liệu học vụ cá nhân, khóa Gemini hoặc kết nối Neon. Thử nghiệm chạy theo từng đợt trong khi phát triển, không chứng nhận bản triển khai.

| ID / yêu cầu | Dữ liệu và kỳ vọng | Quan sát và bằng chứng | Kết quả |
| --- | --- | --- | --- |
| DB1 / 26.2 | Hai tài khoản, từ chối ghi không xác thực, giữ dữ liệu sau đăng nhập | tests/gpa-api.mjs GPA-DB-1 so sánh thêm bản ghi Prisma trực tiếp, đạt kiểm tra quyền, tính hợp lệ và gửi lại | PASS |
| DB2 / 21.3 | Hai lần ghi cạnh tranh, chặn bản cũ | tests/gpa-api.mjs GPA-DB-2 phát hiện xung đột và chặn gửi lại bản cũ | PASS |
| UI1 / 28 A–B | Mở từ menu, chọn hồ sơ thử | PATCH thành công, dashboard.jpg hiện hồ sơ | PASS |
| UI2 / 28 C–G | CSV hiển thị 9 dòng, giữ cả số 0 khi lưu | preview.jpg, grades.jpg, 9 dòng, 28 TC, bốn ô GK khớp khi chưa biết tỷ trọng | PASS |
| UI3 / 15.8 | Enter trong ô không gửi, lỗi lưu không đóng bảng | Mô phỏng HTTP 503 cho PATCH bằng Playwright sau bước Enter, thấy “Lỗi lưu QA unavailable”, nhập lại thành công sau bỏ chặn | PASS |
| UI4 / 28 H–L | Nhập lại bằng Enter trên nút xác nhận | reimport.jpg báo 9 giữ nguyên. Sau Enter vẫn 9 dòng, 2 lớp IT001 và 28 TC | PASS |
| UI5 / 28 M–O và Z | Xác nhận 6 TC mỗi IEL04, IEL05 với minh chứng giả lập, đặt 3.8. Tải lại và đăng nhập lại phải khôi phục | dashboard.jpg, tổng 28, công nhận 12, tích lũy 12, tính GPA 16. Kiểm tra lại điểm, 12 TC tích lũy và 3.8 sau đóng Chromium, mở mới. Đăng xuất và đăng nhập bằng API thật trên máy thử | PASS |

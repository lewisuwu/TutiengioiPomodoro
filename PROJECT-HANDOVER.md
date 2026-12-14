# Thiên Cơ Các · bàn giao phiên bản thử nghiệm V3.0

Ngày 15/12/2026, giờ Việt Nam. Chưa cấp chứng nhận triển khai thật.

## Khôi phục

- [Repo gốc](https://github.com/lewisuwu/TutiengioiPomodoro) nhánh main. Lúc sao chép, HEAD, origin/main và main là `676fd284fd19ff736a7c182054554cdb4fa2a872`. Không có thay đổi staged, unstaged hay tệp lạ trước sửa. Đã giữ nhánh cục bộ checkpoint-v3 tại mốc này. Lần kiểm tra từ xa sau khi khởi động lại gặp lỗi chứng chỉ TLS. Không xác nhận được thay đổi mới hơn trong thời gian làm việc, gói phát hành hoặc gói dịch vụ Vercel.
- Lịch sử AcademyHall từ 0db594e qua 8d4162e, dfb614a, fd9db16, 173c7b6, b7e9f41, efb2fe0 tới 676fd28. Handover cũ dùng 8d4162e. Mốc a7bfd57 không được dùng. Bản gốc mới đã có các bảng Đạo Tàng, Chiến Lược, lựa chọn M/BL, bộ tối ưu, hàng đợi SAFE MERGE, chat, đồng bộ hồ sơ và planner. Không đủ bằng chứng xác định lần mất giao diện trên Vercel. Không ghép các ZIP hotfix cũ.
- Mã V3 là thay đổi cục bộ chưa commit trên main. Hai ZIP giữ trọn thay đổi. Không push, không deploy, không đổi bí mật, schema hay dữ liệu thật. Đọc IMPLEMENTATION_CHECKPOINT.json để biết từng đường dẫn thay đổi. Không đưa ảnh con trỏ do lệnh build tự tạo vào bản vá.
- Mã nguồn sử dụng Next.js 16.5.0 webpack, React 19.3.1, TypeScript, CSS của dự án, Prisma 6.19.3, PostgreSQL. Không thấy Tailwind trong dependencies. Thêm @e965/xlsx 0.20.3 cho bảng tính Excel nhị phân. Không cần migration cho các trường mới dùng User.preferences hiện có.

## Thay đổi và giới hạn

- Tách tổng điểm, điểm thành phần, điểm mục tiêu và tín chỉ được duyệt. Áp dụng chiến lược chỉ ghi mục tiêu sau khi xem trước. Hoàn tác không khôi phục đè điểm mới. Tín chỉ công nhận cần số lượng, minh chứng và xác nhận. Không thay đổi điểm khi chuyển trạng thái miễn. Giữ riêng buổi thi được miễn và môn được miễn.
- Nhập bảng tính trên máy chủ bằng parser, không cần gọi Gemini. Ảnh và PDF cần đồng ý gửi tới Google. Dữ liệu mới mặc định là dự kiến. Giữ điểm 0, bảo vệ xung đột, không ghi bảng điểm khi phân tích, chờ phản hồi đúng phiên bản trước khi đóng. Học Lịch chỉ lấy lịch thi khi khớp lớp, vẫn giữ sự kiện độc lập.
- Mỗi lần lưu GPA kiểm tra phiên đăng nhập, tài khoản đích và revision. Chống ghi cũ qua cập nhật có điều kiện trên chuỗi JSON. Các route nền chỉ ghép khóa liên quan. Hai route kết thúc phiên Pomodoro thêm điều kiện so sánh preferences để không ghi đè thay đổi song song. Không sửa công thức tu luyện. Có thể cần thử lại khi hai thao tác cùng sửa thiết lập.
- Bản nháp sessionStorage theo ID tài khoản, tối đa 24 giờ trong thẻ, đối chiếu khi khôi phục. Không đảm bảo khôi phục sau khi đóng thẻ trước khi máy chủ nhận dữ liệu. Lịch học và hồ sơ kiến thức chưa có cơ chế bản nháp tương đương GPA.
- Quân Sư dùng systemInstruction, ảnh chụp ngữ cảnh, lịch sử rút gọn, kiểm tra GPA nội bộ và mã yêu cầu. Các tác vụ ảnh khi khôi phục sau tải lại có thể yêu cầu cùng tệp. Không bảo đảm giữ toàn bộ hàng đợi khi trình duyệt đóng. Chỉ gửi tối đa 35 chi tiết môn trong phần ngữ cảnh rút gọn. Chat từ chối yêu cầu trên 120 môn thay vì tính trên dữ liệu bị cắt. Bộ xếp lịch dùng giờ Việt Nam, giờ bận do người học nhập và thời hạn Học Lịch. Dành trọn ngày có sự kiện khi không có thời điểm kết thúc tin cậy. Chưa có từng khung rảnh khác nhau cho mỗi ngày hay điều khiển ưu tiên thủ công riêng.
- Đạo Tàng kiểm tra có điều kiện bằng HTTP khi mở sau hạn mặc định 7 ngày hoặc nhấn nút. Giới hạn nguồn, từ chối chuyển hướng, kiểm tra nội dung tối đa 4 MiB nếu thiếu ETag và Last-Modified. Không có cron. Không tự kích hoạt quy định mới. Phát hiện thay đổi trang không xác minh nội dung văn bản. Chưa tự trích xuất mọi sửa đổi hay gán đúng phiên bản lịch sử cho từng lần học. Chưa xác nhận chương trình cụ thể K2026, chưa có bộ tỷ trọng chính thức khớp lớp. Chưa có đồng bộ tự động toàn bộ đề cương. Gói miễn phí ưu tiên cấu hình thủ công, đề cương người dùng cung cấp và nguồn đã lưu.
- Xem UIT_ACADEMIC_CONTEXT.md, ACADEMIC_EVIDENCE_MATRIX.md, docs/VERIFICATION.md, docs/BUG_REGISTER.md, docs/qa/BROWSER_QA.md và ảnh JPEG. Tài liệu V16 cũ chỉ mô tả mốc lịch sử.

## Cài đặt và kiểm tra

1. Chọn một ZIP. Giải nén Full-Source vào thư mục mới. Hoặc từ bản sao sạch đúng SHA trên, giải nén Changed-Files vào gốc repo. Không xóa tệp. Nếu main đã tiến thêm, so sánh thay đổi trên nhánh riêng trước khi hợp nhất.
2. Dùng Node.js 24.24, npm 11.21.3 như môi trường thử. Đặt DATABASE_URL cho PostgreSQL đã có schema của dự án và JWT_SECRET riêng phía máy chủ. Không thay giá trị trên Vercel nếu đang sử dụng. Mẫu .env.example chỉ chứa chỗ trống và chính sách. Cần GEMINI_API_KEY cho AI, không cần cho toán và nhập bảng. Đừng đưa .env vào git.
3. Chạy npm ci, npm run build, npx tsc --noEmit, npm test, npm run lint rồi npm start. Build chạy validate:cursors, prisma generate và next build --webpack. Trên cây sạch phải khôi phục ảnh bằng npm run validate:cursors trước nếu chạy test trước build. Không chạy db push trên Neon thật. Các bài integration chỉ chạy với PostgreSQL cục bộ dùng một lần, xem docs/VERIFICATION.md.
4. Kiểm tra sau triển khai được phép trên tài khoản thử riêng. Nhập bộ 9 dòng, đổi mục tiêu 3,8, đối chiếu mã lớp và điểm sau khi tải lại và đăng nhập lại. Xem phản hồi PATCH và đọc bản ghi tương ứng trên cơ sở dữ liệu thử. Kiểm tra hai thẻ và phản hồi 409. Kiểm tra đồng hồ đang chạy, lịch thủ công và quyền tài khoản. Đối chiếu ListModels trước khi thử một yêu cầu AI không chứa dữ liệu cá nhân.
5. Hoàn tác bằng cách dừng ghi mới, giữ bản sao an toàn của preferences theo tài khoản, khôi phục bản phát hành trước từ commit gốc trong thư mục tách biệt. Xem xét ứng dụng cũ có thể bỏ qua trường mới hoặc ghi đè JSON. Không xóa DB, không hạ schema. Nếu có sự cố dữ liệu, đối chiếu từng bản ghi trước khi phục hồi có phê duyệt.

## Chuyển phiên

Đọc checkpoint và trạng thái git rồi kiểm tra đúng SHA hoặc nạp toàn bộ bản vá. Bước tiếp theo là kiểm thử cùng bộ dữ liệu trên nhánh Neon thử nghiệm có quyền, xác minh tài liệu chuyển tiếp cho chương trình thực tế và chạy thử mô hình được tài khoản cấp quyền. Không dùng tài khoản học tập thật để thử. Không có tác vụ chạy ngầm sau bàn giao.

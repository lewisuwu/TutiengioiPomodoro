# Tĩnh Tâm Tiên Lộ V16 · Vạn Giới Tiên Đồ
**Release Candidate** · Nâng cấp từ V15 Expanded. Phạm vi từng yêu cầu có trong V16-FEATURE-TRACKER.md.

## New · Mới
- Tiên đồ gồm 10 vùng và 46 bậc thật. Xem trước vùng khóa, xem mốc EXP và lịch sử chuyển cảnh giới. Động phủ có 5 bí cảnh, 4 tranh mới, tùy chọn camera và giảm chớp.
- Lớp hoạt cảnh Canvas dùng chung cho cổng rồng, phi kiếm, Tứ tượng, phá giới, huyết nguyệt và kim quang. Có kết quả riêng từ API và thư viện xem thử. Thêm trang trí pháp bảo, danh hiệu và hào quang.
- Học phủ hỗ trợ công pháp, mục tiêu, ngày thi, hạn nộp, ghi chép tùy chọn, lịch nhiệt và thống kê. API study chỉ lấy phiên tập trung hoàn thành của người dùng hiện tại.
- Tạm dừng và tiếp tục bằng máy chủ. Gắn mã công pháp, mã đồng hành vào phiên. Âm tổng hợp ngũ cung, bốn môi trường, năm nhóm âm lượng.
- Kiểm thử cục bộ, SQL bổ sung, hướng dẫn quay lại V15 và bộ ảnh thử nghiệm.

## Improved · Cải tiến
- Thanh thông tin bên trái và tiến trình bên phải dùng chung lề với phần học. Menu có biểu tượng, dialog gốc, bàn phím và thẻ chọn cỡ chuột thật.
- Hộ pháp có trạng thái hoạt động, hình xem trước, thời gian cùng học và vòng kim quang. Pháp bảo đổi số vòng ấn theo thời gian.
- Tài khoản quản trị hiện hữu giữ công cụ cũ và có Kim Long trong Thiên kiếp. Không cấp quyền theo đạo hiệu.

## Fixed · Đã sửa
- Bổ sung lệnh quản trị đặt lại mật khẩu cho đúng tài khoản Lewis đã tồn tại,
  không tạo nick mới và không sửa tiến trình. Mật khẩu không được nhúng vào mã.
- 48 và 80 px bị hai fallback CSS liên tiếp. Tách PNG và chỉ ghép fallback một lần.
- Loại bỏ chờ cổng vào khi tải xong và chờ bắt buộc 5,6 giây sau POST đột phá. Giữ phát lại cổng chủ động.
- Không hủy phiên hiện tại khi gửi start trùng. Khóa dòng và kiểm tra trạng thái khi nhận thưởng, chặn ghi đè đột phá đồng thời. Bảo vệ các bộ đếm khi sửa tùy chọn.
- Bỏ mật khẩu quản trị nhúng, tự tạo Lewis và JWT dự phòng. Bản sao gắn chữ ký tài khoản, không cắt còn 500 phiên, chặn phục hồi giữa phiên.

## Optimized · Tối ưu
Tải riêng modal và PNG, đóng bộ chọn thì tháo nội dung, giới hạn DPR và hạt, hạ mức tự động sau hai mẫu thấp và tăng sau năm mẫu ổn định. Tạm ngừng hiệu ứng khi trang ẩn. Lệnh build không ghi DB.

## Preserved · Bảo toàn
Giữ file ảnh gốc, mã và điều kiện giờ mở 27 chibi, các hộ pháp nguyên bản, công thức EXP, chi phí, xác suất, thưởng và phạt của V15. Giữ cấu trúc tài khoản, chức năng sao lưu, chủ đề, tông môn, nhiệm vụ, bộ đếm nhỏ, đổi mật khẩu và quản trị. Không thêm dịch vụ AI, quảng cáo hoặc thanh toán.

## Known limitations · Giới hạn
Không phải bản phát hành production đã duyệt. Chưa thử dữ liệu thật, Vercel hay thiết bị cảm ứng vật lý. Một số cảnh ghép kỹ thuật 2D và sprite, chưa đạt chuẩn hoạt ảnh điện ảnh toàn phần. Máy thử phần mềm không đạt 60 FPS. Các thiết lập thẩm mỹ, danh hiệu đã xem, tên môn, ghi chú và lịch nằm theo tài khoản trên trình duyệt. Chưa đồng bộ các mục này vào bản sao máy chủ. Tệp V15 chưa ký cần xác minh riêng. Xem thêm báo cáo QA và hiệu năng.

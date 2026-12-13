# V16 · Nhật ký phát triển
0. Đã khóa nguồn theo SHA, tái hiện lỗi cursor và chạy baseline. Xem SOURCE-AUDIT.md.

1. Tách 324 PNG và bỏ fallback lặp. Loại bỏ chờ boot. Lưu trạng thái pause, môn và bạn ở PostgreSQL. DB thử nghiệm đã nhận SQL bổ sung. Chống start trùng và bảo vệ giao dịch đột phá. Khóa nhánh tạo hoặc đặt lại mật khẩu quản trị. Tệp phục hồi cần chữ ký hoặc SHA được duyệt.

2. Nền tảng đã có bộ ngân sách 12–96 hạt, trần DPR, âm tổng hợp Web Audio và hàm điều chỉnh chất lượng theo chuỗi mẫu.

3. Gắn Cinema16, bản đồ chuyển động, cổng, kiếm, mặt nạ hổ và rùa cùng rig rồng, chim V15. Tách âm và hủy timeline. Modal nhận kết quả trước khi trình diễn và cho bỏ qua.

4. Bổ sung Tiên đồ, chế độ ngắm cảnh, thiết lập không gian, bộ sưu tập pháp bảo và đồng hành. Dùng tài nguyên V15, không thay ngưỡng hoặc cơ chế EXP.

5. Thêm thống kê phiên đã xác nhận theo ngày Việt Nam, công pháp, lịch, nhật ký, đếm ngược, huy hiệu, âm ngũ cung và 5 kênh âm. Lưu cục bộ phần cá nhân hóa.

6. Căn lề chung cho thanh điều hướng, hồ sơ, thanh công cụ và nội dung. Modal dùng dialog, có chế độ giảm chuyển động.

7. Qua type-check, lint, build, 85 bài Node, thử API trên PostgreSQL riêng và chạy Chromium. Có 81 tổ hợp CSS, 24 ảnh và bốn mức đo. Còn giới hạn trong V16-QA-REPORT.md và V16-PERFORMANCE-REPORT.md.

8. Phát hành dưới dạng Release Candidate. Đối chiếu từng tệp với V15, tạo Patch, Full, báo cáo và ảnh riêng. Không đẩy Git hoặc triển khai. Cần thử snapshot đã ẩn danh, thiết bị thật và Vercel Preview trước khi cân nhắc production.

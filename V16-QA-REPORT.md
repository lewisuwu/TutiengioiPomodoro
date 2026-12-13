# V16 · Kiểm thử Release Candidate
Ngày 14/12/2026 theo giờ Việt Nam. Kiểm thử ở máy cục bộ với tài khoản dùng một lần. Không kết nối production, không thay mật khẩu người dùng thật, không đẩy Git hoặc triển khai Vercel. Ảnh minh họa có số liệu của phiên thử nghiệm.

## Môi trường và trình tự

Node 24.24.0, npm 11.21.3, Next.js 16.5.0, React 19.3.1, Prisma 6.19.3, PostgreSQL tạm và Chromium 158.0.8127.0 headless. Dùng biến môi trường tách biệt. Bản V15 chỉ chạy các bước an toàn, bỏ bước tự đẩy schema trong build.

| Bước | Kết quả thực đo |
|---|---|
| npm ci --offline --ignore-scripts | Không có đủ cache, ENOTCACHED |
| npm ci --ignore-scripts --no-audit --no-fund --legacy-peer-deps | Cài được 381 gói |
| npm ci --no-audit --no-fund --fetch-retries=1 | Cài sạch ở thư mục chỉ chứa manifest và lockfile, 381 gói, có cảnh báo peer và script |
| V15, prisma generate, tsc --noEmit, next build --webpack | Qua. ESLint riêng báo 24 lỗi, 5 cảnh báo. Không có bộ test V15 |
| node --import tsx scripts/cursors.cjs | Xuất 324 PNG từ dữ liệu nhúng V15 |
| node_modules/.bin/tsc --noEmit và npm run lint | Cả hai trả mã 0 trên V16 |
| npm test | 85 đạt, 0 lỗi, 0 bỏ qua. Gồm 81 kiểm ảnh và 4 kiểm tra về mốc, cảnh giới, thống kê và đồ họa |
| npm run build | Prisma generate và Next webpack thành công, tạo 17/17 trang tĩnh. Không ghi DB |
| prisma db push --schema ../v15/prisma/schema.prisma --skip-generate | Chỉ dùng một lần trên DB thử trống để mô phỏng cấu trúc ban đầu |
| prisma db execute --schema prisma/schema.prisma --file prisma/v16.sql | Áp dụng được vào schema V15 thử, không thử trên bản sao dữ liệu thật |
| next start --hostname 127.0.0.1 -p 3216, sau đó node tests/local-integration.mjs với trình duyệt | Hoàn thành toàn chuỗi. Xem các kiểm tra API và giao diện bên dưới |

## Kết quả theo nhóm

- **A · Tài khoản.** Đăng ký, đăng nhập sai và đúng, đăng xuất, đổi mật khẩu, hiện và ẩn mật khẩu. Người thường nhận 403 ở API quản trị và không chạm được phiên tài khoản khác. Tài khoản quản trị giả lập cục bộ chạy được tám tác vụ. Tệp sao lưu đã ký xuất rồi nhập được, bản bị sửa và khác chủ bị từ chối. Chưa thử Drive, toàn bộ luồng quên mật khẩu hay snapshot production.
- **B · Pomodoro.** Thử hai yêu cầu bắt đầu, tạm dừng, tải lại, tiếp tục, kết thúc, hủy và nghỉ. Tua thời điểm bắt đầu trong DB thử để xác minh phần thưởng, không tạo lịch sử thật. Hai yêu cầu hoàn thành đồng thời nhận 200 và 409, phiên tập trung 15 phút nhận 50 EXP một lần, phiên nghỉ 0 EXP. Bế quan và Escape dùng được. Ngắt mạng khoảng 550 ms phát sinh ERR_INTERNET_DISCONNECTED dự kiến, nối lại và tải lại vẫn khôi phục phiên. Chưa thử mất mạng dài đúng lúc nhận thưởng, tắt máy hoặc nhiều tab tranh chấp kéo dài.
- **C · Độ kiếp.** API qua đột phá nhỏ và lớn, có lần thất bại thực tế từ bậc 45 xuống 44. Khi xem thử không có POST độ kiếp. Sau một thao tác thật và bỏ qua chỉ ghi một POST. Chưa thử tải lại đúng lúc gửi yêu cầu, mọi xác suất, chuỗi đột phá đồng thời hoặc mọi mức tiêu hao.
- **D · Đồng hành.** Kiểm tra cú pháp CSS của V15 bằng Chromium, số mẫu hợp lệ ở 48/64/80 lần lượt là 0/27, 27/27 và 0/27. V16 kiểm từng PNG, kích cỡ, alpha và nội dung gốc cho bốn khung mỗi mẫu. Trên trang thật, chọn từng mẫu và phát pointerdown tổng hợp, đọc CSS khung 0 rồi 1 và hotspot giữa 24/32/40. Kết quả 27/27 ở từng cỡ, không có mẫu sai. Kiểm tra trở về khung nghỉ sau chuỗi nhấn, đổi giao diện, vùng nhập chữ, tải lại, giảm chuyển động và điều kiện giờ. Ảnh 19 hiển thị kích thước trong trình chọn. Chromium headless không chụp được con trỏ của hệ điều hành. Chưa thử mọi link, tỷ lệ DPI hoặc trình duyệt âm thầm từ chối cursor.
- **E · Hoạt cảnh.** Mở 10 cảnh chính và nhánh thất bại mẫu, kiểm tra bỏ qua, đóng thư viện, ảnh 12–16 và kết quả API ở ảnh 18. Chưa kiểm đủ cả 20 nhánh, nghe đồng bộ âm qua loa, đếm mọi audio node hoặc thử rò rỉ dài hạn.
- **F · Đồ họa.** Ghi mẫu cả bốn mức. Kiểm thử hàm điều chỉnh tự động, không đổi ngay sau một mẫu thấp. Xem V16-PERFORMANCE-REPORT.md. Chưa kiểm thiết bị yếu vật lý, nền ẩn nhiều giờ hay tự phục hồi trên nhiều GPU.
- **G · Tính năng mới.** Mở bảy hộp thoại, bản đồ, động phủ, Trúc Lâm, pháp bảo, bộ sưu tập, Học phủ, Thiên âm và thư viện. Thêm công pháp và lịch, tải lại, chọn ngày trên lịch nhiệt. Kiểm tra thống kê theo giờ Việt Nam. Đo tràn ngang ở 320, 390, 768, 1024, 1366 px, giá trị lớn nhất 0 px trong các hộp thoại đã thử. Chưa bao phủ mọi thao tác chỉnh sửa, chuỗi mở khóa, nội dung dài, tương tác cảm ứng và bàn phím đọc màn hình.
- **H · Phát hành.** Đạt các bước cục bộ ở bảng trên. Không xác minh được khả năng nâng cấp dữ liệu người dùng thực tế qua bản chụp, phục hồi sau sự cố, Firefox, Safari, bản Vercel Preview và production. Chưa đủ điều kiện đưa lên production.

## Tái lập kiểm thử tích hợp

Chỉ chạy trên PostgreSQL mới, cách ly, đúng địa chỉ kiểm tra ở đầu tests/local-integration.mjs. Không dùng proxy hoặc đường hầm tới DB thật. Test tạo tài khoản và thay đổi thời gian trên dữ liệu dùng một lần. Dựng schema trong DB rỗng, tạo JWT_SECRET thử ngẫu nhiên và chạy server từ bản build như trên. Ở cửa sổ khác, giữ cùng DB thử và chạy lệnh dưới. Trình duyệt là bộ kiểm thử tùy chọn, không cần khi build. Máy thử dùng bản sao tests/browser.mjs trong thư mục công cụ riêng, với playwright-core 1.66.0 và @sparticuz/chromium 158.0.1. Chạy từ thư mục gốc dự án, ảnh ghi vào ../V16-PREVIEW.

```sh
LOCAL_DISPOSABLE=yes node tests/local-integration.mjs
# Nếu đã cài hai gói trình duyệt trong thư mục QA riêng
cp tests/browser.mjs "$QA_DIR/view.mjs"
LOCAL_DISPOSABLE=yes BROWSER="$QA_DIR/view.mjs" node tests/local-integration.mjs
```

Các lần chạy đầu phát hiện trình kiểm thử tự thêm trường HTTP vào tệp có chữ ký và đọc nhầm khung nhún khi đổi theme. Đã sửa trình kiểm thử, giữ kiểm tra chữ ký, theo dõi riêng khung nhấn và khung nghỉ. Lần đầu chụp ảnh bị timeout, lần cuối chạy với GPU tắt. Các số đo CSS, bộ đếm POST và độ tràn được đọc từ log trình duyệt, không tính thêm vào 85 bài test Node.

# V16 RC · Hiệu năng cục bộ
Chromium 158.0.8127.0 headless, tắt GPU và bộ raster phần mềm qua cờ khởi chạy, Next production trên loopback. Dùng tests/browser.mjs với tài khoản QA và không ép tốc độ CPU. Mỗi ô thu khoảng 1,8 giây callback requestAnimationFrame ở 1366 × 768. Đơn vị FPS là nhịp callback trung bình, không đo trực tiếp số khung ra màn hình. Cột thời gian là ms/khung. Mẫu đơn và ngắn nên không coi chênh lệch nhỏ giữa High và Ultra là ổn định.

| Mức | Trang chính FPS | ms | Xem thử vùng 8 FPS | ms | Tăng thời gian mỗi khung |
|---|---:|---:|---:|---:|---:|
| Low | 60,2 | 16,6 | 52,8 | 19,0 | 2,4 ms |
| Medium | 19,1 | 52,4 | 11,4 | 87,8 | 35,4 ms |
| High | 16,5 | 60,7 | 9,3 | 107,5 | 46,8 ms |
| Ultra | 17,5 | 57,1 | 8,3 | 120,9 | 63,8 ms |

**Khuyến nghị** dùng Low trên máy tương tự. Auto có thể giảm dần, có ngưỡng riêng để tăng trở lại. Chưa đạt 60 FPS khi chạy hoạt cảnh trong điều kiện này. Ở bản V16 trung gian trước tối ưu, Low đo được 35,1 FPS trang chính và 25,5 FPS khi xem thử. Không có FPS nền của V15 trong cùng điều kiện.

- **Phản hồi** trên 81 lần phát sự kiện nhấn bằng mã, từ trước dispatch đến sau khi đọc lại CSS cưỡng bức, trung vị 20,1 ms và p95 26,8 ms. Đo cả tính lại style, không bao gồm hệ điều hành hay lúc điểm ảnh hiện lên. Không có khoảng chờ chủ động trước khi đổi khung nhấn. Bỏ cổng chờ 4,35 giây và mức chờ tối thiểu 5,6 giây sau yêu cầu đột phá. Đây là các mốc cũ trong mã, không phải phép đo phần trăm tăng tốc.
- **Tải trang** một mẫu reload đã có cache ở 1440 × 960 cho navigation duration 62,3 ms. Chưa đo cold load, LCP hay thời điểm đăng nhập hoàn toàn sẵn sàng trên Vercel.
- **Bộ nhớ** API performance.memory báo xấp xỉ 15 MiB JS heap trong các mẫu. Số làm tròn, không bao gồm bộ nhớ ảnh, âm thanh, GPU hoặc process khác và không chứng minh không rò rỉ.
- **Kích thước** du -sb .next/static giảm từ 5.097.661 byte V15 xuống 2.553.243 byte V16, khoảng 49,9%. Đây là toàn thư mục tĩnh của bản build tại máy thử, không phản ánh toàn bộ byte tải về. PNG đã chuyển sang public/cursors và còn thêm tài nguyên phong cảnh trong public. Bảng ảnh cũ giữ trong nguồn cho kiểm tra và tái tạo.
- **Build** webpack biên dịch 3,5 giây, bước TypeScript 3,8 giây trong lần chạy cuối. Không dùng số này làm dự báo cho máy sạch.

Ưu tiên tiếp theo là đo lại trên máy Lewis có GPU bằng Performance và Memory, theo dõi nhiều chu kỳ mở đóng, chuyển tab, tải lạnh, độ trễ chuột vật lý và màn hình DPI cao. Giữ Low nếu máy có hiện tượng giật.

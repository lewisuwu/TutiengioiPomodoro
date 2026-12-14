# Kiểm chứng toán học và QA · V3.0

**Chưa phê duyệt triển khai production.** Thử cục bộ ngày 15/12/2026. Hồ sơ, mã lớp và điểm dùng trong QA là dữ liệu tổng hợp.

## Toán học

Nếu g là điểm và w là tỷ trọng phần trăm, đóng góp đã biết K = Σ(g × w / 100), W là tổng tỷ trọng còn thiếu chia 100. Khi trọng số đầy đủ, biên lý thuyết là K tới K + 10W. Không chia K cho phần đã có để làm điểm chính thức. Mô phỏng theo QĐ 790 dùng bước thành phần 0,5 và tổng 0,1, trung bình hiển thị 0,01. Làm tròn nửa lên là giả định mô phỏng. Tổng công bố nhập trực tiếp không bị làm tròn lại. Đối chiếu phạm vi áp dụng trong ma trận.

GPA thô = Σ(điểm quy đổi × TC đủ điều kiện) / Σ(TC đủ điều kiện). Mẫu số 0 cho null. ĐTBHK xét kỳ và kỳ hè gộp. ĐTBC lấy lần cao nhất kể cả không đạt. ĐTBCTL chỉ xét đạt. Đánh dấu tương đương đã xác nhận trước khi gộp. Tín chỉ liệt kê gồm mọi dòng, tín chỉ tích lũy không cộng hai lần phần đã đạt và đã được công nhận cho cùng yêu cầu. Các lớp song song được giữ riêng khi chưa có hồ sơ xác nhận. Kết quả là mô phỏng theo giả định đó.

| Kiểm thử | Kỳ vọng độc lập | Kết quả quan sát | Trạng thái |
|---|---|---|---|
| V3-M1, §14,25 | 1+1+3+2+2+3+4+6+6 = 28, trừ 12 còn 16 | 9 dòng, 28 TC, 16 tính GPA, 12 tích lũy có xác nhận, 0 nếu chỉ miễn | PASS |
| V3-M2, §25.2 | 58,5/16 = 3,65625 | 3,65625. Không đạt mục tiêu thô 3,66 | PASS |
| V3-M2, kịch bản 1 | 61/16 = 3,8125 | 3,8125 | PASS |
| V3-M2, kịch bản 2 | 62/16 = 3,875 | 3,875 | PASS |
| V3-M2, kịch bản 3 | 61,5/16 = 3,84375 | 3,84375 | PASS |
| V3-M3, §25.3 | K=4, W=0,6. Cần 5/0,6. Nếu bước 0,01 thì 8,34 đủ, 8,33 chỉ cho 8,998 | Kiểm tra số nguyên 89980 < 90000, TH 9 và CK 8 cho 9. Bộ giải trả tổ hợp đủ ngưỡng | PASS |
| V3-M4–5, §12–14 | Thiếu điểm khác 0, khóa chưa điểm không suy trần, miễn thi khác miễn học | Khớp kiểm tra biên, học lại, thay thế và công nhận một phần | PASS |
| V3-M6, §17,25 | Vét cạn hai môn thay đổi, một môn cố định, 3 trần và 7 mục tiêu | 21 trường hợp khớp trần, tính khả thi, tổ hợp tính lại và không sửa đầu vào | PASS |

Bằng chứng trong tests/academic-math-v3.test.ts. DP lưu chi phí thấp nhất theo tổng điểm quy đổi nhân đôi và tín chỉ nguyên trên các bậc qua môn. An toàn phạt mức tăng cao và thiếu tự tin. Cân bằng phạt chênh lệch với bậc đích. Bứt phá ưu tiên bậc cao ở học phần nhiều tín chỉ. Chi phí phụ thuộc thời gian tới thi, mức tự tin và điểm nền. Đây là mô hình chi phí giả định. Kiểm thử vét cạn xác minh tính khả thi và số học, không chứng minh tối ưu toàn cục cho mọi cấu trúc học lại, điều kiện riêng hay thời gian ôn thực tế. Khi thiếu tỷ trọng, trần chỉ mang tính lý thuyết. Dự kiến trên bảng chính theo điểm đã nhập, dự kiến chiến lược theo tổ hợp đề xuất.

## Kiểm thử và các cổng phát hành

Môi trường Linux, Node 24.24.0, Prisma 6.19.3, Next 16.5.0, webpack. Xem docs/qa/TEST_RESULTS.txt cho từng phép thử và docs/qa/BROWSER_QA.md cho đợt thử trình duyệt ban đầu. Tên test chỉ rõ dữ liệu hoặc điều kiện. Các assert trong mỗi tệp là kỳ vọng chi tiết.

| ID / yêu cầu | Kịch bản và kết quả mong đợi | Quan sát và bằng chứng | Trạng thái |
|---|---|---|---|
| G1 / §3 | HEAD và main khớp khi clone | Cùng 676fd28, cây sạch. Đã đối chiếu ZIP với mốc này | PASS |
| G2 / §5–10 | Xác nhận đầy đủ quy chế, lớp, chương trình, đề cương K2026 | Có ma trận, chưa xác nhận đủ phạm vi chuyển tiếp và tỷ trọng từng lớp | BLOCKED |
| SYNC-1 / §10 | Nguồn thay đổi đi vào chờ duyệt | HTTP giả lập, thay byte không đổi độ dài vẫn phát hiện. Lỗi mạng giữ bản cũ, cache còn hạn bỏ qua | PASS |
| SYNC-2 / §10 | Đồng bộ ngoài hệ thống | Chưa xác nhận đầy đủ lượt lấy nguồn UIT trên Vercel | NOT RUN |
| G3 / §25 | Đối chiếu fixture và phép vét cạn | V3-M1–M6 ở trên | PASS |
| G4 / §15,26 | XLS, XLSX, CSV, TSV nhập hai lượt, điểm 0 được giữ, tệp hỏng bị từ chối | MERGE-1–2, tests/safe-merge-import.test.ts, UI2–4 đạt | PASS |
| G4-IMG / §15 | Từ ảnh/PDF tới DB với model thật | Thiếu quyền API được cấu hình trong môi trường thử | BLOCKED |
| G5 / §21,26 | API thật, hai tài khoản và hai yêu cầu cạnh tranh | GPA-DB-1, GPA-DB-2 đọc Prisma trực tiếp, đăng nhập lại, từ chối ghi sai và bản cũ | PASS |
| G5-N / §21 | Đọc lại trên Neon thử được ủy quyền | Không có kết nối Neon thử trong phiên | BLOCKED |
| G6 / §18–19,27 | Mô phỏng lỗi, dữ liệu JSON cụt, 429, 404, 503, 400, 401, 403, hết model | AI-01–05, gemini-router và academy. Giới hạn ba lần sinh, tách ListModels. Context và khóa được kiểm tra trong yêu cầu giả lập | PASS |
| G6-L / §27 | Đổi model và resume với khóa thực | Chưa gọi tài khoản Gemini thật. Chưa kiểm tra hết tác vụ ảnh xuyên phiên | BLOCKED |
| G7 / §28 | Playwright trên next start + PostgreSQL 19 beta. Nhập, Enter, khôi phục, mục tiêu, hoàn tác, lịch và Quân Sư nội bộ | tests/academy-browser.py qua cả 5 nhóm. AI trả usedAi=false và mục tiêu 3.80 khi thiếu khóa | PASS |
| G7-T / §22 | 8 theme, Tab và thiết bị hẹp | Đã thử chuyển data-theme và Tab trên 8 theme lúc phát triển. Ảnh mobile.jpg. Chưa kiểm định tương phản từng modal, kích thước và mọi thao tác bàn phím | NOT RUN |
| G8 / §23 | Cách ly tài khoản, dữ liệu hỏng, URL ngoài danh sách, bí mật | DB1, SAVE-02, MERGE-2, SYNC-1, AI-01. Không thấy bí mật thật qua kiểm tra mẫu thông dụng. Không phải kiểm toán bảo mật độc lập toàn diện | PASS |
| G9 / §29 | Điểm danh quyền, Pomodoro, hoàn thành đồng thời, hủy, sao lưu, đột phá và lịch thi | tests/local-integration.mjs qua 4 nhóm. CAL-1 giữ sự kiện thủ công, lớp chính xác và chặn nhập tràn. 324 ảnh con trỏ được xác thực | PASS |
| G9-UI / §29 | Toàn bộ cinematic, âm thanh, mọi thiết bị và thao tác điều hướng khi đang bấm giờ | Không chạy đủ từng luồng | NOT RUN |
| G10 / §31 | TypeScript, unit và build sạch | npx tsc --noEmit, npm test 138/138, npm run build thành công | PASS |
| G10-L / §31 | Lint toàn repo không lỗi | npm run lint trả mã 1, 3 lỗi và 5 cảnh báo. Ảnh gốc git archive HEAD có 3 lỗi và 9 cảnh báo. Lỗi ở ExpandedVisuals.tsx dòng 72,493 và Guardian.tsx dòng 146. Giữ nguyên do ngoài phạm vi | FAIL |

## Tái lập và bằng chứng

Chỉ chạy integration trên PostgreSQL mới, rỗng, dùng một lần tại host 127.0.0.1, cổng 55432, người dùng tester, database postgres, LOCAL_DISPOSABLE=yes. Hai script Node kiểm tra địa chỉ trước khi ghi. Dùng schema hiện hành cho DB thử và JWT_SECRET thử ngẫu nhiên. Chạy máy chủ tại http://127.0.0.1:3216. Chạy node tests/gpa-api.mjs, node tests/local-integration.mjs và python tests/academy-browser.py với Playwright và CHROMIUM trỏ tới tệp thực thi. Không đặt GEMINI_API_KEY trong kịch bản fallback. Trong đợt chạy lại dùng Chromium từ @sparticuz/chromium. Không chạy các script này trên DB thật.

Danh sách đối chiếu với [Google Models](https://ai.google.dev/gemini-api/docs/models), [chi phí](https://ai.google.dev/gemini-api/docs/pricing) và [giới hạn](https://ai.google.dev/gemini-api/docs/rate-limits) gồm gemini-3.5-flash-lite, gemini-3.1-flash-lite, gemini-4-hydrogen. ListModels lọc generateContent theo khóa khi chạy. Không xác nhận quyền truy cập từng ID hay quota. Không bật thanh toán. Đặt GEMINI_FREE_ONLY=true và GEMINI_AUTO_ROUTING=true, có thể đặt GEMINI_MODEL và GEMINI_FALLBACK_MODELS như .env.example. Không yêu cầu GEMINI_ADVANCED_MODEL. Cờ miễn phí giới hạn danh sách và công cụ, không kiểm soát trạng thái thanh toán phía tài khoản Google.

Các lượt rà soát độc lập gồm đối chiếu công thức với vét cạn, thử HTTP/PostgreSQL, kiểm thử trình duyệt và so sánh trên source gốc. Không có chứng nhận độc lập từ UIT, Google hoặc đơn vị kiểm toán. Các lỗi còn mở và tình huống chưa chạy được ghi riêng trong BUG_REGISTER.md.

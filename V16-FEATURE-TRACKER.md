# Vạn Giới Tiên Đồ · 100 hạng mục V16
Phạm vi đánh giá là bản Release Candidate trên PostgreSQL riêng và Chromium cục bộ. DONE áp dụng cho tiêu chí được kiểm tra trong phạm vi này. IMPLEMENTED — NOT VERIFIED có mã nhưng còn thiếu phép thử kết luận. PARTIAL còn thiếu một phần yêu cầu hoặc độ bao phủ cần thiết. Xem V16-QA-REPORT.md để phân biệt bằng chứng từ API, ảnh chụp, kiểm tra mã và phép đo. Số ảnh trỏ tới V16-PREVIEW.zip.

**DONE** 39 · **IMPLEMENTED — NOT VERIFIED** 26 · **PARTIAL** 35 · **BLOCKED** 0 · **NOT IMPLEMENTED** 0 · **Tổng 100**

## Ký hiệu cột tệp
Tên tệp không có tiền tố nằm cùng thư mục với đường dẫn trước đó.

- C · src/components/Cinema16.tsx
- R · src/components/realmSuccessRenderers.ts, mythicCreaturesRenderer.ts
- B · src/components/BreakthroughModal.tsx, BreakthroughVfxCanvas.tsx
- A · public/images/realms/
- S · src/lib/sound16.ts, audio.ts
- E · src/components/ExpandedVisuals.tsx
- L · src/lib/realms.ts, realmBreakthroughThemes.ts
- G · src/components/Guardian.tsx, DaoGarden.tsx, gallery.ts
- T · src/components/TuTienApp.tsx, ThienDaoPanel.tsx, AuthGate.tsx, PasswordFields.tsx
- P · src/components/PomodoroAltar.tsx
- F · src/components/Figures.tsx, cursor16.ts, gallery.ts, public/cursors/
- H · src/app/api/sessions/, src/app/api/study/route.ts, prisma/v16.sql, prisma/schema.prisma
- K · src/app/api/cultivation/breakthrough/route.ts
- Q · src/app/api/auth/, src/app/api/admin/, src/app/api/backup/, src/lib/auth.ts, seal16.ts, seedData.ts
- U · src/lib/study16.ts
- V · src/app/v16.css, globals.css
- Z · tests/browser.mjs, tests/local-integration.mjs, tests/regression.test.ts, scripts/, package.json, PATCH-MANIFEST.md và các tài liệu V16

## Đối chiếu theo yêu cầu

| ID | Hạng mục | Thay đổi thực tế | Tệp | Trạng thái | Tiêu chí nghiệm thu | Kết quả kiểm tra | Giới hạn |
|---|---|---|---|---|---|---|---|
| V16-01 | Thần Long Giáng Thế 3.0 | Rig rồng V15 trên quỹ đạo uốn mới | C R | PARTIAL | Thân, đầu và đuôi cùng bay quanh ấn | Ảnh 12 và 13 | Chưa thay khớp móng hoặc dựng riêng cảnh chui qua mây |
| V16-02 | Thượng Cổ Đại Trận | Vòng ấn xoay ngược, bát quái và tia | C R | DONE | Nhiều lớp ở High và Ultra, tốc độ tăng | Chạy 4 mức và ảnh 12–15 | Low chỉ 1 lớp bổ sung |
| V16-03 | Vạn Kiếm Quy Tông | Kiếm có chuôi, lưỡi và vệt hội tụ rồi tỏa | C R | DONE | Kiếm chuyển quỹ đạo theo pha | Xem vùng 7, ảnh 14 | 2D |
| V16-04 | Thiên Môn Khai Mở 3.0 | Cổng chạm rồng, hai cánh thu vào, ánh mây | C A | DONE | Mở dần trước khi hiện kết quả | Ảnh 13 trên Chromium | Mô phỏng chiều sâu |
| V16-05 | Hư Không Phá Toái | Khe nứt và mảnh vỡ theo kết quả | C B | PARTIAL | Lan rộng khi thất bại, co lại khi thắng | Vùng 6 và ảnh 16 | Chưa khúc xạ nền |
| V16-06 | Tứ Tượng Thần Thú | Rồng, chim, hổ, rùa phối hợp | C R A | PARTIAL | Bốn hình và đường chuyển động riêng | Ảnh 12 | Hổ và rùa dùng sprite, chưa có khớp chân |
| V16-07 | Tâm Ma Huyễn Cảnh | Nguyệt đỏ, bóng tu sĩ, lớp ấn tan | C | DONE | Tách được cảnh bóng tối khỏi sét | Ảnh 15–16 | Bóng vector |
| V16-08 | Vạn Đạo Phi Thăng | Liên hoa, cổng, kim quang, rồng | C R | PARTIAL | Cảnh trên cùng và công bố danh hiệu | Ảnh 13 | Chưa có danh hiệu riêng cho từng lần phi thăng |
| V16-09 | Ngự Kiếm Phi Hành | Phi kiếm đi trên đường sin khi đổi vùng | C E | PARTIAL | Bay khi chọn cảnh | Đổi Trúc Lâm, ảnh 17 | Thiếu cảnh mây và người cưỡi |
| V16-10 | Thiên Đạo Kim Quang | Tia sáng và sóng ấn, Kim Long quản trị | C E | PARTIAL | Đạt thành tựu lớn phát sáng | Đã thấy lớp tia trong gallery | Lễ danh hiệu dùng cuộn giấy riêng |
| V16-11 | Cinematic Camera | Zoom, dịch ngang, rung nhẹ, nút tắt | C E | PARTIAL | Tùy chỉnh riêng máy quay | Đã mở cấu hình | Không có lấy nét quang học |
| V16-12 | Đồng bộ âm thanh | Mỗi pha có nốt, ngắt khi tháo lớp | C S | PARTIAL | Bỏ qua ngắt âm cùng cảnh | Đã thử skip giao diện | Chưa đo độ lệch âm và hình |
| V16-13 | Mười đại thiên kiếp | Kế thừa 10 nền và renderer, thêm lớp chủ đề | C R B | DONE | Chạy cả 10 cảnh theo cấu hình thật | Browser mở 10, 0 POST | Chi tiết phụ thuộc preset |
| V16-14 | Tiểu và đại cảnh giới | Tiểu cảnh 1,1 giây, đại cảnh dùng timeline dài | B C | IMPLEMENTED — NOT VERIFIED | API trả đúng loại, tách độ dài | API thành công hai loại và UI đại cảnh | Chưa đo chính xác thời gian chuyển ảnh |
| V16-15 | Độ kiếp thành công | Hiển thị kết quả và thưởng server | B K | DONE | Đạt cấp mới đã xác nhận | API kiểm tra cấp 14 và bậc nhỏ, ảnh 18 | Ảnh 18 phụ thuộc kết quả ngẫu nhiên |
| V16-16 | Độ kiếp thất bại | Vỡ ấn, EXP và bậc sau phạt | B K C | DONE | Giữ công thức cũ | DB kiểm bậc 45 xuống 44, ảnh 16 xem thử | Chưa thử mọi tổ hợp boost |
| V16-17 | Năm giai đoạn | Chia thời gian thành 5 pha và ghi nhãn | C | IMPLEMENTED — NOT VERIFIED | Tiến tới Phá Cảnh hoặc Kiếp Bại | Nhiều cảnh chạy qua Giáng Lâm và skip | Máy chậm có thể bỏ frame |
| V16-18 | VFX Gallery 2.0 | Chọn cảnh, kết quả, chất lượng | B E | DONE | Không gửi yêu cầu thật | 10 vùng và một thất bại, đếm POST 0 | Cảnh phụ nằm trong các vùng |
| V16-19 | Bỏ qua cinematic | Tháo lớp canvas, dọn timer và ngắt nốt | B C | DONE | Skip không gửi lại POST | 1 POST sau thao tác thật, 0 ở gallery | Chưa đo rò rỉ dài hạn |
| V16-20 | Màn hình kết quả | Cấp cũ, mới, EXP, đá chi, thưởng | B K | DONE | Dữ liệu từ response | Ảnh 18 và API hai nhánh | Không có lịch sử từng khoản giao dịch |
| V16-21 | Tiên đồ | Lưới phong cảnh có đường nối | E L | DONE | Đủ 10 vùng chọn được | Ảnh 03 và kiểm kê 10 tệp | Đường nối tối giản trên điện thoại |
| V16-22 | Tiểu cảnh giới | Bảng tiến trình theo REALMS | E L | DONE | 46 bậc và EXP | Unit 46 và ảnh 03 | Không đổi dữ liệu gốc |
| V16-23 | Khai mở khu vực | Khóa nút đến theo majorIndex | E | IMPLEMENTED — NOT VERIFIED | Chỉ vùng hiện tại hoặc thấp hơn | Ảnh vùng hiện tại và vùng xem trước | Đây là khóa hình ảnh ở client |
| V16-24 | Phong cảnh riêng | Ánh xạ 10 tranh gốc vào vùng | A E | DONE | Đủ 10 ảnh đúng tệp | Giải mã ảnh và bản đồ | Dùng lại phong cảnh V15 |
| V16-25 | Bí cảnh tu luyện | Linh Sơn và bốn tranh mới | E A | DONE | Chọn cảnh tách biệt | Unit kiểm tài nguyên và ảnh Trúc Lâm | Không có lợi ích EXP |
| V16-26 | Khai mở lần đầu | Ghi vùng cao nhất đã xem theo id | E C | IMPLEMENTED — NOT VERIFIED | Không lặp khi tải lại | Chưa test hai lần mở liên tục | Chỉ trên trình duyệt này |
| V16-27 | Nhật ký tiên lộ | Tra WorldLog của người đăng nhập | E H | PARTIAL | Đúng lịch sử và thành tựu | API study và ảnh 03 | Chưa lưu mốc thời gian riêng cho huy hiệu |
| V16-28 | Xem trước vùng khóa | Cho xem cảnh và điều kiện, chặn đến | E B | IMPLEMENTED — NOT VERIFIED | Xem không tăng cấp | Kiểm 0 POST khi xem thử, chưa thử tài khoản thấp tại mọi vùng | Cảnh trang trí độc lập |
| V16-29 | Động phủ tiến hóa | Theo cấp hoặc chọn bí cảnh | E G | IMPLEMENTED — NOT VERIFIED | Tự theo cảnh giới, có chuyển thủ công | Đổi cảnh và ảnh 04, 17 | Tiến hóa qua cảnh có sẵn |
| V16-30 | Môi trường nhiều lớp | Lớp nền, mây và sương có chuyển động | E V | PARTIAL | Chiều sâu nhiều lớp | Ảnh 17 | Chưa parallax theo điểm nhìn |
| V16-31 | Thiên tượng | Tự chọn sao hoặc sương theo giờ, thêm đom đóm | E V | PARTIAL | Đủ hiệu ứng theo khí hậu | Kiểm menu cấu hình | Chưa có chu kỳ ánh sáng liên tục |
| V16-32 | Linh vật môi trường | Đom đóm, ánh sáng, pháp bảo và cảnh cây suối | E V | PARTIAL | Vật cảnh động hợp vùng | Ảnh Trúc Lâm | Cây và suối trong tranh tĩnh |
| V16-33 | Trang trí pháp bảo | Chọn 3 vị trí và tháo trang bị | E V | IMPLEMENTED — NOT VERIFIED | Nhớ vị trí sau reload | Chưa xác minh đủ vị trí | Một vật mỗi lần |
| V16-34 | Đổi không gian | Thay nền không gọi API phiên | E G | IMPLEMENTED — NOT VERIFIED | Phiên giữ nguyên khi đổi | Đã chọn cảnh lúc nghỉ | Chưa thử khi đang đếm |
| V16-35 | Bế Quan Tu Luyện 3.0 | Chế độ tối giản ẩn thanh mở rộng | T P V | DONE | Vào bằng nút, ra bằng Esc | PASS khi phiên đang chạy | Dựa trên Zen V15 |
| V16-36 | Ngắm cảnh | Ẩn bố cục và dùng Esc trở về | E V | DONE | Xem nền trọn màn hình | Ảnh 17 và Esc | Còn lối thoát |
| V16-37 | Ngũ hành linh căn | Năm ấn và mô tả từ cấu hình V15 | E L | IMPLEMENTED — NOT VERIFIED | Đủ năm lựa chọn mỹ thuật | Ảnh 04, đọc SPIRIT_ELEMENTS | Linh căn hồ sơ vẫn chỉnh trong cài đặt cũ |
| V16-38 | Aura ngũ hành | Lá, kiếm, lửa, sóng, thạch ấn CSS | E V | PARTIAL | Khác cả hình và màu | Đã dựng lớp nền | Chưa có năm hệ hạt độc lập |
| V16-39 | Aura cảnh giới | Tăng số họa tiết quanh tâm theo cấp | E V | PARTIAL | Độ phức tạp tăng | Kiểm mã và ảnh nền | Giới hạn 8 nét |
| V16-40 | Kho pháp bảo | Ba hình SVG kèm tên và mốc 1,5,10 giờ | E V | DONE | Đủ ảnh và điều kiện | Ảnh 05 | Giữ số lượng V15 |
| V16-41 | Bản mệnh pháp bảo | Trang bị và tháo, kiểm lại số phút | E | IMPLEMENTED — NOT VERIFIED | Hiện trong động phủ | Chưa thử nhập lại tài khoản | Lưu ở máy |
| V16-42 | Tiến hóa pháp bảo | Thêm vòng ấn ở 2× và 5× mốc | E | IMPLEMENTED — NOT VERIFIED | Tăng hình thái theo phút | Chưa thử sát từng ngưỡng | Chưa đổi hẳn kiểu thân vật |
| V16-43 | Công pháp môn học | Thêm, đổi tên khi rời ô, lưu trữ, phục hồi | E U | IMPLEMENTED — NOT VERIFIED | Vòng đời đủ thao tác | Thêm mới và phục hồi qua reload đã qua | Chưa chạy đổi tên, lưu trữ trên UI |
| V16-44 | Độ thuần thục | Cộng phút theo mã môn của phiên FOCUS hoàn thành | U E H | DONE | Không tính nghỉ hoặc hủy | Unit và API start, complete, cancel, rest | Phiên cũ chưa phân môn |
| V16-45 | Danh hiệu và huy hiệu | 7 cấp danh hiệu từ phiên thật, giờ, chuỗi, cấp | E | IMPLEMENTED — NOT VERIFIED | Trang bị đúng điều kiện | Chưa thử mọi mốc | Một số danh hiệu phụ thuộc chuỗi đang có |
| V16-46 | Sắc phong | Cuộn lệnh có dấu và âm, lưu mốc đã xem | E V S | PARTIAL | Mỗi mốc chỉ bật một lần | Chưa thử đạt liên tiếp | Dùng chung thông báo với kết phiên |
| V16-47 | Bảo toàn 27 companion | Giữ ảnh, id và giờ | F G | DONE | Không đổi bản gốc | 27 ngưỡng và đối chiếu file | Quyền công bố ảnh cần xác minh |
| V16-48 | Trạng thái đồng hành | Idle, focus, nghỉ, ngủ theo giờ và cheer | G V | PARTIAL | Đổi theo phiên và sự kiện | Ảnh 02, luồng phiên | Một số trạng thái chỉ đổi nhịp hoặc góc |
| V16-49 | Mừng kết phiên | Nhận session16, nhảy nhẹ và lời động viên | G T | IMPLEMENTED — NOT VERIFIED | Chỉ sau phản hồi phiên | Chưa quay được lúc hết giờ tự nhiên | Hiện khi Guardian đang gắn |
| V16-50 | Phản ứng độ kiếp | Hiệu ứng chuẩn bị, vui và buồn trên chibi | G B V | IMPLEMENTED — NOT VERIFIED | Khác nhau theo kết quả | Chưa thử đủ với chibi đã trang bị | Không đổi sprite gốc |
| V16-51 | Thân mật | Phút hoàn thành theo bạn lúc bắt đầu | H U E | DONE | Không giảm do nghỉ hoặc đổi bạn | Kiểm tổng phút, API loại bạn chưa mở | Không hồi tố phiên V15 |
| V16-52 | Tương tác companion | Nhấn nhún ngay và mở hộp thoại | G V | IMPLEMENTED — NOT VERIFIED | Phản hồi ở pointerdown | Đọc xử lý pointerdown, chưa kiểm riêng nhấn nhân vật ở mọi trạng thái | Không đổi nét mặt |
| V16-53 | Bộ sưu tập đồng hành | Xem trước, giờ, tiến trình, cỡ chuột | E F G | DONE | Đủ danh sách và lựa chọn | Ảnh 06, 19 và 81 lựa chọn | Giữ thêm hộp thoại gốc |
| V16-54 | Phụ kiện | Vầng kim quang sau 60 phút | E V | IMPLEMENTED — NOT VERIFIED | Không trang bị khi chưa đủ giờ | Chưa thử ngưỡng 59/60 | Một hiệu ứng |
| V16-55 | Cursor Engine 3.0 | 324 ảnh nguyên gốc, fallback CSS một lần, cache và nhún | F | PARTIAL | Đủ 81 tổ hợp và điểm bấm | 81/81 CSS Chromium, 324 PNG, ảnh 19 | Không phát hiện OS âm thầm bỏ qua CSS hợp lệ |
| V16-56 | Điều kiện mở khóa | Đọc lại giới hạn từ profile và tổng phút server | F G H | DONE | Bỏ qua mã chưa mở | 27 mốc và API thử gửi mã khóa | Trang trí client không là biên bảo mật |
| V16-57 | Pomodoro và tập trung dài | Đếm theo hạn, tạm dừng trên máy chủ, giữ mode | P T H | DONE | Bắt đầu, ngừng, tiếp tục đúng phiên | API và UI reload khi pause | Giữ giới hạn 180 phút |
| V16-58 | Nhật khóa | Dùng chung khóa 1–720 phút với mục tiêu gốc | E G | IMPLEMENTED — NOT VERIFIED | Hai nơi đồng bộ | Trang đã dựng, chưa thử sửa cả hai | Lưu theo trình duyệt |
| V16-59 | Phân môn | Ghi mã công pháp khi bắt đầu | E H P T | DONE | Đọc lại trên phiên hoàn thành | API và thay đổi môn qua reload | Thiết bị mới chỉ biết mã |
| V16-60 | Lịch thi và deadline | Đếm ngày theo Việt Nam, đánh dấu xong, xóa | E | IMPLEMENTED — NOT VERIFIED | Lưu được lịch và đếm đúng | Thêm và reload qua | Chưa kiểm qua nửa đêm |
| V16-61 | Thống kê | Ngày, tuần từ thứ hai, tháng, năm, môn | E U H | DONE | Cộng đúng khi giao kỳ | Unit bốn kỳ và API | Tải toàn lịch sử cá nhân |
| V16-62 | Heatmap | Chọn tháng, ngày và chi tiết từng phiên | E U | DONE | Hiện đúng tổng khi bấm | Click ngày và unit nhóm ngày | Hiển thị 1 tháng |
| V16-63 | Nhật ký kiến thức | Ba trường tùy chọn gắn id phiên | E | IMPLEMENTED — NOT VERIFIED | Ghi sau phiên và mở lại | Chưa kiểm lưu nội dung thực | Mất liên kết khi import tạo lại id |
| V16-64 | Thành tựu học tập | Danh hiệu theo thống kê, không phát thưởng EXP | E | IMPLEMENTED — NOT VERIFIED | Mỗi mốc một thông báo | Chưa kiểm cấp trùng khi nhiều tab | Local |
| V16-65 | Phục hồi phiên | Đọc lại phiên từ DB, khóa cập nhật, thử lại | T P H | PARTIAL | Một kết quả sau gián đoạn | Reload, mạng ngắn, hai request hoàn thành đã qua | Chưa mất mạng dài đúng lúc nhận thưởng |
| V16-66 | Tổng kết phiên | Cuộn lệnh thật, nút đóng hoặc ghi nhật ký | T E | IMPLEMENTED — NOT VERIFIED | Dữ liệu theo phản hồi server | Đã kiểm trả thưởng API | Chưa kiểm animation từ phiên thật đủ dài |
| V16-67 | Hero Dashboard | Nền phân lớp, tên, chỉ số, thanh menu cùng lề | T V | DONE | Đọc được thông tin chính | Ảnh 01 và 11 | Chưa rà mọi chủ đề |
| V16-68 | Thẻ tiến trình bên phải | Lưới desktop, xếp dọc dưới 850 px | T V | DONE | Cùng lề Hero, không tràn | Ảnh 01 và 11, năm độ rộng | Chưa thử tên dài nhất |
| V16-69 | Hệ thống thiết kế | Biến màu, cỡ chữ, khung, nút và modal | V | PARTIAL | Đồng nhất các bảng mới | Ảnh 01–11 | V15 còn inline styles |
| V16-70 | Thanh linh khí | Giữ công thức, dòng sáng, viền khi sẵn sàng | T V | DONE | Giá trị sát EXP thật | Ảnh 01, 11 và thao tác đột phá | Kế thừa làm tròn V15 |
| V16-71 | Điều hướng | 7 nút biểu tượng và chế độ xem ảnh | T E | DONE | Mở đúng các khu vực | Browser mở tất cả | Có cả đường vào V15 |
| V16-72 | Modal và popup | Native dialog, focus, Esc, skip | B E V | PARTIAL | Đóng, thoát, không chắn thao tác | Mở đóng nhiều lần, 5 độ rộng | Chưa thử trình đọc màn hình |
| V16-73 | Chuyển trang | Giữ chuyển động ngắn và hỗ trợ giảm chuyển động | T V | DONE | Tương tác ngay khi đổi tab | Chuyển Thiên Đạo, altar, settings | Không thay hoạt cảnh mọi tab |
| V16-74 | Màn hình tải | Bỏ chờ 4,35 giây, chỉ hiện khi đang tải | T | DONE | Không giữ cổng sau phản hồi | Login và reload Chromium | Phát lại cổng vẫn là lựa chọn riêng |
| V16-75 | Đăng nhập, đăng ký, đổi mật khẩu | Nền thiên môn, giữ nút hiện và ẩn, đổi mật khẩu kiểm hash | T V Q | PARTIAL | Đúng tài khoản, không reset admin | API hai người, UI hiện ẩn login | Chưa xem đủ luồng khôi phục UI |
| V16-76 | Responsive | Chung lề, lưới mobile, modal giới hạn cao | V | PARTIAL | Không tràn ngang | 7 bảng × 5 kích thước, tràn 0 px | Chưa có cảm ứng thật |
| V16-77 | Nhạc nền | Mô-típ ngũ cung tổng hợp theo nhịp | S E | IMPLEMENTED — NOT VERIFIED | Bật nhạc sau tương tác | Chưa đánh giá bằng tai | Tổng hợp, không thu đàn thật |
| V16-78 | Âm môi trường | Bộ lọc noise, tiếng gõ và giọt nước | S E | PARTIAL | Chọn bốn môi trường | Ảnh 08 | Chưa kiểm độ liền mạch và cảm nhận |
| V16-79 | Âm thanh phiên | Chuông bắt đầu, tạm ngừng, tiếp tục và kết thúc | S P T | IMPLEMENTED — NOT VERIFIED | Tuân âm lượng | Đã thao tác pause/resume | Chưa nghe kiểm âm |
| V16-80 | Âm thanh thiên kiếp | Cao độ theo pha, rung âm và kiếm | S C | PARTIAL | Năm mốc được phát và ngắt | Chạy timeline, chưa thu âm | Chưa tạo tiếng gầm thú riêng |
| V16-81 | Âm UI và pháp bảo | Nốt nhẹ khi chọn, sắc phong | E S | IMPLEMENTED — NOT VERIFIED | Không phát cho mọi click | Chưa xác minh âm thanh | Một số thao tác cũ dùng âm V15 |
| V16-82 | Mixer | 5 thanh, mute âm tổng hợp, lưu theo id | E S | PARTIAL | Đổi kênh và giữ tùy chọn | Ảnh 08 | Không mute toàn bộ nguồn V15 và nhạc bên ngoài |
| V16-83 | Mức đồ họa | Bốn mức thay trần hạt, DPR, blur và số lớp | C E B | DONE | Phân biệt được chi phí renderer | Đo bốn mức ở hai trạng thái | Máy yếu nên dùng Low |
| V16-84 | Đồ họa thích ứng | Mẫu 2,2 giây, hạ sau hai mẫu xấu, tăng sau năm tốt | E U | DONE | Không đổi qua lại sau một mẫu | Unit hysteresis, Auto khi đăng nhập | Tự động tối đa High |
| V16-85 | Lazy loading | Dynamic modal và tải PNG theo mẫu | T E F | DONE | Không nhúng cả bộ vào bundle đầu | Đối chiếu cây static và chạy gallery | Một số rig vẫn có trong ứng dụng chính |
| V16-86 | Preload | Tải phong cảnh kế tiếp, làm nóng ảnh khi chọn | E F B | PARTIAL | Không nạp cả thế giới lúc boot | Kiểm có cursor sau đổi cỡ | Chưa đo cold cache ở mạng chậm |
| V16-87 | Tối ưu hiển thị | Giới hạn DPR, bớt lớp Low, dừng nền sau modal | C B V | PARTIAL | Giảm chi phí thực | Benchmark Low tăng so với lượt trước | High và Ultra còn nặng |
| V16-88 | Vòng đời hạt | Hạt theo công thức, giới hạn 12/26/56/96 và tối đa 8 tim | C F | DONE | Có trần và dừng khi kết thúc | Thử 81 nhấn và nhiều lần skip | Bộ vẽ cũ có ngân sách riêng |
| V16-89 | Quản lý bộ nhớ | Thu hồi rAF, handler, timer, đóng audio context | C F S E | PARTIAL | Không tích tụ sau mở lại | Đo heap ngắn và mở nhiều lần | Chưa kiểm heap dài hạn |
| V16-90 | Tab ẩn | Ngắt scene, CSS pause và so hạn thực | C T V | PARTIAL | Không làm sai phiên khi ẩn | Đã kiểm phục hồi và đọc luồng visibility | Chưa kiểm tab treo nhiều giờ |
| V16-91 | Độ trễ tương tác | Phản hồi pointerdown, bỏ chờ sau POST và boot | F T B | PARTIAL | Không chờ chủ động trước phản hồi | Đo p50, p95 trên 81 tổ hợp | Còn chi phí style và decode |
| V16-92 | Benchmark | Thu FPS, frame, heap, tải, phản hồi và static | Z | DONE | Có số đo và điều kiện tái lập | V16-PERFORMANCE-REPORT.md | Không ngoại suy thiết bị thật |
| V16-93 | Thiên Đạo Dashboard | Banner hoàng kim và giao diện chung với công cụ cũ | T V | PARTIAL | Các chức năng quản trị còn dùng được | Ảnh 10, 8 action API | Chưa đại tu toàn bộ bố cục |
| V16-94 | Hoạt cảnh độc quyền | Kim Long chỉ bật qua isThienDao trong hồ sơ server | E C Q | IMPLEMENTED — NOT VERIFIED | Không dựa tên hiển thị | Xác thực role API đã qua | Chưa kiểm riêng chuyển động nút độc quyền |
| V16-95 | Bảo toàn quản trị | Giữ 8 action, dành riêng username, xác thực hash | Q T | DONE | Admin thử hợp lệ, thường bị từ chối | PASS 8 action, 403 người thường | Chỉ dùng fixture local |
| V16-96 | Tài khoản và DB | Thêm 3 cột nullable, bỏ db push, ký backup | H Q | PARTIAL | Không ghi lại tài khoản cũ | Áp SQL trên schema V15, roundtrip thử | Chưa kiểm trên snapshot người dùng |
| V16-97 | Hồi quy toàn bộ | Unit, API, Chromium, ảnh và đo tải | Z | PARTIAL | Kiểm đủ tính năng cũ mới | 85 test và các kịch bản báo cáo | Thiếu nhiều luồng nâng cao và thiết bị |
| V16-98 | Bảo mật và toàn vẹn | Kiểm quyền, chống claim trùng, chữ ký và khóa dòng | H K Q | PARTIAL | Không tin EXP hoặc role từ client | API từ chối quyền, file sửa, phiên khác chủ | Chưa audit bảo mật toàn bộ hệ thống |
| V16-99 | Sẵn sàng production | Cài đặt, Prisma, type-check, lint, build và smoke | Z | PARTIAL | Vượt cổng phát hành kể cả Preview | Qua cục bộ | Chưa chạy Vercel và phục hồi snapshot |
| V16-100 | Đóng gói | Hai ZIP, báo cáo, ảnh, manifest theo byte | Z | DONE | Patch ghép V15 giống Full | Kiểm tra ZIP, cây, checksum và 100 dòng | RC |

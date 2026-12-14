# Nâng V15 Expanded lên V16 RC

## 1. Chọn đúng gói
- Repo đã ở đúng V15 Expanded dùng GitHub Patch. Xác minh checksum ZIP gốc trong SOURCE-AUDIT.md, tạo nhánh riêng từ cây sạch và giải nén giữ đường dẫn. Không chép ZIP vào public.
- Repo mới dùng Vercel Full, giải nén ở thư mục riêng. Chọn thư mục chứa package.json làm gốc. Hai gói là hai cách nhận cùng một cây mã. Không ghép với V16 cũ.

```sh
git status --short
git switch -c release/van-gioi-v16-rc
unzip -o ../Tu-Tien-V16-Final-GitHub-Patch.zip
git status --short
git diff --stat
```

Xem PATCH-MANIFEST.md, đặc biệt file mới chưa theo dõi. Không đưa .env hoặc tệp sao lưu vào Git. Với Windows có thể dùng Expand-Archive -Force vào đúng thư mục nhánh. Chưa có thao tác push nào được thực hiện.

## 2. PostgreSQL và tài khoản
Chuẩn bị snapshot đầy đủ và kiểm tra khôi phục được trước khi nâng cấp. Dùng nhánh DB thử nghiệm đã ẩn danh, tắt webhook tự động ở bản thử, cách ly khỏi production. Bản xuất Ngọc Giản không thay thế snapshot DB. Ví dụ với biến của hệ điều hành đã nạp cho từng môi trường riêng.

```sh
pg_dump --format=custom --file=../pre-v16.dump "$DATABASE_URL"
pg_restore --no-owner --dbname="$EMPTY_TEST_DATABASE_URL" ../pre-v16.dump
```

Trên bản thử, đặt DATABASE_URL tới DB đã phục hồi. Dùng JWT_SECRET riêng cho preview, giữ nguyên secret hợp lệ của V15 khi nâng cấp thật. Không dùng giá trị dự phòng của mã cũ. Thiếu secret sẽ không đăng nhập được. Không thay đổi username dành riêng, mật khẩu hoặc hash hiện hữu. V16 không tự tạo tài khoản quản trị trên DB trống. Tên hiển thị không cấp quyền.

```sh
npm ci
npx prisma validate
npx prisma generate
npx prisma db execute --schema prisma/schema.prisma --file prisma/v16.sql
npx tsc --noEmit
npm run lint
npm test
npm run build
npm start
```

SQL dùng transaction, chờ khóa tối đa 5 giây, thêm ba cột nullable vào FocusSession. Không xóa, đổi tên hay ghi lại hàng cũ. pausedAt giữ thời điểm ngừng đếm. Tiếp tục dịch startedAt theo khoảng dừng để dùng lại đồng hồ V15. subjectCode và companionCode dùng cho thống kê. Nếu DB hoàn toàn trống chỉ để thử, tạo schema bằng Prisma db push trên DB trống đó trước khi khởi động. Không dùng reset, force-reset hoặc accept-data-loss. Schema hiện hữu cần đối chiếu nếu đã tùy biến.

So sánh số tài khoản, số phiên, tổng phút và số dư từng tài khoản trước và sau, bao gồm hash dưới dạng phép so sánh riêng tư. Kiểm tra phiên đang chạy và đăng nhập tài khoản cũ. Không sao chép bí mật vào log. Dùng nguyên origin để còn dữ liệu trình duyệt. Tên môn, lịch, ghi chú, chọn hình và tùy chọn âm thanh không đi theo DB. Không xóa dữ liệu trình duyệt khi thử.

## 3. Nhập bản sao
V16 ký tệp bằng HMAC gắn id người dùng. Giữ nguyên tệp và khóa. Tệp V15 cũ không có chữ ký chỉ dùng sau khi người vận hành xác minh độc lập nguồn gốc, tài khoản và nội dung. Để mở tạm cho đúng một tệp cũ đã duyệt, tính SHA-256 trên JSON chuẩn hóa bằng lệnh sau và đặt kết quả vào biến server V15_BACKUP_SHA256. Bỏ biến ngay sau phục hồi. Tránh cho phép một tệp không rõ nguồn gốc. Nhập khôi phục thay thế nhiệm vụ và lịch sử của tài khoản, cần lưu snapshot trước. Không cần nhập tệp nếu vẫn dùng DB cũ.

```sh
node -e 'const fs=require("node:fs"),c=require("node:crypto"); console.log(c.createHash("sha256").update(JSON.stringify(JSON.parse(fs.readFileSync(process.argv[1],"utf8")))).digest("hex"))' ../verified-v15.json
```

## 4. Vercel và quay lui
Dùng Node 24.x như máy thử, Next.js, lệnh npm run build và đường dẫn output mặc định. Build tải phông qua next/font. Đặt DATABASE_URL và JWT_SECRET trong môi trường Preview riêng. Kiểm tra không còn Build Command cũ tự db push trong cài đặt Vercel. Sau review mới commit các đường dẫn trong manifest, push nhánh theo quy trình cá nhân và dựng Preview. Đăng nhập cả hai vai trò, xác nhận profile, phiên, phần thưởng, quyền và UI trước khi duyệt.

Chỉ khi QA qua và có quyền triển khai thật, lưu snapshot mới, dừng ghi trong lúc nâng cấp, chạy SQL bổ sung một lần trên đúng DB và phát hành mã đã duyệt. Không dùng Promote một bản đang trỏ vào DB thử. Kiểm tra lại dữ liệu và log đã che thông tin riêng.

Nếu cần quay lui, tiếp tục hoặc kết thúc các phiên đang tạm dừng trước vì V15 không hiểu pausedAt. Chuyển về bản phát hành V15 đã kiểm tra, vẫn giữ ba cột nullable và tắt db push cũ. Không xóa cột. Việc quay lại mã V15 cũng mang lại các rủi ro xác thực cũ, nên cô lập truy cập trước. Nếu thật sự cần khôi phục dữ liệu, phục hồi snapshot vào DB riêng, đối chiếu các phiên phát sinh sau snapshot rồi mới chuyển kết nối. Không ghi đè DB đang hoạt động.

## 5. Đặt lại mật khẩu Lewis theo yêu cầu

Sau khi đã sao lưu và xác nhận `DATABASE_URL` đang trỏ tới đúng database, có
thể đặt mật khẩu mới bằng lệnh quản trị cục bộ. Lệnh chỉ tìm tài khoản người
dùng có username `Lewis`, không tạo tài khoản mới và không sửa tiến trình.

```powershell
$env:LEWIS_NEW_PASSWORD = "1234"
npm run account:reset-lewis
Remove-Item Env:LEWIS_NEW_PASSWORD
```

Khi lệnh báo thành công, đăng nhập lại bằng `Lewis` / `1234`. Đổi sang mật khẩu
mạnh hơn sau khi xác nhận truy cập. Không lưu biến này trong Git hoặc Vercel.

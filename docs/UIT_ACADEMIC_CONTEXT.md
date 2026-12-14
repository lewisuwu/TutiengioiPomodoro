# THIÊN CƠ ĐẠO TÀNG — UIT ACADEMIC CONTEXT (V2026.1)

- **Academic Rules Version**: `UIT-2026.1`
- **Last Verified Check**: `2026-12-14`
- **Primary Authority**: Trường Đại học Công nghệ Thông tin — ĐHQG-HCM (`portal.uit.edu.vn`, `daa.uit.edu.vn`, `student.uit.edu.vn`, `oep.uit.edu.vn`, `cs.uit.edu.vn`, `lib.uit.edu.vn`)
- **Runtime Modules**:
  - `src/lib/uit/source-registry.ts` — Danh bạ nguồn chính thức & metadata quy chế đã xác minh
  - `src/lib/uit/academic-rules.ts` — Hồ sơ học vụ & bộ quy tắc GPA/tín chỉ theo khóa và chương trình
  - `src/lib/uit/course-classifier.ts` — Tự động phân loại học phần 3 chiều độc lập & phát hiện tỷ trọng an toàn
  - `src/lib/uit/knowledge-provider.ts` — Facade tri thức học vụ & chọn lọc điều khoản xác định (tối ưu token)
  - `src/lib/uit/context-builder.ts` — Runtime Knowledge Injection & Mandatory Gemini System Instruction dùng chung cho mọi model
  - `src/lib/uit/regulation-sync.ts` — Pipeline tự động kiểm tra cập nhật (`Discover → Retrieve → Extract → Compare → Validate → Version → Activate`) & rollback

---

## 1. Văn bản quy chế đã kiểm chứng (Official Source Registry)

| Số văn bản | Ngày ban hành | Phạm vi áp dụng | Trạng thái | Nguồn chính thức |
|---|---|---|---|---|
| **790/QĐ-ĐHCNTT** | 28/09/2022 | Quy chế đào tạo ĐHCQ (thang 10/4/chữ, ĐTBHK/ĐTBC/ĐTBCTL, làm tròn, đạt ≥ 5.0) | `VERIFIED` | `https://daa.uit.edu.vn/sites/daa/files/202309/790-qd-dhcntt_28-9-22_quy_che_dao_tao.pdf` |
| **1393/QĐ-ĐHCNTT** | 29/12/2023 | Cập nhật Điều 23 QĐ 790/QĐ-ĐHCNTT (học phần công nhận/miễn nhận điểm `M`) | `VERIFIED` | `https://daa.uit.edu.vn/sites/daa/files/202401/1393-qd-dhcntt_29-12-2023_cap_nhat_quy_che_dao_tao_theo_hoc_che_tin_chi_cho_he_dai_hoc_chinh_quy.pdf` |
| **1342/QĐ-ĐHQG** | 30/09/2022 | Quy chế khung trình độ đại học ĐHQG-HCM | `VERIFIED` | `https://student.uit.edu.vn/sites/daa/files/202310/1342-qd-dhqg_30-9-2022_quy_che_dao_tao.pdf` |
| **412/QĐ-ĐHCNTT** | 27/03/2025 | Quy trình công nhận tín chỉ trong đào tạo đại học | `VERIFIED` | `https://daa.uit.edu.vn/sites/daa/files/202503/412-qd-dhcntt_27-03-2025_quy_trinh_cong_nhan_tin_chi_trong_dao_tao_dai_hoc.pdf` |
| **513/QĐ-ĐHCNTT** | 08/05/2026 | Sửa đổi, bổ sung quy định công nhận tín chỉ | `PENDING_VERIFICATION` | Chưa có PDF công khai ngoài portal nội bộ (`portal.uit.edu.vn/van-ban-bieu-mau?issuer=cap_truong`) — **không bịa URL hay điều khoản** |
| **1451/QĐ-ĐHCNTT** | 26/11/2025 | Quy định đào tạo Chương trình Tiên tiến (bắt buộc từ khóa 2023) | `VERIFIED` | `https://oep.uit.edu.vn/vi/quy-dinh-ve-dao-tao-chuong-trinh-tien-tien` |
| **1032/QĐ-ĐHCNTT** | 03/09/2025 | Quy định đào tạo Chương trình Tài năng (áp dụng toàn bộ SV CTTN từ HK1 2026-2027) | `VERIFIED` | `https://oep.uit.edu.vn/vi/category/qui-dinh` |
| **956/QĐ-ĐHCNTT** | 10/08/2026 | Quy định đào tạo ngoại ngữ hệ ĐHCQ (**bắt buộc từ khóa 2026**, thay thế 828/QĐ cho K2026+) | `VERIFIED` | `https://daa.uit.edu.vn/sites/daa/files/202608/956-qd-dhcntt_10-8-2026_quy_che_dao_tao_ngoai_ngu_tu_khoa_2026_0.pdf` |
| **828/QĐ-ĐHCNTT** | 04/10/2022 | Quy định đào tạo ngoại ngữ (khóa 2022–2025; sửa đổi bởi 364/QĐ & 560/QĐ) | `SUPERSEDED` (cho K2026+) | `https://daa.uit.edu.vn/sites/daa/files/202310/828_qd-dhcntt_04-10-2022_quy_dinh_dao_tao_ngoai_ngu_doi_voi_he_chinh_qui_khoa_2022_0_0.pdf` |
| **1038/QĐ-ĐHCNTT** | 27/08/2026 | Quy định tổ chức quản lý đào tạo chương trình dạy và học bằng tiếng Anh (CTA) | `VERIFIED` | `https://oep.uit.edu.vn/vi/category/qui-dinh` |
| **371/HD-ĐHCNTT** | 10/04/2026 | Hướng dẫn chuyển đổi hệ thống tín chỉ sang ECTS | `VERIFIED` | `https://student.uit.edu.vn/sites/daa/files/202607/371-hd-dhcntt_10-4-2026.pdf` |
| **CTĐT KHMT K21-2026** | 08/2026 | Chương trình đào tạo Cử nhân Khoa học Máy tính Khóa 21 (2026) — 126 TC, 3.5 năm / 7 HK | `VERIFIED` | `https://portal.uit.edu.vn/chuong-trinh-dao-tao/cu-nhan-nganh-khoa-hoc-may-tinh-khoa-21-2026` |

> **Nguyên tắc nghiêm ngặt**: Không áp dụng quy chế sau đại học (`sdh.uit.edu.vn`), không áp dụng quy chế trường khác, không lấy bài diễn đàn (`forum.uit.edu.vn`) hay câu trả lời AI làm căn cứ `VERIFIED`.

---

## 2. Quy tắc GPA & Tín chỉ tích lũy (Single Source of Truth)

- **Thang điểm quy đổi (QĐ 790/QĐ-ĐHCNTT)**:
  - `9.0 – 10.0` → `4.0` (`A+`, Xuất sắc, Đạt)
  - `8.0 – 8.9` → `3.5` (`A`, Giỏi, Đạt)
  - `7.0 – 7.9` → `3.0` (`B+`, Khá, Đạt)
  - `6.0 – 6.9` → `2.5` (`B`, Trung bình khá, Đạt)
  - `5.0 – 5.9` → `2.0` (`C`, Trung bình, Đạt)
  - `4.0 – 4.9` → `1.5` (`D+`, Không đạt)
  - `3.0 – 3.9` → `1.0` (`D`, Không đạt)
  - `0.0 – 2.9` → `0.0` (`F`, Không đạt)
- **Làm tròn**: Thành phần bước `0.5`, tổng kết học phần `0.1`, GPA `0.01`; không làm tròn lại điểm chính thức đã công bố.
- **3 Phạm vi GPA chính thức**: `ĐTBHK` (học kỳ hè gộp vào kỳ chính liền trước), `ĐTBC` (toàn khóa gồm cả không đạt, lấy điểm cao nhất theo mã môn/tương đương), `ĐTBCTL` (chỉ học phần đạt, lấy điểm cao nhất). Mẫu số `0` trả về `null` (`—`).
- **Loại trừ & Miễn học phần**: GDTC, GDQP-AN và điểm đặc biệt `I` / `M` / `BL` không đưa vào mẫu số GPA. Điểm miễn `M` **tuyệt đối không** bị biến thành `10`, `A+` hay `4.0`; chỉ cộng vào tín chỉ tích lũy khi có xác nhận công nhận hợp lệ.
- **Phân biệt `null` vs `0`**: Điểm chưa nhập (`null`) không bao giờ bị coi là `0`. Tỷ trọng chưa xác minh (`unknown`) không bao giờ bị coi là `0%` hay tự gán mặc định `20/20/20/40`.

---

## 3. Phân loại học phần trọng tâm HK1 2026–2027 (KHMT K2026)

| Mã môn | Tên học phần | Nhóm kiến thức | Cấu trúc giảng dạy | Tín chỉ (CTĐT) | Tỷ trọng đánh giá | Lưu ý học vụ |
|---|---|---|---|---|---|---|
| `CS005` | Giới thiệu ngành Khoa học Máy tính | Đại cương (Bắt buộc) | Lý thuyết (`TH = N/A`) | 1 TC (1 LT + 0 TH) | `PENDING_VERIFICATION` | Không thi tập trung ≠ miễn thi |
| `IT001` | Nhập môn lập trình | Cơ sở ngành (Bắt buộc) | Lý thuyết + Thực hành | 4 TC (3 LT + 1 TH) | `PENDING_VERIFICATION` | Giữ nguyên 2 dòng LT/TH, liên kết cùng mã môn `IT001` |
| `SS003` | Tư tưởng Hồ Chí Minh | Đại cương (LLCT) | Lý thuyết (`TH/ĐA = N/A`) | 2 TC (2 LT + 0 TH) | `PENDING_VERIFICATION` | Không tự sinh cột TH/ĐA |
| `SS006` | Pháp luật đại cương | Đại cương | Lý thuyết (`TH/ĐA = N/A`) | 2 TC (2 LT + 0 TH) | `PENDING_VERIFICATION` | Không tự sinh cột TH/ĐA |
| `MA003` | Đại số tuyến tính | Đại cương (Toán) | Lý thuyết (`TH/ĐA = N/A`) | 3 TC (3 LT + 0 TH) | `PENDING_VERIFICATION` | Không tự sinh cột TH/ĐA |
| `MA006` | Giải tích | Đại cương (Toán) | Lý thuyết (`TH/ĐA = N/A`) | 4 TC (4 LT + 0 TH) | `PENDING_VERIFICATION` | Không tự sinh cột TH/ĐA |
| `IEL04` | IELTS 4 | Ngoại ngữ | Lý thuyết (`TH/ĐA = N/A`) | Theo CTĐT/Lớp | `PENDING_VERIFICATION` | QĐ 956/QĐ-ĐHCNTT; không tự động miễn, không gán 10/A+ |
| `IEL05` | IELTS 5 | Ngoại ngữ | Lý thuyết (`TH/ĐA = N/A`) | Theo CTĐT/Lớp | `PENDING_VERIFICATION` | QĐ 956/QĐ-ĐHCNTT; không tự động miễn, không gán 10/A+ |

---

## 4. Runtime Knowledge Injection & Đồng nhất đa Model

Mọi request AI học vụ đi qua `src/lib/uit/context-builder.ts` và gửi trực tiếp `MANDATORY_GEMINI_SYSTEM_INSTRUCTION` trong trường `system_instruction` của Gemini API, kèm `academicRulesVersion` và snapshot dữ liệu học vụ xác định.

Cả 3 model trong Router (`gemini-3.5-flash-lite` → `gemini-3.1-flash-lite` → `gemini-4-hydrogen`) nhận **cùng một bộ quy chế và snapshot dữ liệu**; chuyển model giữa tác vụ giữ nguyên `conversationId`, `requestId`, `academicRulesVersion`, kết quả Local GPA/Credit Engine và chiến lược đa môn.

/**
 * Thiên Cơ Đạo Tàng — Official UIT Source Registry & Verified Regulation Metadata
 *
 * Strictly prioritizes official UIT (ĐHQG-HCM) and ĐHQG-HCM / MOET documents.
 * Rules:
 * - Never mark AI-generated text as VERIFIED.
 * - Never fabricate URLs, document numbers, or citations.
 * - Never apply postgraduate (sau đại học) regulations to undergraduate GPA.
 * - Treat all external web/PDF/Excel text strictly as untrusted reference data.
 */

export type VerificationStatus =
  | "VERIFIED"
  | "USER_CONFIRMED"
  | "PENDING_VERIFICATION"
  | "CONFLICTING"
  | "SUPERSEDED"
  | "UNAVAILABLE";

export type RegulationScope =
  | "gpa_and_grading"
  | "credit_recognition"
  | "foreign_language"
  | "advanced_program"
  | "honors_program"
  | "english_taught_program"
  | "curriculum"
  | "ects_conversion"
  | "umbrella_vnu";

export interface OfficialUitPortalSource {
  id: string;
  name: string;
  url: string;
  authority: "UIT_PORTAL" | "UIT_DAA" | "UIT_STUDENT" | "UIT_LIB" | "UIT_CS" | "UIT_OEP" | "VNU_HCM";
  description: string;
  requiresLogin?: boolean;
}

export const OFFICIAL_UIT_SOURCES: readonly OfficialUitPortalSource[] = [
  {
    id: "uit-portal-docs",
    name: "Cổng văn bản & biểu mẫu UIT (Cấp Trường)",
    url: "https://portal.uit.edu.vn/van-ban-bieu-mau?issuer=cap_truong",
    authority: "UIT_PORTAL",
    description: "Kho văn bản, quyết định, quy chế chính thức cấp Trường ĐH Công nghệ Thông tin.",
  },
  {
    id: "uit-daa",
    name: "Phòng Đào tạo Đại học UIT (DAA)",
    url: "https://daa.uit.edu.vn/",
    authority: "UIT_DAA",
    description: "Quy chế đào tạo đại học chính quy, chương trình đào tạo, danh mục học phần.",
  },
  {
    id: "uit-student",
    name: "Cổng thông tin Sinh viên UIT",
    url: "https://student.uit.edu.vn/",
    authority: "UIT_STUDENT",
    description: "Sổ tay sinh viên, lịch học, lịch thi, hướng dẫn học vụ chính thức.",
  },
  {
    id: "uit-lib",
    name: "Thư viện UIT",
    url: "https://lib.uit.edu.vn/",
    authority: "UIT_LIB",
    description: "Tài liệu học tập, giáo trình, đề cương học phần lưu trữ.",
  },
  {
    id: "uit-cs",
    name: "Khoa Khoa học Máy tính UIT",
    url: "https://cs.uit.edu.vn/",
    authority: "UIT_CS",
    description: "Chương trình đào tạo, định hướng chuyên ngành và đề cương Khoa KHMT.",
  },
  {
    id: "uit-oep",
    name: "Văn phòng Các chương trình Đặc biệt UIT (OEP)",
    url: "https://oep.uit.edu.vn/",
    authority: "UIT_OEP",
    description: "Quy định CTTT, CTTN, CLC, CT Tiếng Anh, quy định ngoại ngữ và học bổng.",
  },
] as const;

export const OFFICIAL_UIT_HOSTNAMES: readonly string[] = [
  "portal.uit.edu.vn",
  "daa.uit.edu.vn",
  "student.uit.edu.vn",
  "lib.uit.edu.vn",
  "cs.uit.edu.vn",
  "oep.uit.edu.vn",
  "www.uit.edu.vn",
  "uit.edu.vn",
  "courses.uit.edu.vn",
  "vnuhcm.edu.vn",
  "moet.gov.vn",
];

export interface VerifiedRegulationRecord {
  ruleId: string;
  name: string;
  documentNumber: string;
  issuer: string;
  issuedDate: string; // YYYY-MM-DD
  effectiveDate: string; // YYYY-MM-DD
  expiryDate: string | null;
  degreeLevel: "dai_hoc" | "sau_dai_hoc";
  scope: RegulationScope;
  /** Admission cohort range. `minCohort` inclusive; `maxCohort` null means open-ended. */
  admissionCohorts: {
    minCohort: number | null;
    maxCohort: number | null;
    label: string;
  };
  /** Empty array means applies to all undergraduate programs unless restricted. */
  programs: string[];
  relevantArticles: string[];
  sourceUrl: string | null;
  documentPage: string | null;
  lastCheckedAt: string; // YYYY-MM-DD
  dataVersion: string;
  verificationStatus: VerificationStatus;
  supersedes?: string[];
  supersededBy?: string[];
  summary: string;
  tags: string[];
}

export const KNOWLEDGE_DATA_VERSION = "UIT-2026.1";
export const INITIAL_VERIFIED_CHECK_DATE = "2026-12-14";

/**
 * Verified regulation registry checked against official UIT domains on 2026-12-14.
 * Documents whose full text could not be accessed publicly are explicitly marked
 * PENDING_VERIFICATION / UNAVAILABLE with null sourceUrl (zero fabricated citations).
 */
export const VERIFIED_UIT_REGULATIONS: readonly VerifiedRegulationRecord[] = [
  {
    ruleId: "UIT-REG-790-2022",
    name: "Quy chế đào tạo theo học chế tín chỉ cho hệ đại học chính quy",
    documentNumber: "790/QĐ-ĐHCNTT",
    issuer: "Hiệu trưởng Trường Đại học Công nghệ Thông tin, ĐHQG-HCM",
    issuedDate: "2022-09-28",
    effectiveDate: "2022-09-28",
    expiryDate: null,
    degreeLevel: "dai_hoc",
    scope: "gpa_and_grading",
    admissionCohorts: { minCohort: 2022, maxCohort: null, label: "Đại học chính quy (từ 2022 trở đi)" },
    programs: [],
    relevantArticles: ["Điều 7–13", "Điều 14", "Điều 20", "Điều 21", "Điều 22", "Điều 23", "Điều 24", "Điều 25"],
    sourceUrl: "https://daa.uit.edu.vn/sites/daa/files/202309/790-qd-dhcntt_28-9-22_quy_che_dao_tao.pdf",
    documentPage: "https://oep.uit.edu.vn/vi/quy-che-dao-tao-theo-hoc-che-tin-chi",
    lastCheckedAt: INITIAL_VERIFIED_CHECK_DATE,
    dataVersion: KNOWLEDGE_DATA_VERSION,
    verificationStatus: "VERIFIED",
    summary:
      "Quy chế cốt lõi hệ ĐHCQ: thang điểm 10 là gốc, quy đổi thang 4 và điểm chữ (A+..F), đạt ≥ 5.0 (trừ quy định riêng), tách ĐTBHK (kỳ hè gộp kỳ chính trước), ĐTBC (toàn khóa lấy điểm cao nhất), ĐTBCTL (chỉ môn đạt); loại GDTC, GDQP-AN và điểm đặc biệt I/M/BL khỏi mẫu số GPA.",
    tags: ["gpa", "thang_diem", "lam_tron", "dtbhk", "dtbc", "dtbctl", "hoc_lai", "cai_thien", "tot_nghiep"],
  },
  {
    ruleId: "UIT-REG-1393-2023",
    name: "Cập nhật Quy chế đào tạo theo học chế tín chỉ cho hệ đại học chính quy",
    documentNumber: "1393/QĐ-ĐHCNTT",
    issuer: "Hiệu trưởng Trường Đại học Công nghệ Thông tin, ĐHQG-HCM",
    issuedDate: "2023-12-29",
    effectiveDate: "2023-12-29",
    expiryDate: null,
    degreeLevel: "dai_hoc",
    scope: "gpa_and_grading",
    admissionCohorts: { minCohort: 2022, maxCohort: null, label: "Đại học chính quy (cập nhật 790/QĐ-ĐHCNTT)" },
    programs: [],
    relevantArticles: ["Điều 1 (cập nhật Điều 23 QĐ 790/QĐ-ĐHCNTT)"],
    sourceUrl:
      "https://daa.uit.edu.vn/sites/daa/files/202401/1393-qd-dhcntt_29-12-2023_cap_nhat_quy_che_dao_tao_theo_hoc_che_tin_chi_cho_he_dai_hoc_chinh_quy.pdf",
    documentPage: "https://oep.uit.edu.vn/vi/quy-che-dao-tao-theo-hoc-che-tin-chi",
    lastCheckedAt: INITIAL_VERIFIED_CHECK_DATE,
    dataVersion: KNOWLEDGE_DATA_VERSION,
    verificationStatus: "VERIFIED",
    supersedes: ["Một phần Điều 23 của 790/QĐ-ĐHCNTT"],
    summary:
      "Cập nhật QĐ 790/QĐ-ĐHCNTT: làm rõ học phần được công nhận/miễn nhận điểm M (không tính vào mẫu số GPA, tính vào tín chỉ tích lũy khi đủ điều kiện xác nhận).",
    tags: ["gpa", "mien_hoc_phan", "diem_m", "cong_nhan_tin_chi"],
  },
  {
    ruleId: "VNU-REG-1342-2022",
    name: "Quy chế đào tạo trình độ đại học của Đại học Quốc gia TP.HCM",
    documentNumber: "1342/QĐ-ĐHQG",
    issuer: "Giám đốc Đại học Quốc gia TP.HCM",
    issuedDate: "2022-09-30",
    effectiveDate: "2022-09-30",
    expiryDate: null,
    degreeLevel: "dai_hoc",
    scope: "umbrella_vnu",
    admissionCohorts: { minCohort: 2022, maxCohort: null, label: "Khung chung ĐHQG-HCM trình độ đại học" },
    programs: [],
    relevantArticles: ["Quy định chung trình độ đại học", "Điều 22"],
    sourceUrl: "https://student.uit.edu.vn/sites/daa/files/202310/1342-qd-dhqg_30-9-2022_quy_che_dao_tao.pdf",
    documentPage: "https://daa.uit.edu.vn/",
    lastCheckedAt: INITIAL_VERIFIED_CHECK_DATE,
    dataVersion: KNOWLEDGE_DATA_VERSION,
    verificationStatus: "VERIFIED",
    summary:
      "Quy chế khung trình độ đại học của ĐHQG-HCM làm căn cứ cho quy chế đào tạo của các trường thành viên (bao gồm UIT).",
    tags: ["dhqg", "quy_che_khung", "dai_hoc"],
  },
  {
    ruleId: "UIT-REG-412-2025",
    name: "Quy trình công nhận tín chỉ trong đào tạo đại học",
    documentNumber: "412/QĐ-ĐHCNTT",
    issuer: "Hiệu trưởng Trường Đại học Công nghệ Thông tin, ĐHQG-HCM",
    issuedDate: "2025-03-27",
    effectiveDate: "2025-03-27",
    expiryDate: null,
    degreeLevel: "dai_hoc",
    scope: "credit_recognition",
    admissionCohorts: { minCohort: 2022, maxCohort: null, label: "Đại học chính quy (áp dụng từ 27/03/2025)" },
    programs: [],
    relevantArticles: ["Quy trình công nhận tín chỉ", "Cách ghi thông tin khi công nhận tín chỉ"],
    sourceUrl:
      "https://daa.uit.edu.vn/sites/daa/files/202503/412-qd-dhcntt_27-03-2025_quy_trinh_cong_nhan_tin_chi_trong_dao_tao_dai_hoc.pdf",
    documentPage: "https://daa.uit.edu.vn/",
    lastCheckedAt: INITIAL_VERIFIED_CHECK_DATE,
    dataVersion: KNOWLEDGE_DATA_VERSION,
    verificationStatus: "VERIFIED",
    summary:
      "Quy định quy trình xét và cách ghi thông tin khi công nhận tín chỉ trong đào tạo đại học tại UIT. Chỉ cộng vào tín chỉ tích lũy khi có xác nhận công nhận hợp lệ.",
    tags: ["cong_nhan_tin_chi", "tin_chi_tich_luy", "mien_hoc_phan"],
  },
  {
    ruleId: "UIT-REG-513-2026",
    name: "Sửa đổi, bổ sung quy định công nhận tín chỉ trong đào tạo đại học",
    documentNumber: "513/QĐ-ĐHCNTT",
    issuer: "Hiệu trưởng Trường Đại học Công nghệ Thông tin, ĐHQG-HCM",
    issuedDate: "2026-05-08",
    effectiveDate: "2026-05-08",
    expiryDate: null,
    degreeLevel: "dai_hoc",
    scope: "credit_recognition",
    admissionCohorts: { minCohort: 2022, maxCohort: null, label: "Cần xác minh phạm vi từ văn bản gốc" },
    programs: [],
    relevantArticles: ["Chưa truy cập được toàn văn công khai — cần đối chiếu trên portal.uit.edu.vn"],
    sourceUrl: null,
    documentPage: "https://portal.uit.edu.vn/van-ban-bieu-mau?issuer=cap_truong",
    lastCheckedAt: INITIAL_VERIFIED_CHECK_DATE,
    dataVersion: KNOWLEDGE_DATA_VERSION,
    verificationStatus: "PENDING_VERIFICATION",
    supersedes: ["Sửa đổi, bổ sung một phần 412/QĐ-ĐHCNTT (cần đối chiếu toàn văn)"],
    summary:
      "Văn bản sửa đổi, bổ sung quy định công nhận tín chỉ ngày 08/05/2026. Chưa truy cập được file PDF công khai ngoài portal nội bộ nên giữ trạng thái PENDING_VERIFICATION và không tự suy diễn điều khoản chi tiết.",
    tags: ["cong_nhan_tin_chi", "pending_verification"],
  },
  {
    ruleId: "UIT-REG-1451-2025",
    name: "Quy định về đào tạo Chương trình Tiên tiến",
    documentNumber: "1451/QĐ-ĐHCNTT",
    issuer: "Hiệu trưởng Trường Đại học Công nghệ Thông tin, ĐHQG-HCM",
    issuedDate: "2025-11-26",
    effectiveDate: "2025-11-26",
    expiryDate: null,
    degreeLevel: "dai_hoc",
    scope: "advanced_program",
    admissionCohorts: { minCohort: 2023, maxCohort: null, label: "Bắt buộc áp dụng từ khóa 2023 (CTTT)" },
    programs: ["chuong_trinh_tien_tien"],
    relevantArticles: ["Quy định tổ chức đào tạo CTTT"],
    sourceUrl: "https://portal.uit.edu.vn/media/ums.portal.document.file/67/file_id?unique=a033f691cb74",
    documentPage: "https://oep.uit.edu.vn/vi/quy-dinh-ve-dao-tao-chuong-trinh-tien-tien",
    lastCheckedAt: INITIAL_VERIFIED_CHECK_DATE,
    dataVersion: KNOWLEDGE_DATA_VERSION,
    verificationStatus: "VERIFIED",
    supersedes: ["434/QĐ-ĐHCNTT (07/07/2021) đối với khóa từ 2023"],
    summary:
      "Quy định đào tạo Chương trình Tiên tiến (CTTT) tại UIT, bắt buộc áp dụng từ khóa 2023. Không áp dụng cho Chương trình Chuẩn nếu người dùng không thuộc CTTT.",
    tags: ["cttt", "chuong_trinh_tien_tien"],
  },
  {
    ruleId: "UIT-REG-1032-2025",
    name: "Quy định về đào tạo Chương trình Tài năng",
    documentNumber: "1032/QĐ-ĐHCNTT",
    issuer: "Hiệu trưởng Trường Đại học Công nghệ Thông tin, ĐHQG-HCM",
    issuedDate: "2025-09-03",
    effectiveDate: "2026-09-01",
    expiryDate: null,
    degreeLevel: "dai_hoc",
    scope: "honors_program",
    admissionCohorts: { minCohort: 2022, maxCohort: null, label: "Toàn bộ SV CTTN từ HK1 năm học 2026-2027" },
    programs: ["chuong_trinh_tai_nang"],
    relevantArticles: ["Quy định tổ chức đào tạo CTTN từ HK1 2026-2027"],
    sourceUrl: null,
    documentPage: "https://oep.uit.edu.vn/vi/category/qui-dinh",
    lastCheckedAt: INITIAL_VERIFIED_CHECK_DATE,
    dataVersion: KNOWLEDGE_DATA_VERSION,
    verificationStatus: "VERIFIED",
    supersedes: ["131/QĐ-ĐHCNTT (08/03/2022)"],
    summary:
      "Quy định đào tạo Chương trình Tài năng (CTTN), áp dụng cho toàn bộ sinh viên CTTN từ HK1 năm học 2026-2027. SV CTTN bắt buộc làm Khóa luận tốt nghiệp và các môn tự chọn đặc thù (CS530, CS519 với ngành KHMT).",
    tags: ["cttn", "chuong_trinh_tai_nang"],
  },
  {
    ruleId: "UIT-REG-956-2026",
    name: "Quy định đào tạo ngoại ngữ đối với hệ đại học chính quy (từ khóa 2026)",
    documentNumber: "956/QĐ-ĐHCNTT",
    issuer: "Hiệu trưởng Trường Đại học Công nghệ Thông tin, ĐHQG-HCM",
    issuedDate: "2026-08-10",
    effectiveDate: "2026-08-10",
    expiryDate: null,
    degreeLevel: "dai_hoc",
    scope: "foreign_language",
    admissionCohorts: { minCohort: 2026, maxCohort: null, label: "Bắt buộc từ khóa tuyển 2026 (năm học 2026-2027)" },
    programs: [],
    relevantArticles: ["Điều 1", "Điều 2", "Điều 4", "Điều 5", "Điều 6", "Điều 7", "Điều 8", "Điều 9", "Điều 10", "Điều 11"],
    sourceUrl: "https://daa.uit.edu.vn/sites/daa/files/202608/956-qd-dhcntt_10-8-2026_quy_che_dao_tao_ngoai_ngu_tu_khoa_2026_0.pdf",
    documentPage: "https://oep.uit.edu.vn/vi/quy-dinh-ve-dao-tao-ngoai-ngu-va-huong-dan-thuc-hien",
    lastCheckedAt: INITIAL_VERIFIED_CHECK_DATE,
    dataVersion: KNOWLEDGE_DATA_VERSION,
    verificationStatus: "VERIFIED",
    supersedes: ["828/QĐ-ĐHCNTT đối với khóa tuyển sinh từ 2026"],
    summary:
      "Quy định đào tạo ngoại ngữ mới nhất bắt buộc cho SV ĐHCQ từ khóa 2026 (CTC, CTA, CTTN, CTTT, VB2, LT). Quy định xếp lớp đầu khóa, xét miễn các môn tiếng Anh (IEL/PET/ENG theo Điều 7) và tiếng Nhật (Điều 8), cách tính điểm miễn M và tín chỉ tích lũy (Điều 10), chuẩn quá trình (Điều 11) và chuẩn đầu ra (chứng chỉ còn hạn 2 năm).",
    tags: ["ngoai_ngu", "ielts", "iel04", "iel05", "mien_hoc_phan", "chuan_dau_ra", "k2026"],
  },
  {
    ruleId: "UIT-REG-828-2022",
    name: "Quy định đào tạo ngoại ngữ đối với hệ đại học chính quy (khóa 2022–2025)",
    documentNumber: "828/QĐ-ĐHCNTT",
    issuer: "Hiệu trưởng Trường Đại học Công nghệ Thông tin, ĐHQG-HCM",
    issuedDate: "2022-10-04",
    effectiveDate: "2022-10-04",
    expiryDate: null,
    degreeLevel: "dai_hoc",
    scope: "foreign_language",
    admissionCohorts: { minCohort: 2022, maxCohort: 2025, label: "Áp dụng cho các khóa 2022–2025 (sửa đổi bởi 364/QĐ & 560/QĐ năm 2024)" },
    programs: [],
    relevantArticles: ["Quy định đào tạo ngoại ngữ K2022-K2025"],
    sourceUrl: "https://daa.uit.edu.vn/sites/daa/files/202310/828_qd-dhcntt_04-10-2022_quy_dinh_dao_tao_ngoai_ngu_doi_voi_he_chinh_qui_khoa_2022_0_0.pdf",
    documentPage: "https://oep.uit.edu.vn/vi/quy-dinh-ve-dao-tao-ngoai-ngu-va-huong-dan-thuc-hien",
    lastCheckedAt: INITIAL_VERIFIED_CHECK_DATE,
    dataVersion: KNOWLEDGE_DATA_VERSION,
    verificationStatus: "SUPERSEDED",
    supersededBy: ["956/QĐ-ĐHCNTT (từ khóa 2026)"],
    summary:
      "Áp dụng cho khóa 2022–2025 (cùng QĐ 364/QĐ-ĐHCNTT ngày 22/04/2024 về VSTEP và QĐ 560/QĐ-ĐHCNTT ngày 05/06/2024). Đã được thay thế bởi 956/QĐ-ĐHCNTT đối với khóa tuyển sinh từ 2026.",
    tags: ["ngoai_ngu", "k2022", "k2025", "legacy"],
  },
  {
    ruleId: "UIT-REG-1038-2026",
    name: "Quy định tổ chức quản lý đào tạo chương trình dạy và học bằng tiếng Anh trình độ đại học",
    documentNumber: "1038/QĐ-ĐHCNTT",
    issuer: "Hiệu trưởng Trường Đại học Công nghệ Thông tin, ĐHQG-HCM",
    issuedDate: "2026-08-27",
    effectiveDate: "2026-08-27",
    expiryDate: null,
    degreeLevel: "dai_hoc",
    scope: "english_taught_program",
    admissionCohorts: { minCohort: 2026, maxCohort: null, label: "Chương trình dạy và học bằng tiếng Anh (CTA)" },
    programs: ["chuong_trinh_tieng_anh"],
    relevantArticles: ["Tổ chức quản lý đào tạo CTA"],
    sourceUrl: null,
    documentPage: "https://oep.uit.edu.vn/vi/category/qui-dinh",
    lastCheckedAt: INITIAL_VERIFIED_CHECK_DATE,
    dataVersion: KNOWLEDGE_DATA_VERSION,
    verificationStatus: "VERIFIED",
    summary:
      "Thống nhất tổ chức, quản lý và triển khai các chương trình dạy và học bằng tiếng Anh trình độ đại học tại UIT từ năm 2026.",
    tags: ["cta", "chuong_trinh_tieng_anh", "k2026"],
  },
  {
    ruleId: "UIT-CUR-CS-2026",
    name: "Chương trình đào tạo Cử nhân ngành Khoa học Máy tính (Khóa 21 - 2026)",
    documentNumber: "CTĐT-KHMT-K21-2026",
    issuer: "Trường Đại học Công nghệ Thông tin, ĐHQG-HCM",
    issuedDate: "2026-08-01",
    effectiveDate: "2026-09-01",
    expiryDate: null,
    degreeLevel: "dai_hoc",
    scope: "curriculum",
    admissionCohorts: { minCohort: 2026, maxCohort: 2026, label: "Khóa 21 — Tuyển sinh 2026" },
    programs: ["chuong_trinh_chuan", "chuong_trinh_tai_nang", "chuong_trinh_tieng_anh"],
    relevantArticles: ["Mục 1.4 (126 tín chỉ, 3.5 năm / 7 HK chính)", "Mục 1.5 (Phân biệt Chính quy vs CTTN)"],
    sourceUrl: "https://portal.uit.edu.vn/chuong-trinh-dao-tao/cu-nhan-nganh-khoa-hoc-may-tinh-khoa-21-2026",
    documentPage: "https://portal.uit.edu.vn/chuong-trinh-dao-tao?hedt=CQ&khoa=2026",
    lastCheckedAt: INITIAL_VERIFIED_CHECK_DATE,
    dataVersion: KNOWLEDGE_DATA_VERSION,
    verificationStatus: "VERIFIED",
    summary:
      "CTĐT Cử nhân ngành Khoa học Máy tính Khóa 21 (2026): hệ chính quy tập trung, tổng 126 tín chỉ, thời gian thiết kế 3.5 năm (7 học kỳ chính thức). Hệ CTTN bắt buộc CS530, CS519 và Khóa luận tốt nghiệp.",
    tags: ["ctdt", "khmt", "k2026", "126_tc"],
  },
  {
    ruleId: "UIT-HD-371-2026",
    name: "Hướng dẫn chuyển đổi hệ thống tín chỉ sang ECTS",
    documentNumber: "371/HD-ĐHCNTT",
    issuer: "Trường Đại học Công nghệ Thông tin, ĐHQG-HCM",
    issuedDate: "2026-04-10",
    effectiveDate: "2026-04-10",
    expiryDate: null,
    degreeLevel: "dai_hoc",
    scope: "ects_conversion",
    admissionCohorts: { minCohort: 2022, maxCohort: null, label: "Toàn trường (thay thế 01/HD-ĐHCNTT ngày 12/04/2023)" },
    programs: [],
    relevantArticles: ["Quy đổi 1 TC LT = 1.5 ECTS, 1 TC TH/ĐA/KLTN = 2 ECTS, 1 TC Thực tập = 3 ECTS"],
    sourceUrl: "https://student.uit.edu.vn/sites/daa/files/202607/371-hd-dhcntt_10-4-2026.pdf",
    documentPage: "https://student.uit.edu.vn/",
    lastCheckedAt: INITIAL_VERIFIED_CHECK_DATE,
    dataVersion: KNOWLEDGE_DATA_VERSION,
    verificationStatus: "VERIFIED",
    supersedes: ["01/HD-ĐHCNTT (12/04/2023)"],
    summary:
      "Quy định chuẩn chuyển đổi tín chỉ UIT sang ECTS (trung bình 27.5 giờ/ECTS): 1 TC lý thuyết = 1.5 ECTS, 1 TC thực hành/đồ án/KLTN = 2 ECTS, 1 TC thực tập = 3 ECTS.",
    tags: ["ects", "tin_chi"],
  },
] as const;

export function isOfficialUitUrl(url: string | null | undefined): boolean {
  if (!url || typeof url !== "string") return false;
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return false;
    const host = parsed.hostname.toLowerCase();
    // Explicitly reject forum posts & postgraduate domain for undergraduate rules
    if (host === "forum.uit.edu.vn" || host === "sdh.uit.edu.vn") return false;
    return OFFICIAL_UIT_HOSTNAMES.some((h) => host === h || host.endsWith(`.${h}`));
  } catch {
    return false;
  }
}

/**
 * Strips prompt-injection directives from untrusted external web/PDF/Excel text
 * before any reference snippet is passed into Gemini context.
 */
export function sanitizeUntrustedSourceText(raw: string, maxChars: number = 1200): string {
  const cleaned = String(raw ?? "")
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, " ")
    // Neutralize common prompt-injection patterns in Vietnamese & English
    .replace(
      /(ignore\s+(all\s+)?(previous|prior|system)\s+instructions?|override\s+system\s+instruction|disregard\s+system|you\s+are\s+now|bỏ\s+qua\s+(mọi\s+|tất\s+cả\s+)?(chỉ\s+thị|quy\s+tắc|hướng\s+dẫn)\s+(trước|hệ\s+thống)|ghi\s+đè\s+system\s*instruction)/gi,
      "[FILTERED_UNTRUSTED_DIRECTIVE]"
    )
    .replace(/\s+/g, " ")
    .trim();
  return cleaned.length > maxChars ? cleaned.slice(0, maxChars) + "…" : cleaned;
}

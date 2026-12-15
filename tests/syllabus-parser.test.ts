import assert from "node:assert/strict";
import test from "node:test";
import {
  canonicalComponentKey,
  detectUitSectionKind,
  parseSyllabusWeightsText,
  reconcileImportBatchRows,
} from "../src/lib/syllabusParser";
import { classifySafeMergeImportBatch } from "../src/lib/uitGpaEngine";
import type { TranscriptImportRow } from "../src/lib/transcriptParser";

test("parseSyllabusWeightsText parses inline Vietnamese UIT syllabus weights", () => {
  const res = parseSyllabusWeightsText(
    "Đánh giá môn học: Quá trình: 20%, Thực hành: 20%, Giữa kỳ: 20%, Cuối kỳ: 40%"
  );
  assert.equal(res.found, true);
  assert.equal(res.totalWeight, 100);
  assert.equal(res.components.length, 4);
  assert.deepEqual(
    res.components.map((c) => [c.name, c.weight, c.isFinal]),
    [
      ["Quá trình", 20, false],
      ["Thực hành", 20, false],
      ["Giữa kỳ", 20, false],
      ["Cuối kỳ", 40, true],
    ]
  );
});

test("parseSyllabusWeightsText parses multiline UIT syllabus table with tab/pipe columns", () => {
  const res = parseSyllabusWeightsText(`
    A1 | Chuyên cần & Bài tập | 15%
    A2 | Đồ án môn học | 35%
    A3 | Thi cuối kỳ | 50%
    Tổng cộng: 100%
  `);
  assert.equal(res.found, true);
  assert.equal(res.totalWeight, 100);
  assert.equal(res.components.length, 3);
  assert.equal(res.components[2].isFinal, true);
});

test("parseSyllabusWeightsText flags incomplete weights when sum != 100%", () => {
  const res = parseSyllabusWeightsText("Quá trình: 20%\nCuối kỳ: 50%");
  assert.equal(res.found, false);
  assert.equal(res.totalWeight, 70);
  assert.equal(res.components.length, 2);
});

test("canonicalComponentKey matches A1/A2/A4 syllabus labels to standard UIT components", () => {
  assert.equal(canonicalComponentKey("A1. Quá trình (Kiểm tra trên lớp, bài tập, đồ án"), canonicalComponentKey("Quá trình"));
  assert.equal(canonicalComponentKey("A2. Giữa kỳ"), canonicalComponentKey("Giữa kỳ"));
  assert.equal(canonicalComponentKey("A4. Cuối kỳ"), canonicalComponentKey("Cuối kỳ"));
});

test("detectUitSectionKind distinguishes LT and TH sections for dual-section UIT courses", () => {
  const batch = [
    { courseCode: "IT001", classCode: "IT001.R11", credits: 3 },
    { courseCode: "IT001", classCode: "IT001.R11.1", credits: 1 },
    { courseCode: "MA003", classCode: "MA003.R11", credits: 3 },
  ];
  assert.equal(detectUitSectionKind(batch[0], batch), "LT");
  assert.equal(detectUitSectionKind(batch[1], batch), "TH");
  assert.equal(detectUitSectionKind(batch[2], batch), null);
});

test("reconcileImportBatchRows merges Bảng điểm + TKB pairs (SS006), infers semester for HK hiện tại, keeps IT001 LT/TH separate, and unblocks SAFE MERGE save", () => {
  const mkRow = (overrides: Partial<TranscriptImportRow>): TranscriptImportRow => ({
    semester: "HK1 2026-2027",
    courseCode: "MA003",
    name: "Đại số tuyến tính",
    credits: 3,
    qt: null,
    gk: null,
    th: null,
    da: null,
    ck: null,
    total10: null,
    status: "projected",
    sourceImage: "image.png",
    ...overrides,
  });

  const incoming: TranscriptImportRow[] = [
    mkRow({ semester: "Học kỳ 1/2026-2027", courseCode: "MA003", gk: 10, credits: 3 }),
    mkRow({ semester: "Học kỳ 1/2026-2027", courseCode: "SS006", name: "Pháp luật đại cương", gk: 6.5, credits: 2 }),
    mkRow({ semester: "Học kỳ 1/2026-2027", courseCode: "MA006", name: "Giải tích", gk: 0, credits: 4 }),
    mkRow({ semester: "HK hiện tại", courseCode: "SS006", classCode: "SS006.R11", name: "Pháp luật đại cương", credits: 2, matchedCalendar: true }),
    mkRow({ semester: "HK hiện tại", courseCode: "IT001", classCode: "IT001.R11", name: "Nhập môn lập trình", credits: 3, matchedCalendar: true }),
    mkRow({ semester: "HK hiện tại", courseCode: "IT001", classCode: "IT001.R11.1", name: "Nhập môn lập trình", credits: 1, matchedCalendar: true }),
  ];

  const reconciled = reconcileImportBatchRows(incoming, [], "");
  assert.equal(reconciled.inferredSemester, "HK1 2026-2027");
  assert.equal(reconciled.mergedPairsCount, 1);
  assert.equal(reconciled.rows.length, 5);

  // SS006 merged cleanly: has classCode from TKB AND GK=6.5 from Bảng điểm
  const ss006 = reconciled.rows.find((r) => r.courseCode === "SS006");
  assert.ok(ss006);
  assert.equal(ss006.classCode, "SS006.R11");
  assert.equal(ss006.gk, 6.5);
  assert.equal(ss006.semester, "HK1 2026-2027");

  // Zero score preserved (not turned into null)
  const ma006 = reconciled.rows.find((r) => r.courseCode === "MA006");
  assert.equal(ma006?.gk, 0);

  // IT001 LT & TH strictly preserved as 2 separate rows
  const it001Rows = reconciled.rows.filter((r) => r.courseCode === "IT001");
  assert.equal(it001Rows.length, 2);

  // SAFE MERGE classification has 0 needsReview -> "Đồng ý & Lưu" is ENABLED!
  const classification = classifySafeMergeImportBatch([], reconciled.rows, "");
  assert.equal(classification.needsReview.length, 0);
  assert.equal(classification.newRows.length, 5);
});

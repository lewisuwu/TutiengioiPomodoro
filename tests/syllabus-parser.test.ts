import assert from "node:assert/strict";
import test from "node:test";
import { canonicalComponentKey, detectUitSectionKind, parseSyllabusWeightsText } from "../src/lib/syllabusParser";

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

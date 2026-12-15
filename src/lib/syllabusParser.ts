export interface ParsedSyllabusComponent {
  name: string;
  weight: number;
  isFinal: boolean;
}

export interface SyllabusParseResult {
  found: boolean;
  components: ParsedSyllabusComponent[];
  totalWeight: number;
  note?: string;
}

function foldVi(input: string): string {
  return input
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase();
}

/**
 * Normalizes UIT component names for semantic matching across AI/syllabus labels
 * (e.g. "A1. Quá trình (Kiểm tra trên lớp..." <-> "Quá trình", "A2. Giữa kỳ" <-> "Giữa kỳ").
 */
export function canonicalComponentKey(name: string): string {
  const s = String(name || "")
    .replace(/^\s*(?:[-*•+]|\d+[.)]|[A-Za-z]\d+[.:]?|G\d+[.:]?)\s*/i, "")
    .replace(/\([^)]*\)/g, " ")
    .replace(/\([^)]*$/g, " ")
    .replace(/[:|\t]+/g, " ")
    .replace(/\s{2,}/g, " ")
    .trim();
  const f = foldVi(s);
  if (/qua trinh|\bqt\b|danh gia qt/.test(f)) return "qua trinh";
  if (/giua ky|giua ki|\bgk\b|midterm/.test(f)) return "giua ky";
  if (/thuc hanh|\bth\b|\blab\b/.test(f)) return "thuc hanh";
  if (/cuoi ky|cuoi ki|\bck\b|final|ket thuc/.test(f)) return "cuoi ky";
  if (/chuyen can|diem danh|\bcc\b/.test(f)) return "chuyen can";
  if (/do an|\bda\b|project/.test(f)) return "do an";
  return f;
}

/**
 * Detects whether a UIT course row represents Lý thuyết (LT) or Thực hành (TH)
 * when a course has dual sections (e.g. IT001.R11 = 3 TC LT, IT001.R11.1 = 1 TC TH).
 */
export function detectUitSectionKind(
  course: { courseCode: string; classCode?: string | null; credits: number },
  allCourses: Array<{ courseCode: string; classCode?: string | null; credits: number }>
): "LT" | "TH" | null {
  const code = String(course.courseCode || "").trim().toUpperCase();
  if (!code) return null;
  const cls = String(course.classCode || "").trim().toUpperCase();
  // Explicit UIT lab section suffix like IT001.R11.1, IT001.Q11.2, CS112.O21.HTCL.1
  const hasLabSuffix = /\.\d+$/.test(cls);
  const siblings = allCourses.filter((c) => String(c.courseCode || "").trim().toUpperCase() === code);
  if (siblings.length <= 1) {
    return hasLabSuffix ? "TH" : null;
  }
  if (hasLabSuffix) return "TH";
  const siblingCredits = siblings.map((c) => Number(c.credits) || 0).filter((n) => n > 0);
  if (siblingCredits.length >= 2) {
    const minC = Math.min(...siblingCredits);
    const maxC = Math.max(...siblingCredits);
    if (minC !== maxC) {
      if ((Number(course.credits) || 0) === minC) return "TH";
      if ((Number(course.credits) || 0) === maxC) return "LT";
    }
  }
  return cls ? "LT" : null;
}

function cleanComponentName(raw: string): string {
  // If a heading prefix precedes a component (e.g., "Đánh giá môn học: Quá trình:"), keep the component after the heading colon
  let s = raw.replace(/^[^:]{3,40}:\s+(?=[^:]{2,})/u, "");
  s = s
    .replace(/^\s*(?:[-*•+]|\d+[.)]|[A-Za-z]\d+[.:]?|G\d+[.:]?)\s*/i, "")
    .replace(/[:|\t]+/g, " ")
    .replace(/\s{2,}/g, " ")
    .trim();

  // Strip trailing punctuation or parenthetical weight remnants
  s = s.replace(/[\s\-–—:;,.()[\]]+$/, "").trim();
  if (!s) return "";

  const f = foldVi(s);
  if (/^(qt|diem qt|danh gia qt|qua trinh|danh gia qua trinh)$/.test(f)) return "Quá trình";
  if (/^(gk|thi gk|diem gk|giua ky|thi giua ky|danh gia giua ky|midterm)$/.test(f)) return "Giữa kỳ";
  if (/^(th|diem th|thuc hanh|thi thuc hanh|lab|phan thuc hanh)$/.test(f)) return "Thực hành";
  if (/^(ck|thi ck|diem ck|cuoi ky|thi cuoi ky|danh gia cuoi ky|final|final exam)$/.test(f)) return "Cuối kỳ";
  if (/^(cc|chuyen can|diem danh)$/.test(f)) return "Chuyên cần";
  if (/^(bt|bai tap|homework|assignment)$/.test(f)) return "Bài tập";
  if (/^(da|do an|do an mon hoc|project)$/.test(f)) return "Đồ án";
  if (/^(tl|tieu luan|seminar|thuyet trinh)$/.test(f)) return s.length <= 3 ? "Tiểu luận" : s;

  return s.slice(0, 48);
}

function isFinalComponent(name: string): boolean {
  const f = foldVi(name);
  return /cuoi ky|final|\bck\b|thi ket thuc|ket thuc hoc phan/.test(f);
}

/**
 * Deterministic 0ms local parser for UIT course syllabus evaluation sections.
 * Extracts component names + % weights from pasted text, tables, or inline summaries
 * (e.g. "Quá trình: 20%, Thực hành: 20%, Giữa kỳ: 20%, Cuối kỳ: 40%").
 */
export function parseSyllabusWeightsText(rawText: string): SyllabusParseResult {
  const text = String(rawText || "").trim();
  if (!text) {
    return { found: false, components: [], totalWeight: 0 };
  }

  const candidates: ParsedSyllabusComponent[] = [];
  const seenNames = new Set<string>();

  const pushCandidate = (rawName: string, weightNum: number) => {
    if (!Number.isFinite(weightNum) || weightNum <= 0 || weightNum > 100) return;
    const name = cleanComponentName(rawName);
    if (!name || name.length < 2) return;
    // Ignore obvious non-component metadata lines (e.g. "đạt >= 50%", "tăng 10%", "điểm >= 5")
    const f = foldVi(name);
    if (/^(tong|total|tong cong|dat|yeu cau|chuan dau ra|tin chi|so tiet|hoc ky)/.test(f)) {
      return;
    }
    const key = f;
    if (seenNames.has(key)) return;
    seenNames.add(key);
    candidates.push({
      name,
      weight: Math.round(weightNum * 100) / 100,
      isFinal: isFinalComponent(name),
    });
  };

  // Split by newlines, semicolons, or comma-separated weight clauses
  const lines = text
    .split(/\r?\n|;+/)
    .flatMap((line) => {
      // Split inline comma-separated pairs like "QT 20%, GK 20%, TH 20%, CK 40%"
      const pctCount = (line.match(/%/g) || []).length;
      if (pctCount >= 2 && line.includes(",")) {
        return line.split(/,\s*/);
      }
      return [line];
    })
    .map((l) => l.trim())
    .filter(Boolean);

  for (const line of lines) {
    // Match "... <name> ... <number>%" (also handles "20 %" or "(20%)")
    const mPct = line.match(/^(.*?)\b(\d+(?:[.,]\d+)?)\s*%(?:\s*\))?(?:\s*[-–—].*)?$/);
    if (mPct) {
      const weight = Number(mPct[2].replace(",", "."));
      let labelPart = mPct[1]
        .replace(/\(?\s*t[ỷy]\s*l[ệe]\s*\)?/gi, "")
        .replace(/\(?\s*tr[ọo]ng\s*s[ốo]\s*\)?/gi, "")
        .replace(/\(\s*$/, "")
        .trim();
      // If table row has multiple tab/pipe columns before %, take the descriptive text column
      const cols = labelPart.split(/\t+|\s*\|\s*/).map((c) => c.trim()).filter(Boolean);
      if (cols.length >= 2) {
        // Pick longest non-code column (e.g., ["A1", "Quá trình"] -> "Quá trình")
        labelPart = cols.reduce((best, cur) =>
          cur.replace(/^[A-Za-z]?\d+[.:]?$/, "").length > best.replace(/^[A-Za-z]?\d+[.:]?$/, "").length
            ? cur
            : best
        , cols[0]);
      }
      pushCandidate(labelPart, weight);
      continue;
    }

    // Match ratio notation like "Quá trình: 0.2" or "Cuối kỳ: 0.5"
    const mDec = line.match(/^(.*?)[:\t|\s]+(0\.\d+)\s*$/);
    if (mDec) {
      const weight = Math.round(Number(mDec[2]) * 10000) / 100;
      pushCandidate(mDec[1], weight);
    }
  }

  if (candidates.length === 0) {
    return {
      found: false,
      components: [],
      totalWeight: 0,
      note: "Chưa tìm thấy cặp Thành phần + % trong văn bản đề cương.",
    };
  }

  const totalWeight = Math.round(candidates.reduce((s, c) => s + c.weight, 0) * 100) / 100;
  const validSum = Math.abs(totalWeight - 100) <= 0.5;

  return {
    found: validSum && candidates.length >= 1,
    components: candidates,
    totalWeight,
    note: validSum
      ? `Đã nhận diện ${candidates.length} thành phần (tổng ${totalWeight}%).`
      : `Nhận diện được ${candidates.length} thành phần nhưng tổng = ${totalWeight}% (cần 100%).`,
  };
}

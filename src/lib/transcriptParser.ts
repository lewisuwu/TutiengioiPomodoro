import { read, utils } from "@e965/xlsx";
import {
  detectFileKind,
  foldVi,
  formatClassCodeDisplay,
  formatCourseCodeDisplay,

  parseCsvMatrix,
  parseHtmlOrXmlXls,
  parseXlsxSheets,
  stripPiiFromText,
  type ParsedSheet,
} from "@/lib/smartCalendarParser";
import {
  normalizeSemesterLabel,
  type ImportRecognition,
  type CourseComponentWeights,
  type UitSpecialGrade,
} from "@/lib/uitGpaEngine";

export interface TranscriptImportRow extends ImportRecognition {
  semester: string;
  courseCode: string;
  classCode?: string;
  name: string;
  credits: number;
  qt: number | null;
  gk: number | null;
  th: number | null;
  da: number | null;
  ck: number | null;
  total10: number | null;
  letterGrade?: string;
  specialGrade?: UitSpecialGrade | null;
  weights?: Partial<CourseComponentWeights>;
  status: "official" | "projected" | "pending";
  excludedFromGpa?: boolean;
  matchedCalendar?: boolean;
  sourceImage?: string;
}

function parseSpecialGrade(raw: unknown): UitSpecialGrade | null {
  if (raw === null || raw === undefined) return null;
  const s = String(raw).trim().toUpperCase();
  if (s === "I" || s === "M" || s === "BL") return s;
  return null;
}

function parseScoreNum(raw: unknown): number | null {
  if (raw === null || raw === undefined) return null;
  const s = String(raw).trim().replace(",", ".");
  if (!s || s === "-" || s === "—" || s === "M" || s === "I" || s === "BL") return null;
  if (!/^\d+(?:\.\d{1,2})?$/.test(s) || Number(s) > 10) throw new RangeError("Invalid grade");
  return Number(s);
}

function isConditionalSubject(code: string, name: string): boolean {
  const c = code.toUpperCase();
  const n = foldVi(name);
  return (
    /^(PE|ME|GDTC|GDQP|QP)/.test(c) ||
    /(giao duc the chat|giao duc quoc phong|quoc phong an ninh|the duc|the chat)/.test(n)
  );
}

function parseHeaderWeightPct(cell: string): number | undefined {
  const m = cell.match(/(\d{1,3})\s*%/);
  if (!m) return undefined;
  const v = Number(m[1]);
  return Number.isFinite(v) && v >= 0 && v <= 100 ? v : undefined;
}

function extractTranscriptFromSheets(sheets: ParsedSheet[]): TranscriptImportRow[] {
  const rowsOut: TranscriptImportRow[] = [];


  for (const sheet of sheets) {
    let headerIdx = -1;
    const map: Record<string, number> = {};
    const headerWeights: Partial<CourseComponentWeights> = {};
    for (let r = 0; r < Math.min(sheet.rows.length, 20); r++) {
      const m: Record<string, number> = {};
      const hw: Partial<CourseComponentWeights> = {};
      sheet.rows[r].forEach((cell, idx) => {
        const f = foldVi(cell.replace(/\d{1,3}\s*%/g, ""));
        if (!f) return;
        const pct = parseHeaderWeightPct(cell);
        const fClean = f.replace(/\(\s*\d{1,3}\s*%\s*\)/g, "").trim();
        if (m.classCode === undefined && /^(class code|ma lop|ma lhp|lop hp|ma lop hp|ma lop hoc phan)$/.test(fClean)) m.classCode = idx;
        else if (m.courseCode === undefined && /^(ma mon|ma mon hoc|ma mh|ma hp|ma hoc phan|course code|subject code)$/.test(fClean)) m.courseCode = idx;
        else if (m.name === undefined && /^(ten mon|ten mon hoc|ten mh|ten hp|ten hoc phan|mon hoc|hoc phan|subject|course name)$/.test(fClean)) m.name = idx;
        else if (m.credits === undefined && /^(tc|stc|so tc|tin chi|so tin chi|credits)$/.test(fClean)) m.credits = idx;
        else if (m.semester === undefined && /^(hk|hoc ky|semester|ky)$/.test(fClean)) m.semester = idx;
        else if (m.qt === undefined && /^(qt|qua trinh|diem qt)$/.test(fClean)) {
          m.qt = idx;
          if (pct !== undefined) hw.qt = pct;
        } else if (m.gk === undefined && /^(gk|giua ky|diem gk)$/.test(fClean)) {
          m.gk = idx;
          if (pct !== undefined) hw.gk = pct;
        } else if (m.th === undefined && /^(th|thuc hanh|diem th)$/.test(fClean)) {
          m.th = idx;
          if (pct !== undefined) hw.th = pct;
        } else if (m.da === undefined && /^(da|do an|btl|diem da)$/.test(fClean)) {
          m.da = idx;
          if (pct !== undefined) hw.da = pct;
        } else if (m.ck === undefined && /^(ck|cuoi ky|diem ck|thi)$/.test(fClean)) {
          m.ck = idx;
          if (pct !== undefined) hw.ck = pct;
        } else if (m.total === undefined && /^(diem|tong ket|diem tk|tk|diem hp|diem 10|he 10|trung binh|total|final)$/.test(fClean)) m.total = idx;
        else if (m.letter === undefined && /^(diem chu|xep loai|letter|grade)$/.test(fClean)) m.letter = idx;
      });
      if ((m.courseCode !== undefined || m.name !== undefined) && (m.credits !== undefined || m.total !== undefined || m.ck !== undefined || m.gk !== undefined || m.qt !== undefined || m.th !== undefined || m.da !== undefined)) {
        headerIdx = r;
        Object.assign(map, m);
        Object.assign(headerWeights, hw);
        break;
      }
    }
    if (headerIdx < 0) continue;

    let currentSemester = /^HK[123] \d{4}-\d{4}$/.test(normalizeSemesterLabel(sheet.name, "")) ? sheet.name : "HK hiện tại";
    for (let r = headerIdx + 1; r < sheet.rows.length; r++) {
      const row = sheet.rows[r];
      const joined = row.join(" ").trim();
      if (!joined) continue;
      const semBanner = joined.match(/học\s*kỳ\s*\d[^,|]*/i);
      if (semBanner && !row[map.courseCode] && row.filter(Boolean).length <= 2) {
        currentSemester = semBanner[0].trim().slice(0, 40);
        continue;
      }

      const courseCode = map.courseCode !== undefined ? formatCourseCodeDisplay(row[map.courseCode]) : "";
      const classCode = map.classCode !== undefined ? formatClassCodeDisplay(row[map.classCode]) : "";
      const name = map.name !== undefined ? (row[map.name] ?? "").trim() : "";
      if (!courseCode && !name) continue;
      if (courseCode && /^(MA MON|MA HP|COURSE CODE)$/i.test(foldVi(courseCode))) continue;

      const creditsRaw = (row[map.credits] ?? "").trim();
      const credits = /^\d{1,2}$/.test(creditsRaw) && Number(creditsRaw) <= 12 ? Number(creditsRaw) : -1;
      if (/^[=+@-]/.test(name) || /^[=+@-]/.test(courseCode)) throw new Error("Unexpected formula");
      const semester =
        map.semester !== undefined && (row[map.semester] ?? "").trim()
          ? (row[map.semester] ?? "").trim().slice(0, 40)
          : currentSemester;

      const qt = map.qt !== undefined ? parseScoreNum(row[map.qt]) : null;
      const gk = map.gk !== undefined ? parseScoreNum(row[map.gk]) : null;
      const th = map.th !== undefined ? parseScoreNum(row[map.th]) : null;
      const da = map.da !== undefined ? parseScoreNum(row[map.da]) : null;
      const ck = map.ck !== undefined ? parseScoreNum(row[map.ck]) : null;
      const total10 = map.total !== undefined ? parseScoreNum(row[map.total]) : null;
      const letterGrade = map.letter !== undefined ? (row[map.letter] ?? "").trim().toUpperCase().slice(0, 4) || undefined : undefined;
      const specialGrade =
        parseSpecialGrade(map.total !== undefined ? row[map.total] : null) ??
        parseSpecialGrade(letterGrade);

      rowsOut.push({
        semester,
        courseCode,
        classCode: classCode || undefined,
        name: (name || `Học phần ${courseCode}`).slice(0, 120),
        credits,
        qt,
        gk,
        th,
        da,
        ck,
        total10,
        letterGrade,
        specialGrade,
        weights: Object.keys(headerWeights).length > 0 ? headerWeights : undefined,
        status: [qt, gk, th, da, ck, total10].some(v => v !== null) ? "projected" : "pending",
        excludedFromGpa: isConditionalSubject(courseCode, name),
      });
    }
  }
  return rowsOut;
}

function normKey(v?: string | null): string {
  return (v ?? "").trim().toUpperCase().replace(/\s+/g, "");
}

export function crossReferenceWithCalendar(
  rows: TranscriptImportRow[],
  examDeadlines: Array<{ courseCode?: string; classCode?: string; name?: string }>
): TranscriptImportRow[] {
  if (!examDeadlines || examDeadlines.length === 0) return rows;
  return rows.map((row) => {
    const rCls = normKey(row.classCode);
    const rCode = normKey(row.courseCode);
    const match = examDeadlines.find(ex => rCls && normKey(ex.classCode) === rCls &&
      (!ex.courseCode || !rCode || rCode === normKey(ex.courseCode)));
    if (!match) return row;
    return {
      ...row,
      classCode: row.classCode || (match.classCode ? formatClassCodeDisplay(match.classCode) : undefined),
      courseCode: row.courseCode || (match.courseCode ? formatCourseCodeDisplay(match.courseCode) : row.courseCode),
      name: row.name || (match.name ? match.name.trim().slice(0, 120) : row.name),
      matchedCalendar: true,
    };
  });
}

export function parseTranscriptResponse(rawText: string, files: string[]): TranscriptImportRow[] {
  const parsed = JSON.parse(rawText.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, ""));
  if (!Array.isArray(parsed?.courses) || !parsed.courses.length || parsed.courses.length > 300) {
    throw new Error("Invalid transcript response");
  }
  const rawOut: TranscriptImportRow[] = [];
  for (const entry of parsed.courses) {
    if (!entry || typeof entry !== "object") throw new Error("Invalid row");
    const o = entry as Record<string, unknown>;
    const code = typeof o.courseCode === "string" ? formatCourseCodeDisplay(o.courseCode) : "";
    const name = typeof o.name === "string" ? stripPiiFromText(o.name).trim().slice(0, 120) : "";
    if ((!code && !name) || /^[=+@-]/.test(name)) throw new Error("Invalid identity");
    for (const field of ["qt", "gk", "th", "da", "ck", "total10", "credits"]) {
      if (o[field] != null && typeof o[field] !== "number") throw new Error("Non-numeric score");
    }
    for (const field of ["semester", "classCode", "letterGrade", "courseCode", "name"]) {
      if (o[field] != null && typeof o[field] !== "string") throw new Error("Invalid label");
    }
    const cr = Number(o.credits);
    const credits = o.credits != null && Number.isInteger(cr) && cr >= 0 && cr <= 12 ? cr : -1;
    const qt = parseScoreNum(o.qt);
    const gk = parseScoreNum(o.gk);
    const th = parseScoreNum(o.th);
    const da = parseScoreNum(o.da);
    const ck = parseScoreNum(o.ck);
    const total10 = parseScoreNum(o.total10);
    const letterGrade =
      typeof o.letterGrade === "string" && o.letterGrade.trim()
        ? o.letterGrade.trim().toUpperCase().slice(0, 4)
        : undefined;

    let weights: Partial<CourseComponentWeights> | undefined;
    if (o.weights && typeof o.weights === "object") {
      const wObj = o.weights as Record<string, unknown>;
      const wParsed: Partial<CourseComponentWeights> = {};
      for (const k of ["qt", "gk", "th", "da", "ck"] as const) {
        if (wObj[k] == null) continue;
        const n = Number(wObj[k]);
        if (Number.isFinite(n) && n >= 0 && n <= 100) wParsed[k] = n;
      }
      if (Object.keys(wParsed).length > 0) weights = wParsed;
    }

    const specialGrade = parseSpecialGrade(letterGrade) ?? parseSpecialGrade(o.total10);


    rawOut.push({
      semester:
        typeof o.semester === "string" && o.semester.trim()
          ? o.semester.trim().slice(0, 40)
          : "HK hiện tại",
      courseCode: code,
      classCode: typeof o.classCode === "string" && o.classCode.trim() ? formatClassCodeDisplay(o.classCode) : undefined,
      name: name || `Học phần ${code}`,
      credits,
      qt,
      gk,
      th,
      da,
      ck,
      total10,
      letterGrade,
      specialGrade,
      weights,
      status: [qt, gk, th, da, ck, total10].some(v => v !== null) ? "projected" : "pending",
      excludedFromGpa: isConditionalSubject(code, name),
      sourceImage: files.length === 1 ? files[0].slice(0,60) : files[Number(o.sourceIndex) - 1]?.slice(0,60) ?? "Chưa rõ tệp",
    });
  }
  return rawOut;
}

function readBinaryXls(buf: Buffer): ParsedSheet[] {
  const book = read(buf, { type: "buffer", cellFormula: false, cellHTML: false, sheetRows: 4001 });
  if (book.SheetNames.length > 30) throw new RangeError("Too many sheets");
  return book.SheetNames.map(name => {
    const sheet = book.Sheets[name];
    const bounds = utils.decode_range(sheet["!fullref"] || sheet["!ref"] || "A1");
    if (bounds.e.r >= 4000 || bounds.e.c >= 128) throw new RangeError("Large sheet");
    return { name, rows: utils.sheet_to_json<string[]>(sheet, { header: 1, raw: false, defval: "" }) };
  });
}

/** Never forward corrupt spreadsheets or unknown binary data as images. */
export function readTranscriptFile(name: string, type: string, buf: Buffer):
  { rows: TranscriptImportRow[] } | { mimeType: string } {
  const kind = detectFileKind(name, type, buf);
  const magic = buf.subarray(0, 8).toString("hex");
  if (kind === "image" || kind === "pdf") {
    const mimeType = magic.startsWith("255044462d") ? "application/pdf"
      : magic === "89504e470d0a1a0a" ? "image/png"
      : magic.startsWith("ffd8ff") ? "image/jpeg"
      : magic.startsWith("52494646") && buf.toString("ascii", 8, 12) === "WEBP" ? "image/webp" : "";
    if (!mimeType || buf.length < 16 || (type && type !== "application/octet-stream" && type !== mimeType)) {
      throw new Error("Unsupported attachment");
    }
    return { mimeType };
  }
  let sheets: ParsedSheet[];
  if (kind === "xlsx") sheets = parseXlsxSheets(buf);
  else if (kind === "xls" && magic === "d0cf11e0a1b11ae1") sheets = readBinaryXls(buf);
  else if (kind === "xls" && /<(?:table|html|workbook|worksheet|\?xml)/i.test(buf.toString("utf8", 0, 4096))) {
    sheets = parseHtmlOrXmlXls(buf.toString("utf8"));
  } else if (/\.(?:csv|txt|tsv)$/i.test(name) || kind === "csv" || type === "text/plain") {
    const text = new TextDecoder("utf-8", { fatal: true }).decode(buf);
    if (text.includes("\0")) throw new Error("Binary input");
    sheets = [{ name: "HK hiện tại", rows: parseCsvMatrix(text) }];
  } else throw new Error("Unknown file");
  const rows = extractTranscriptFromSheets(sheets);
  if (!rows.length || rows.length > 300) throw new RangeError("Invalid row count");
  return { rows: rows.map(row => ({ ...row, sourceImage: name.slice(0, 60) })) };
}

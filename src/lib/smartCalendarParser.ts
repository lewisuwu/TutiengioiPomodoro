import { inflateRawSync } from "node:zlib";

export interface RawScheduleRow {
  classCode?: string; // PRIMARY KEY: Mã lớp học phần (preserved with full suffixes)
  courseCode?: string; // SUPPLEMENTARY: Mã môn học / Mã học phần
  name?: string;
  date?: string; // Normalized YYYY-MM-DD when valid
  rawDate?: string;
  examTime?: string; // Giờ thi / Ca thi combined cleanly
  examSession?: string; // Ca thi (e.g., "Ca 1", "Tiết 1-3")
  room?: string;
  examFormat?: string;
  note?: string;
  kind?: "exam" | "event";
  needsConfirmation?: boolean;
  confirmReason?: string;
  sheetName?: string;
  rowNumber?: number;
}

export interface RawCourseRow {
  classCode?: string; // PRIMARY KEY: Mã lớp học phần (preserved with full suffixes)
  courseCode?: string; // SUPPLEMENTARY: Mã môn học
  name?: string;
  sourceLabel?: string; // e.g., sheet/row or "Nhập tay"
}

export interface DocumentParseResult<T> {
  ok: boolean;
  items: T[];
  invalidRows: Array<{ rowNumber: number; sheetName?: string; reason: string; rawText?: string }>;
  needsAi: boolean;
  aiReason?: string;
  fileKind: "xlsx" | "xls" | "csv" | "pdf" | "image" | "text" | "unknown";
  sheetsScanned: number;
  rowsScanned: number;
  hasClassCodeColumn?: boolean;
  hasCourseCodeColumn?: boolean;
  sanitizedPreviewForAi?: string;
}

export const MAX_UPLOAD_BYTES = 4 * 1024 * 1024; // 4 MB per file (safe under Vercel 4.5MB limit)
const MAX_ZIP_ENTRIES = 80;
const MAX_ZIP_UNCOMPRESSED_BYTES = 24 * 1024 * 1024;
const MAX_SHEETS = 30;
const MAX_ROWS_PER_SHEET = 4000;

export function foldVi(input: string): string {
  return input
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/**
 * Normalize Class Code (PRIMARY MATCHING KEY).
 * STRICTLY preserves all suffixes, hyphens, dots, underscores, leading zeros, and letters
 * so distinct sections (e.g., IT3080-01 vs IT3080-02, 251.COMP101.N01 vs N02) NEVER collide.
 */
export function normalizeClassCode(raw?: string | null): string {
  if (!raw) return "";
  return raw
    .replace(/[\u200B-\u200D\uFEFF\u00A0]/g, " ")
    .replace(/[–—−]/g, "-")
    .trim()
    .replace(/\s+/g, "")
    .toUpperCase()
    .slice(0, 48);
}

/**
 * Display form of Class Code preserving exact distinguishing characters.
 */
export function formatClassCodeDisplay(raw?: string | null): string {
  return normalizeClassCode(raw);
}

export function normalizeCourseCode(raw?: string | null): string {
  if (!raw) return "";
  return raw
    .replace(/[\u200B-\u200D\uFEFF\u00A0]/g, " ")
    .replace(/[–—−]/g, "-")
    .trim()
    .replace(/\s+/g, "")
    .toUpperCase()
    .slice(0, 32);
}

export function formatCourseCodeDisplay(raw?: string | null): string {
  if (!raw) return "";
  return raw
    .replace(/[\u200B-\u200D\uFEFF\u00A0]/g, " ")
    .trim()
    .replace(/\s+/g, " ")
    .toUpperCase()
    .slice(0, 32);
}

/**
 * Strip personal identifying information (student IDs, emails, phone numbers, CCCD)
 * before sending any text snippet to an external AI service.
 */
export function stripPiiFromText(text: string): string {
  return text
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "[EMAIL]")
    .replace(/(?:\+?84|0)(?:[\s.-]?\d){8,10}\b/g, "[PHONE]")
    .replace(/\b(?:mssv|ma sv|student id|cccd|cmnd)\s*[:#-]?\s*[A-Z0-9-]{5,15}\b/gi, "[ID]");
}

const PII_OR_IGNORE_HEADER_TOKENS = [
  "mssv",
  "ma sv",
  "ma sinh vien",
  "student id",
  "ho ten",
  "ho va ten",
  "full name",
  "email",
  "dien thoai",
  "so dien thoai",
  "sdt",
  "phone",
  "cccd",
  "cmnd",
  "ngay sinh",
  "dob",
];

const IGNORE_COLUMN_EXACT = new Set([
  "stt",
  "tt",
  "no",
  "so tt",
  "so thu tu",
  "stc",
  "so tc",
  "tin chi",
  "so tin chi",
  "credits",
  "si so",
  "sl",
  "so luong",
  "so sv",
  "sv",
  "giang vien",
  "gv",
  "can bo coi thi",
  "cbct",
  "khoa",
  "vien",
  "he",
  "nganh",
]);

function isPiiHeader(header: string): boolean {
  const f = foldVi(header);
  if (!f) return false;
  return PII_OR_IGNORE_HEADER_TOKENS.some((tok) => f === tok || f.includes(tok));
}

function isIgnoredColumnHeader(header: string): boolean {
  const f = foldVi(header);
  if (!f) return true;
  if (isPiiHeader(header)) return true;
  return IGNORE_COLUMN_EXACT.has(f);
}

const FOOTER_SIGNATURE_PATTERNS = [
  /^nguoi lap bieu\b/,
  /^phong dao tao\b/,
  /^phong khao thi\b/,
  /^truong phong\b/,
  /^hieu truong\b/,
  /^kt hieu truong\b/,
  /^tl hieu truong\b/,
  /^noi nhan\b/,
  /^luu vt\b/,
  /^tong cong\b/,
  /^tong so\b/,
  /^ky ten\b/,
  /^chu ky\b/,
  /^xac nhan cua\b/,
  /^ghi chu chung\b/,
  /^luu y\b/,
  /^tp ho chi minh ngay\b/,
  /^ha noi ngay\b/,
  /^da nang ngay\b/,
];

function isFooterOrSignatureRow(row: string[]): boolean {
  const nonEmpty = row.map((c) => c.trim()).filter(Boolean);
  if (nonEmpty.length === 0) return true;
  // Footer/signature blocks usually have 1–2 non-empty cells containing administrative text
  if (nonEmpty.length <= 2) {
    const joined = foldVi(nonEmpty.join(" "));
    if (FOOTER_SIGNATURE_PATTERNS.some((re) => re.test(joined))) return true;
  }
  return false;
}

export function detectFileKind(
  filename: string,
  mimeType: string,
  buffer: Buffer
): "xlsx" | "xls" | "csv" | "pdf" | "image" | "unknown" {
  const lower = filename.toLowerCase();
  const mime = mimeType.toLowerCase();

  const isPdfMagic = buffer.length >= 5 && buffer.subarray(0, 5).toString("ascii") === "%PDF-";
  const isPngMagic =
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47;
  const isJpgMagic = buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  const isWebpMagic =
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
    buffer.subarray(8, 12).toString("ascii") === "WEBP";
  const isZipMagic =
    buffer.length >= 4 &&
    buffer[0] === 0x50 &&
    buffer[1] === 0x4b &&
    (buffer[2] === 0x03 || buffer[2] === 0x05);
  const isOleMagic =
    buffer.length >= 8 &&
    buffer[0] === 0xd0 &&
    buffer[1] === 0xcf &&
    buffer[2] === 0x11 &&
    buffer[3] === 0xe0;

  if (isPdfMagic || lower.endsWith(".pdf") || mime === "application/pdf") return "pdf";
  if (
    isPngMagic ||
    isJpgMagic ||
    isWebpMagic ||
    lower.endsWith(".png") ||
    lower.endsWith(".jpg") ||
    lower.endsWith(".jpeg") ||
    lower.endsWith(".webp") ||
    mime.startsWith("image/")
  ) {
    return "image";
  }
  if (isZipMagic && (lower.endsWith(".xlsx") || mime.includes("spreadsheetml"))) return "xlsx";
  if (lower.endsWith(".xlsx")) return "xlsx";
  if (isOleMagic || lower.endsWith(".xls") || mime === "application/vnd.ms-excel") return "xls";
  if (lower.endsWith(".csv") || mime === "text/csv" || mime === "application/csv") return "csv";
  return "unknown";
}

/**
 * Validate calendar date strictly (rejects 31/02/2026, 32/01/2026, 29/02/2025, etc.)
 */
export function buildValidIsoDate(year: number, month: number, day: number): string | null {
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) return null;
  if (year < 2000 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) return null;
  const dt = new Date(Date.UTC(year, month - 1, day));
  if (
    dt.getUTCFullYear() !== year ||
    dt.getUTCMonth() !== month - 1 ||
    dt.getUTCDate() !== day
  ) {
    return null;
  }
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/**
 * Convert Excel serial date number (1900 or 1904 system) to YYYY-MM-DD.
 */
export function excelSerialToIsoDate(serial: number, is1904 = false): string | null {
  if (!Number.isFinite(serial)) return null;
  const whole = Math.floor(serial);
  if (whole < 20000 || whole > 90000) return null;
  const epochMs = is1904 ? Date.UTC(1904, 0, 1) : Date.UTC(1899, 11, 30);
  const adjustedDays = !is1904 && whole < 60 ? whole + 1 : whole;
  const dt = new Date(epochMs + adjustedDays * 86400000);
  return buildValidIsoDate(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
}

/**
 * Convert Excel fractional time (0..1) into HH:MM when present on a date/time cell.
 */
function excelFractionToTime(serial: number): string | undefined {
  const frac = serial - Math.floor(serial);
  if (frac <= 0.0001 || frac >= 0.9999) return undefined;
  const totalMin = Math.round(frac * 24 * 60);
  const hh = Math.floor(totalMin / 60) % 24;
  const mm = totalMin % 60;
  return `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
}

/**
 * Parse Vietnamese & international date strings without confusing day/month.
 */
export function parseFlexibleDate(
  raw: string | number | null | undefined,
  opts?: { isExcelDateCell?: boolean; is1904?: boolean }
): { iso: string | null; extractedTime?: string } {
  if (raw === null || raw === undefined) return { iso: null };

  if (typeof raw === "number") {
    return {
      iso: excelSerialToIsoDate(raw, opts?.is1904),
      extractedTime: excelFractionToTime(raw),
    };
  }

  const trimmed = String(raw).trim();
  if (!trimmed) return { iso: null };

  let extractedTime: string | undefined;
  const timeMatch = trimmed.match(/\b(\d{1,2}[:hH]\d{2}(?:\s*-\s*\d{1,2}[:hH]\d{2})?)\b/);
  if (timeMatch) {
    extractedTime = timeMatch[1].replace(/[hH]/g, ":");
  }

  // Pure numeric Excel serial string (with optional time fraction)
  if (/^\d{5}(?:\.\d+)?$/.test(trimmed)) {
    const num = Number(trimmed);
    const iso = excelSerialToIsoDate(num, opts?.is1904);
    if (iso) return { iso, extractedTime: extractedTime ?? excelFractionToTime(num) };
  }

  // ISO YYYY-MM-DD or YYYY/MM/DD
  const isoMatch = trimmed.match(/\b(20\d{2})[-/.](\d{1,2})[-/.](\d{1,2})\b/);
  if (isoMatch) {
    const iso = buildValidIsoDate(Number(isoMatch[1]), Number(isoMatch[2]), Number(isoMatch[3]));
    return { iso, extractedTime };
  }

  // Vietnamese prose: "Ngày 15 tháng 6 năm 2026"
  const vnProse = foldVi(trimmed).match(/ngay\s+(\d{1,2})\s+thang\s+(\d{1,2})\s+nam\s+(20\d{2})/);
  if (vnProse) {
    const iso = buildValidIsoDate(Number(vnProse[3]), Number(vnProse[2]), Number(vnProse[1]));
    return { iso, extractedTime };
  }

  // DD/MM/YYYY or DD-MM-YYYY or DD.MM.YYYY (Vietnamese standard — NEVER swap day/month!)
  const dmyMatch = trimmed.match(/\b(\d{1,2})[-/.](\d{1,2})[-/.](20\d{2}|\d{2})\b/);
  if (dmyMatch) {
    const day = Number(dmyMatch[1]);
    const month = Number(dmyMatch[2]);
    let year = Number(dmyMatch[3]);
    if (year < 100) year += 2000;
    const iso = buildValidIsoDate(year, month, day);
    return { iso, extractedTime };
  }

  if (opts?.isExcelDateCell && /^\d+(\.\d+)?$/.test(trimmed)) {
    const num = Number(trimmed);
    return {
      iso: excelSerialToIsoDate(num, opts.is1904),
      extractedTime: extractedTime ?? excelFractionToTime(num),
    };
  }

  return { iso: null, extractedTime };
}

/* ============================================================================
 * ZERO-DEPENDENCY CSV PARSER
 * ============================================================================ */

function detectCsvDelimiter(text: string): string {
  const sample = text.split(/\r?\n/).slice(0, 10).join("\n");
  let commas = 0;
  let semis = 0;
  let tabs = 0;
  let inQuotes = false;
  for (let i = 0; i < sample.length; i++) {
    const ch = sample[i];
    if (ch === '"') inQuotes = !inQuotes;
    else if (!inQuotes) {
      if (ch === ",") commas++;
      else if (ch === ";") semis++;
      else if (ch === "\t") tabs++;
    }
  }
  if (tabs >= commas && tabs >= semis && tabs > 0) return "\t";
  if (semis > commas) return ";";
  return ",";
}

export function parseCsvMatrix(text: string): string[][] {
  const cleaned = text.replace(/^\uFEFF/, "");
  const delimiter = detectCsvDelimiter(cleaned);
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;

  for (let i = 0; i < cleaned.length; i++) {
    const ch = cleaned[i];
    if (inQuotes) {
      if (ch === '"') {
        if (cleaned[i + 1] === '"') {
          cell += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(cell.trim());
      cell = "";
    } else if (ch === "\r" || ch === "\n") {
      if (ch === "\r" && cleaned[i + 1] === "\n") i++;
      row.push(cell.trim());
      if (row.some((c) => c.length > 0)) {
        rows.push(row);
        if (rows.length >= MAX_ROWS_PER_SHEET) break;
      }
      row = [];
      cell = "";
    } else {
      cell += ch;
    }
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell.trim());
    if (row.some((c) => c.length > 0) && rows.length < MAX_ROWS_PER_SHEET) {
      rows.push(row);
    }
  }
  return rows;
}

/* ============================================================================
 * ZERO-DEPENDENCY XLSX (OOXML ZIP + XML) PARSER
 * ============================================================================ */

function decodeXmlEntities(s: string): string {
  return s
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(parseInt(dec, 10)))
    .replace(/&amp;/g, "&");
}

function readZipEntries(buf: Buffer): Map<string, Buffer> {
  const entries = new Map<string, Buffer>();
  let eocdOffset = -1;
  const minOffset = Math.max(0, buf.length - 65557);
  for (let i = buf.length - 22; i >= minOffset; i--) {
    if (
      buf[i] === 0x50 &&
      buf[i + 1] === 0x4b &&
      buf[i + 2] === 0x05 &&
      buf[i + 3] === 0x06
    ) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset < 0) {
    throw new Error("Tệp XLSX không đúng định dạng ZIP.");
  }

  const totalEntries = buf.readUInt16LE(eocdOffset + 10);
  const cdOffset = buf.readUInt32LE(eocdOffset + 16);
  if (totalEntries > MAX_ZIP_ENTRIES) {
    throw new Error("Tệp XLSX chứa quá nhiều thành phần.");
  }

  let ptr = cdOffset;
  let totalUncompressed = 0;

  for (let idx = 0; idx < totalEntries; idx++) {
    if (ptr + 46 > buf.length) break;
    const sig = buf.readUInt32LE(ptr);
    if (sig !== 0x02014b50) break;

    const method = buf.readUInt16LE(ptr + 10);
    const compSize = buf.readUInt32LE(ptr + 20);
    const uncompSize = buf.readUInt32LE(ptr + 24);
    const nameLen = buf.readUInt16LE(ptr + 28);
    const extraLen = buf.readUInt16LE(ptr + 30);
    const commentLen = buf.readUInt16LE(ptr + 32);
    const localHeaderOffset = buf.readUInt32LE(ptr + 42);

    const name = buf.subarray(ptr + 46, ptr + 46 + nameLen).toString("utf8");
    ptr += 46 + nameLen + extraLen + commentLen;

    if (name.endsWith("/") || name.includes("..")) continue;
    totalUncompressed += uncompSize;
    if (totalUncompressed > MAX_ZIP_UNCOMPRESSED_BYTES) {
      throw new Error("Dung lượng giải nén XLSX vượt quá giới hạn an toàn.");
    }

    if (localHeaderOffset + 30 > buf.length) continue;
    const lNameLen = buf.readUInt16LE(localHeaderOffset + 26);
    const lExtraLen = buf.readUInt16LE(localHeaderOffset + 28);
    const dataStart = localHeaderOffset + 30 + lNameLen + lExtraLen;
    const dataEnd = dataStart + compSize;
    if (dataEnd > buf.length) continue;

    const compressed = buf.subarray(dataStart, dataEnd);
    let content: Buffer;
    if (method === 0) {
      content = Buffer.from(compressed);
    } else if (method === 8) {
      content = inflateRawSync(compressed, { maxOutputLength: Math.max(1, uncompSize) });
    } else {
      continue;
    }
    if (content.length !== uncompSize) throw new Error("Sai kích thước dữ liệu XLSX.");
    entries.set(name.replace(/^\/+/, ""), content);
  }

  return entries;
}

function colLettersToIndex(letters: string): number {
  let idx = 0;
  for (let i = 0; i < letters.length; i++) {
    idx = idx * 26 + (letters.charCodeAt(i) - 64);
  }
  return idx - 1;
}

function parseCellRef(ref: string): { row: number; col: number } | null {
  const m = ref.match(/^([A-Z]+)(\d+)$/i);
  if (!m) return null;
  return {
    col: colLettersToIndex(m[1].toUpperCase()),
    row: parseInt(m[2], 10) - 1,
  };
}

function extractAttr(tag: string, name: string): string | null {
  const re = new RegExp(`\\b${name}\\s*=\\s*"([^"]*)"`);
  const m = tag.match(re);
  return m ? decodeXmlEntities(m[1]) : null;
}

function parseSharedStrings(xml: string): string[] {
  const list: string[] = [];
  const siRe = /<si\b[^>]*>([\s\S]*?)<\/si>/g;
  let m: RegExpExecArray | null;
  while ((m = siRe.exec(xml)) !== null) {
    const inner = m[1];
    const tRe = /<t\b[^>]*>([\s\S]*?)<\/t>/g;
    let tm: RegExpExecArray | null;
    let combined = "";
    while ((tm = tRe.exec(inner)) !== null) {
      combined += decodeXmlEntities(tm[1]);
    }
    list.push(combined);
  }
  return list;
}

function parseDateStyleIndices(stylesXml: string): Set<number> {
  const customDateFmtIds = new Set<number>();
  const numFmtRe = /<numFmt\b([^>]*)\/?>/g;
  let m: RegExpExecArray | null;
  while ((m = numFmtRe.exec(stylesXml)) !== null) {
    const id = Number(extractAttr(m[1], "numFmtId"));
    const code = (extractAttr(m[1], "formatCode") ?? "").toLowerCase();
    const stripped = code.replace(/"[^"]*"/g, "").replace(/\[[^\]]*\]/g, "");
    if (/[ymd]/.test(stripped) && !/^[0#.,%\s]+$/.test(stripped)) {
      customDateFmtIds.add(id);
    }
  }

  const builtInDateIds = new Set([14, 15, 16, 17, 18, 19, 20, 21, 22, 45, 46, 47]);
  const dateStyleIndices = new Set<number>();
  const cellXfsMatch = stylesXml.match(/<cellXfs\b[^>]*>([\s\S]*?)<\/cellXfs>/);
  if (cellXfsMatch) {
    const xfRe = /<xf\b([^>]*)(?:\/>|>[\s\S]*?<\/xf>)/g;
    let xfIdx = 0;
    let xm: RegExpExecArray | null;
    while ((xm = xfRe.exec(cellXfsMatch[1])) !== null) {
      const fmtId = Number(extractAttr(xm[1], "numFmtId") ?? "0");
      if (builtInDateIds.has(fmtId) || customDateFmtIds.has(fmtId)) {
        dateStyleIndices.add(xfIdx);
      }
      xfIdx++;
    }
  }
  return dateStyleIndices;
}

export interface ParsedSheet {
  name: string;
  rows: string[][];
}

export function parseXlsxSheets(buffer: Buffer): ParsedSheet[] {
  const entries = readZipEntries(buffer);
  const workbookXml = entries.get("xl/workbook.xml")?.toString("utf8");
  if (!workbookXml) {
    throw new Error("Thiếu xl/workbook.xml trong tệp XLSX.");
  }

  const is1904 = /date1904\s*=\s*"(?:1|true)"/i.test(workbookXml);
  const sharedStringsXml = entries.get("xl/sharedStrings.xml")?.toString("utf8");
  const sharedStrings = sharedStringsXml ? parseSharedStrings(sharedStringsXml) : [];
  const stylesXml = entries.get("xl/styles.xml")?.toString("utf8");
  const dateStyles = stylesXml ? parseDateStyleIndices(stylesXml) : new Set<number>();

  const relsXml = entries.get("xl/_rels/workbook.xml.rels")?.toString("utf8") ?? "";
  const relMap = new Map<string, string>();
  const relRe = /<Relationship\b([^>]*)\/?>/g;
  let rm: RegExpExecArray | null;
  while ((rm = relRe.exec(relsXml)) !== null) {
    const id = extractAttr(rm[1], "Id");
    const target = extractAttr(rm[1], "Target");
    if (id && target) {
      const normalized = target.startsWith("/")
        ? target.slice(1)
        : target.startsWith("xl/")
          ? target
          : `xl/${target.replace(/^\.\//, "")}`;
      relMap.set(id, normalized);
    }
  }

  const sheets: ParsedSheet[] = [];
  const sheetRe = /<sheet\b([^>]*)\/?>/g;
  let sm: RegExpExecArray | null;
  while ((sm = sheetRe.exec(workbookXml)) !== null && sheets.length < MAX_SHEETS) {
    const sheetName = extractAttr(sm[1], "name") ?? `Sheet${sheets.length + 1}`;
    const rId = extractAttr(sm[1], "r:id");
    const targetPath = (rId && relMap.get(rId)) || `xl/worksheets/sheet${sheets.length + 1}.xml`;
    const sheetBuf = entries.get(targetPath);
    if (!sheetBuf) continue;

    const sheetXml = sheetBuf.toString("utf8");
    const grid = new Map<number, Map<number, string>>();
    let maxRow = -1;
    let maxCol = -1;

    const cellRe = /<c\b([^>]*)(?:\/>|>([\s\S]*?)<\/c>)/g;
    let cm: RegExpExecArray | null;
    while ((cm = cellRe.exec(sheetXml)) !== null) {
      const attrs = cm[1];
      const inner = cm[2] ?? "";
      const refAttr = extractAttr(attrs, "r");
      if (!refAttr) continue;
      const pos = parseCellRef(refAttr);
      if (!pos || pos.row >= MAX_ROWS_PER_SHEET || pos.col > 80) continue;

      const cellType = extractAttr(attrs, "t") ?? "";
      const styleIdx = Number(extractAttr(attrs, "s") ?? "-1");

      let value = "";
      if (cellType === "inlineStr") {
        const tRe = /<t\b[^>]*>([\s\S]*?)<\/t>/g;
        let tm: RegExpExecArray | null;
        while ((tm = tRe.exec(inner)) !== null) {
          value += decodeXmlEntities(tm[1]);
        }
      } else {
        const vMatch = inner.match(/<v\b[^>]*>([\s\S]*?)<\/v>/);
        if (vMatch) {
          const rawVal = decodeXmlEntities(vMatch[1]).trim();
          if (cellType === "s") {
            const sIdx = parseInt(rawVal, 10);
            value = sharedStrings[sIdx] ?? "";
          } else if (cellType === "b") {
            value = rawVal === "1" ? "TRUE" : "FALSE";
          } else if (cellType === "str" || cellType === "e") {
            value = rawVal;
          } else {
            const num = Number(rawVal);
            if (Number.isFinite(num) && dateStyles.has(styleIdx)) {
              const iso = excelSerialToIsoDate(num, is1904);
              const fracTime = excelFractionToTime(num);
              value = iso ? (fracTime ? `${iso} ${fracTime}` : iso) : rawVal;
            } else {
              value = rawVal;
            }
          }
        }
      }

      const trimmed = value.trim();
      if (trimmed) {
        if (!grid.has(pos.row)) grid.set(pos.row, new Map());
        grid.get(pos.row)!.set(pos.col, trimmed);
        if (pos.row > maxRow) maxRow = pos.row;
        if (pos.col > maxCol) maxCol = pos.col;
      }
    }

    // Resolve <mergeCells>: propagate top-left cell value across merged region
    const mergeRe = /<mergeCell\b[^>]*ref="([A-Z]+\d+):([A-Z]+\d+)"[^>]*\/?>/gi;
    let mm: RegExpExecArray | null;
    while ((mm = mergeRe.exec(sheetXml)) !== null) {
      const start = parseCellRef(mm[1]);
      const end = parseCellRef(mm[2]);
      if (!start || !end) continue;
      const topVal = grid.get(start.row)?.get(start.col);
      if (!topVal) continue;
      // Skip giant full-width document title banners (wide horizontal merge in top rows)
      if (end.col - start.col >= 5 && start.row === end.row) continue;
      if (end.row - start.row > 40 || end.col - start.col > 15) continue;
      for (let r = start.row; r <= Math.min(end.row, MAX_ROWS_PER_SHEET - 1); r++) {
        if (!grid.has(r)) grid.set(r, new Map());
        const rowMap = grid.get(r)!;
        for (let c = start.col; c <= Math.min(end.col, 80); c++) {
          if (!rowMap.has(c)) {
            rowMap.set(c, topVal);
          }
        }
        if (r > maxRow) maxRow = r;
      }
      if (end.col > maxCol) maxCol = end.col;
    }

    const rows: string[][] = [];
    for (let r = 0; r <= maxRow; r++) {
      const rowMap = grid.get(r);
      if (!rowMap || rowMap.size === 0) continue;
      const arr: string[] = [];
      for (let c = 0; c <= maxCol; c++) {
        arr.push(rowMap.get(c) ?? "");
      }
      if (arr.some((cell) => cell.length > 0)) {
        rows.push(arr);
      }
    }
    sheets.push({ name: sheetName, rows });
  }

  return sheets;
}

export function parseHtmlOrXmlXls(text: string): ParsedSheet[] {
  const sheets: ParsedSheet[] = [];

  if (/<Worksheet\b/i.test(text)) {
    const wsRe = /<Worksheet\b[^>]*ss:Name="([^"]*)"[^>]*>([\s\S]*?)<\/Worksheet>/gi;
    let wm: RegExpExecArray | null;
    while ((wm = wsRe.exec(text)) !== null && sheets.length < MAX_SHEETS) {
      const rows: string[][] = [];
      const rowRe = /<Row\b[^>]*>([\s\S]*?)<\/Row>/gi;
      let rm: RegExpExecArray | null;
      while ((rm = rowRe.exec(wm[2])) !== null && rows.length < MAX_ROWS_PER_SHEET) {
        const row: string[] = [];
        const cellRe = /<Cell\b([^>]*)>([\s\S]*?)<\/Cell>/gi;
        let cm: RegExpExecArray | null;
        while ((cm = cellRe.exec(rm[1])) !== null) {
          const idxAttr = extractAttr(cm[1], "ss:Index");
          if (idxAttr) {
            const targetIdx = parseInt(idxAttr, 10) - 1;
            while (row.length < targetIdx) row.push("");
          }
          const dataMatch = cm[2].match(/<Data\b[^>]*>([\s\S]*?)<\/Data>/i);
          row.push(dataMatch ? decodeXmlEntities(dataMatch[1]).trim() : "");
        }
        if (row.some(Boolean)) rows.push(row);
      }
      sheets.push({ name: decodeXmlEntities(wm[1]) || `Sheet${sheets.length + 1}`, rows });
    }
    if (sheets.length > 0) return sheets;
  }

  if (/<table\b/i.test(text)) {
    const rows: string[][] = [];
    const trRe = /<tr\b[^>]*>([\s\S]*?)<\/tr>/gi;
    let trm: RegExpExecArray | null;
    while ((trm = trRe.exec(text)) !== null && rows.length < MAX_ROWS_PER_SHEET) {
      const row: string[] = [];
      const tdRe = /<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/gi;
      let tdm: RegExpExecArray | null;
      while ((tdm = tdRe.exec(trm[1])) !== null) {
        const clean = decodeXmlEntities(tdm[1].replace(/<[^>]+>/g, " "))
          .replace(/\s+/g, " ")
          .trim();
        row.push(clean);
      }
      if (row.some(Boolean)) rows.push(row);
    }
    if (rows.length > 0) {
      sheets.push({ name: "HTML Table", rows });
    }
  }

  return sheets;
}

/* ============================================================================
 * MULTI-TIER HEADER DETECTION (CLASS CODE PRIMARY KEY)
 * ============================================================================ */

type ScheduleField =
  | "classCode"
  | "courseCode"
  | "name"
  | "date"
  | "examSession"
  | "examTime"
  | "room"
  | "examFormat"
  | "note";

const SCHEDULE_HEADER_PATTERNS: Record<ScheduleField, string[]> = {
  classCode: [
    "ma lop hoc phan",
    "ma lop hp",
    "ma lhp",
    "ma lop thi",
    "ma lop",
    "lop hoc phan",
    "lop hp",
    "lhp",
    "ma nhom lop",
    "nhom lop",
    "nhom thi",
    "lop",
    "nhom",
    "to thi",
    "class code",
    "class id",
    "section code",
    "course section",
    "crn",
    "class",
    "section",
    "group",
  ],
  courseCode: [
    "ma mon hoc",
    "ma mon",
    "ma hoc phan",
    "ma hp",
    "ma mh",
    "course code",
    "subject code",
    "course id",
    "subject id",
  ],
  name: [
    "ten mon hoc",
    "ten mon",
    "ten hoc phan",
    "ten hp",
    "ten lop hoc phan",
    "mon thi",
    "mon hoc",
    "hoc phan",
    "ten su kien",
    "su kien",
    "noi dung",
    "course name",
    "subject name",
    "subject",
    "event",
    "title",
  ],
  date: [
    "ngay thi",
    "ngay kiem tra",
    "ngay",
    "han nop",
    "han",
    "ngay dien ra",
    "exam date",
    "date",
    "deadline",
    "due date",
  ],
  examSession: ["ca thi", "ca", "tiet thi", "tiet", "tiet bat dau", "buoi thi", "buoi", "session", "slot"],
  examTime: [
    "gio thi",
    "gio bat dau",
    "gio",
    "khung gio",
    "thoi gian thi",
    "thoi gian",
    "exam time",
    "start time",
    "time",
  ],
  room: [
    "phong thi",
    "phong",
    "dia diem thi",
    "dia diem",
    "giang duong",
    "room",
    "location",
    "venue",
    "hall",
  ],
  examFormat: [
    "hinh thuc thi",
    "hinh thuc",
    "loai thi",
    "format",
    "exam format",
    "method",
    "type",
  ],
  note: ["ghi chu", "chu thich", "note", "notes", "remarks", "comment"],
};

function matchHeaderField(cell: string): ScheduleField | null {
  const f = foldVi(cell);
  if (!f || f.length > 56) return null;
  if (isIgnoredColumnHeader(cell)) return null;

  // 1. Exact match (classCode checked BEFORE courseCode!)
  const order: ScheduleField[] = [
    "classCode",
    "courseCode",
    "date",
    "examTime",
    "examSession",
    "room",
    "examFormat",
    "name",
    "note",
  ];
  for (const field of order) {
    if (SCHEDULE_HEADER_PATTERNS[field].includes(f)) return field;
  }

  // 2. Guard: if cell mentions "lop" / "lhp" / "class" / "section" together with "ma" -> ALWAYS classCode, NEVER courseCode!
  if (/\b(lop|lhp|class|section)\b/.test(f) && /\b(ma|code|id|hp|hoc phan|thi)\b/.test(f)) {
    return "classCode";
  }

  // 3. Substring match in priority order (classCode before courseCode)
  for (const field of order) {
    for (const pat of SCHEDULE_HEADER_PATTERNS[field]) {
      if (pat.length >= 4 && f.includes(pat)) return field;
    }
  }
  return null;
}

/**
 * Detect single-row OR 2-tier merged header rows in the first 25 rows of a sheet.
 */
function findHeaderRow(rows: string[][]): {
  headerStartIndex: number;
  dataStartIndex: number;
  mapping: Partial<Record<ScheduleField, number>>;
  score: number;
} {
  let best = {
    headerStartIndex: -1,
    dataStartIndex: -1,
    mapping: {} as Partial<Record<ScheduleField, number>>,
    score: 0,
  };
  const limit = Math.min(rows.length, 25);

  const scoreRowSet = (r1: number, r2: number | null) => {
    const mapping: Partial<Record<ScheduleField, number>> = {};
    let score = 0;
    const maxCols = Math.max(rows[r1]?.length ?? 0, r2 !== null ? rows[r2]?.length ?? 0 : 0);

    for (let c = 0; c < maxCols; c++) {
      const c1 = (rows[r1]?.[c] ?? "").trim();
      const c2 = r2 !== null ? (rows[r2]?.[c] ?? "").trim() : "";

      // Try sub-header cell first (in 2-tier headers, bottom row has specific column names like "Ngày thi" / "Ca thi")
      let field: ScheduleField | null = null;
      if (c2 && c2 !== c1) {
        field = matchHeaderField(c2) ?? matchHeaderField(`${c1} ${c2}`);
      }
      if (!field && c1) {
        field = matchHeaderField(c1);
      }

      if (field && mapping[field] === undefined) {
        mapping[field] = c;
        score +=
          field === "classCode"
            ? 3
            : field === "date" || field === "name" || field === "courseCode"
              ? 2
              : 1;
      }
    }
    return { mapping, score };
  };

  for (let r = 0; r < limit; r++) {
    const single = scoreRowSet(r, null);
    if (single.score > best.score) {
      best = {
        headerStartIndex: r,
        dataStartIndex: r + 1,
        mapping: single.mapping,
        score: single.score,
      };
    }

    // Check 2-tier header (r + r+1) only if r+1 looks like a header row (doesn't contain dates)
    if (r + 1 < limit) {
      const nextHasDate = rows[r + 1].some((cell) => parseFlexibleDate(cell).iso !== null);
      if (!nextHasDate) {
        const twoTier = scoreRowSet(r, r + 1);
        // Prefer 2-tier only if it strictly increases recognized columns
        if (twoTier.score > best.score) {
          best = {
            headerStartIndex: r,
            dataStartIndex: r + 2,
            mapping: twoTier.mapping,
            score: twoTier.score,
          };
        }
      }
    }
  }
  return best;
}

function buildSanitizedTablePreview(sheets: ParsedSheet[]): string {
  const lines: string[] = [];
  for (const sheet of sheets.slice(0, 5)) {
    lines.push(`=== Sheet: ${sheet.name} ===`);
    const piiCols = new Set<number>();
    if (sheet.rows.length > 0) {
      for (let r = 0; r < Math.min(8, sheet.rows.length); r++) {
        sheet.rows[r].forEach((cell, idx) => {
          if (isPiiHeader(cell)) piiCols.add(idx);
        });
      }
    }
    for (const row of sheet.rows.slice(0, 90)) {
      const filtered = row
        .filter((_, idx) => !piiCols.has(idx))
        .map((c) => stripPiiFromText(c).slice(0, 80));
      if (filtered.some(Boolean)) {
        lines.push(filtered.join(" | "));
      }
    }
  }
  return lines.join("\n").slice(0, 14000);
}

export function extractScheduleFromSheets(
  sheets: ParsedSheet[],
  fileKind: "xlsx" | "xls" | "csv"
): DocumentParseResult<RawScheduleRow> {
  const items: RawScheduleRow[] = [];
  const invalidRows: DocumentParseResult<RawScheduleRow>["invalidRows"] = [];
  let rowsScanned = 0;
  let anyClassCodeCol = false;
  let anyCourseCodeCol = false;
  let recognizedSheets = 0;

  for (const sheet of sheets) {
    if (sheet.rows.length === 0) continue;
    const { headerStartIndex, dataStartIndex, mapping, score } = findHeaderRow(sheet.rows);
    if (headerStartIndex < 0 || score < 3 || (mapping.date === undefined && mapping.name === undefined)) {
      continue;
    }
    recognizedSheets++;
    const hasClassCol = mapping.classCode !== undefined;
    const hasCodeCol = mapping.courseCode !== undefined;
    if (hasClassCol) anyClassCodeCol = true;
    if (hasCodeCol) anyCourseCodeCol = true;

    for (let r = dataStartIndex; r < sheet.rows.length; r++) {
      const row = sheet.rows[r];
      if (isFooterOrSignatureRow(row)) continue;

      const classCodeRaw =
        mapping.classCode !== undefined ? (row[mapping.classCode] ?? "").trim() : "";
      const courseCodeRaw =
        mapping.courseCode !== undefined ? (row[mapping.courseCode] ?? "").trim() : "";
      const nameRaw = mapping.name !== undefined ? (row[mapping.name] ?? "").trim() : "";
      const dateRaw = mapping.date !== undefined ? (row[mapping.date] ?? "").trim() : "";
      const sessionRaw =
        mapping.examSession !== undefined ? (row[mapping.examSession] ?? "").trim() : "";
      const timeRaw = mapping.examTime !== undefined ? (row[mapping.examTime] ?? "").trim() : "";
      const roomRaw = mapping.room !== undefined ? (row[mapping.room] ?? "").trim() : "";
      const formatRaw =
        mapping.examFormat !== undefined ? (row[mapping.examFormat] ?? "").trim() : "";
      const noteRaw = mapping.note !== undefined ? (row[mapping.note] ?? "").trim() : "";

      // Skip repeated header rows inside paginated sheets
      if (
        (classCodeRaw && matchHeaderField(classCodeRaw) === "classCode") ||
        (courseCodeRaw && matchHeaderField(courseCodeRaw) === "courseCode") ||
        (dateRaw && matchHeaderField(dateRaw) === "date")
      ) {
        continue;
      }

      // Skip empty/noise rows outside table
      if (!classCodeRaw && !courseCodeRaw && !dateRaw && !nameRaw) continue;
      rowsScanned++;

      const parsedDate = parseFlexibleDate(dateRaw);
      const timeParts = [sessionRaw, timeRaw || parsedDate.extractedTime].filter(Boolean);
      const combinedTime =
        timeParts.length === 2 && timeParts[0] !== timeParts[1]
          ? `${timeParts[0]} · ${timeParts[1]}`
          : timeParts[0] || undefined;

      if (!parsedDate.iso) {
        // Ignore non-table trailing notes that have no date AND no class/course code
        if (!classCodeRaw && !courseCodeRaw && !dateRaw) continue;
        invalidRows.push({
          rowNumber: r + 1,
          sheetName: sheet.name,
          reason: dateRaw
            ? `Ngày không hợp lệ: "${dateRaw}"`
            : "Thiếu ngày thi / ngày sự kiện",
          rawText: [classCodeRaw, courseCodeRaw, nameRaw, dateRaw].filter(Boolean).join(" — "),
        });
        continue;
      }

      const normClass = formatClassCodeDisplay(classCodeRaw);
      const displayCode = courseCodeRaw ? formatCourseCodeDisplay(courseCodeRaw) : undefined;
      const displayName =
        nameRaw ||
        (displayCode ? `Thi môn ${displayCode}` : normClass ? `Thi lớp ${normClass}` : "");

      if (!displayName) {
        invalidRows.push({
          rowNumber: r + 1,
          sheetName: sheet.name,
          reason: "Thiếu tên môn học / tên sự kiện",
          rawText: dateRaw,
        });
        continue;
      }

      const hasExamSignals = Boolean(roomRaw || combinedTime || formatRaw || displayCode);
      const missingClassInExamTable = hasClassCol && !normClass && hasExamSignals;

      items.push({
        classCode: normClass || undefined,
        courseCode: displayCode || undefined,
        name: displayName.slice(0, 120),
        date: parsedDate.iso,
        rawDate: dateRaw,
        examSession: sessionRaw ? sessionRaw.slice(0, 32) : undefined,
        examTime: combinedTime?.slice(0, 48),
        room: roomRaw ? roomRaw.slice(0, 40) : undefined,
        examFormat: formatRaw ? formatRaw.slice(0, 40) : undefined,
        note: noteRaw ? stripPiiFromText(noteRaw).slice(0, 140) : undefined,
        kind: normClass || displayCode || missingClassInExamTable ? "exam" : "event",
        needsConfirmation: missingClassInExamTable,
        confirmReason: missingClassInExamTable
          ? "Thiếu mã lớp học phần trong bảng lịch thi (không tự suy đoán)"
          : undefined,
        sheetName: sheet.name,
        rowNumber: r + 1,
      });
    }
  }

  if (recognizedSheets === 0 || (items.length === 0 && invalidRows.length === 0)) {
    return {
      ok: false,
      items: [],
      invalidRows,
      needsAi: true,
      aiReason:
        "Không nhận diện được cấu trúc cột lịch thi chuẩn (Mã lớp / Ngày thi / Tên môn) trong tệp bảng tính. Cần Gemini AI hỗ trợ.",
      fileKind,
      sheetsScanned: sheets.length,
      rowsScanned,
      hasClassCodeColumn: anyClassCodeCol,
      hasCourseCodeColumn: anyCourseCodeCol,
      sanitizedPreviewForAi: buildSanitizedTablePreview(sheets),
    };
  }

  return {
    ok: true,
    items,
    invalidRows,
    needsAi: false,
    fileKind,
    sheetsScanned: sheets.length,
    rowsScanned,
    hasClassCodeColumn: anyClassCodeCol,
    hasCourseCodeColumn: anyCourseCodeCol,
  };
}

/**
 * Extract enrolled Class Codes (PRIMARY KEY) + optional Course Code & Name from File B.
 */
export function extractCoursesFromSheets(
  sheets: ParsedSheet[],
  fileKind: "xlsx" | "xls" | "csv"
): DocumentParseResult<RawCourseRow> {
  const items: RawCourseRow[] = [];
  const invalidRows: DocumentParseResult<RawCourseRow>["invalidRows"] = [];
  const seen = new Set<string>();
  let rowsScanned = 0;
  let recognizedSheets = 0;
  let anyClassCol = false;
  let anyCourseCol = false;

  for (const sheet of sheets) {
    if (sheet.rows.length === 0) continue;
    const { headerStartIndex, dataStartIndex, mapping } = findHeaderRow(sheet.rows);

    if (headerStartIndex >= 0 && (mapping.classCode !== undefined || mapping.courseCode !== undefined)) {
      recognizedSheets++;
      if (mapping.classCode !== undefined) anyClassCol = true;
      if (mapping.courseCode !== undefined) anyCourseCol = true;

      for (let r = dataStartIndex; r < sheet.rows.length; r++) {
        const row = sheet.rows[r];
        if (isFooterOrSignatureRow(row)) continue;
        rowsScanned++;

        const classRaw =
          mapping.classCode !== undefined ? (row[mapping.classCode] ?? "").trim() : "";
        const courseRaw =
          mapping.courseCode !== undefined ? (row[mapping.courseCode] ?? "").trim() : "";
        const nameRaw = mapping.name !== undefined ? (row[mapping.name] ?? "").trim() : "";

        if (
          (classRaw && matchHeaderField(classRaw) === "classCode") ||
          (courseRaw && matchHeaderField(courseRaw) === "courseCode")
        ) {
          continue;
        }

        const normClass = formatClassCodeDisplay(classRaw);
        const normCourse = courseRaw ? formatCourseCodeDisplay(courseRaw) : "";
        if (!normClass && !normCourse) continue;

        const dedupKey = `${normClass}::${normCourse}`;
        if (seen.has(dedupKey)) continue;
        seen.add(dedupKey);

        items.push({
          classCode: normClass || undefined,
          courseCode: normCourse || undefined,
          name: nameRaw ? nameRaw.slice(0, 120) : undefined,
          sourceLabel: `${sheet.name} · Dòng ${r + 1}`,
        });
      }
    }
  }

  if (recognizedSheets === 0 || items.length === 0) {
    return {
      ok: false,
      items: [],
      invalidRows,
      needsAi: true,
      aiReason:
        "Không tìm thấy cột Mã lớp học phần chuẩn trong tệp danh sách lớp. Có thể dùng Gemini AI để trích xuất.",
      fileKind,
      sheetsScanned: sheets.length,
      rowsScanned,
      hasClassCodeColumn: anyClassCol,
      hasCourseCodeColumn: anyCourseCol,
      sanitizedPreviewForAi: buildSanitizedTablePreview(sheets),
    };
  }

  return {
    ok: true,
    items,
    invalidRows,
    needsAi: false,
    fileKind,
    sheetsScanned: sheets.length,
    rowsScanned,
    hasClassCodeColumn: anyClassCol,
    hasCourseCodeColumn: anyCourseCol,
  };
}

/**
 * Parse manually typed or pasted enrolled CLASS CODES (Primary Key).
 * Preserves full suffixes and distinguishing characters!
 * Supported formats:
 * - "149201, 145001, 251IT3080-01" (single token -> classCode!)
 * - "IT3080-01 | IT3080 | Mạng máy tính"
 * - "149201 | Mạng máy tính"
 * - "IT3080 (149201)" or "IT3080 - 149201"
 */
export function parseManualCoursesText(rawText: string): RawCourseRow[] {
  const items: RawCourseRow[] = [];
  const seen = new Set<string>();
  const lines = rawText
    .split(/[\r\n;]+/)
    .flatMap((line) =>
      line.includes(",") && !line.includes("|") && !line.includes("\t") ? line.split(",") : [line]
    )
    .map((s) => s.trim())
    .filter(Boolean);

  for (const line of lines) {
    let classCode = "";
    let courseCode: string | undefined;
    let name: string | undefined;

    if (line.includes("|") || line.includes("\t")) {
      const parts = line
        .split(/[|\t]/)
        .map((p) => p.trim())
        .filter(Boolean);
      classCode = parts[0] ?? "";
      if (parts.length === 2) {
        if (/\s/.test(parts[1])) name = parts[1];
        else courseCode = parts[1];
      } else if (parts.length >= 3) {
        courseCode = parts[1];
        name = parts[2];
      }
    } else {
      const parenMatch = line.match(/^([A-Za-z0-9._-]{2,24})\s*\(([^)]+)\)(?:\s*[-–:]\s*(.+))?$/);
      if (parenMatch) {
        courseCode = parenMatch[1];
        classCode = parenMatch[2].trim();
        name = parenMatch[3]?.trim();
      } else {
        const sepParts = line
          .split(/\s+[-–:]\s+/)
          .map((p) => p.trim())
          .filter(Boolean);
        if (sepParts.length >= 2) {
          // If second part has NO spaces (looks like a class code, e.g. "IT3080 - 149201")
          if (sepParts.length === 2 && !/\s/.test(sepParts[1]) && sepParts[1].length <= 24) {
            courseCode = sepParts[0];
            classCode = sepParts[1];
          } else if (sepParts.length === 2) {
            classCode = sepParts[0];
            name = sepParts[1];
          } else {
            classCode = sepParts[0];
            courseCode = !/\s/.test(sepParts[1]) ? sepParts[1] : undefined;
            name = !/\s/.test(sepParts[1]) ? sepParts[2] : sepParts[1];
          }
        } else {
          // Single token or space-separated (first token is ALWAYS classCode!)
          const tokens = line.split(/\s+/);
          classCode = tokens[0] ?? "";
          if (tokens.length > 1) {
            name = tokens.slice(1).join(" ");
          }
        }
      }
    }

    const normClass = formatClassCodeDisplay(classCode);
    const normCourse = courseCode ? formatCourseCodeDisplay(courseCode) : undefined;
    if (!normClass || normClass.length < 2) continue;

    const dedup = `${normClass}::${normCourse ?? ""}`;
    if (seen.has(dedup)) continue;
    seen.add(dedup);
    items.push({
      classCode: normClass,
      courseCode: normCourse,
      name: name?.slice(0, 120),
      sourceLabel: "Nhập tay",
    });
  }

  return items;
}

export function parseDocumentDeterministic<T extends "schedule" | "courses">(
  kind: T,
  filename: string,
  mimeType: string,
  buffer: Buffer
): DocumentParseResult<T extends "schedule" ? RawScheduleRow : RawCourseRow> {
  const fileKind = detectFileKind(filename, mimeType, buffer);

  if (buffer.length === 0) {
    return {
      ok: false,
      items: [],
      invalidRows: [{ rowNumber: 0, reason: "Tệp trống (0 byte)." }],
      needsAi: false,
      fileKind,
      sheetsScanned: 0,
      rowsScanned: 0,
    };
  }

  if (fileKind === "pdf" || fileKind === "image") {
    return {
      ok: false,
      items: [],
      invalidRows: [],
      needsAi: true,
      aiReason:
        fileKind === "pdf"
          ? "Tệp PDF cần Gemini AI để đọc bảng biểu và trích xuất mã lớp / lịch thi."
          : "Ảnh chụp cần Gemini AI để nhận diện mã lớp / lịch thi.",
      fileKind,
      sheetsScanned: 0,
      rowsScanned: 0,
    };
  }

  let sheets: ParsedSheet[] = [];
  try {
    if (fileKind === "xlsx") {
      sheets = parseXlsxSheets(buffer);
    } else if (fileKind === "csv") {
      const text = buffer.toString("utf8");
      sheets = [{ name: filename, rows: parseCsvMatrix(text) }];
    } else if (fileKind === "xls") {
      const headText = buffer.subarray(0, 4096).toString("utf8");
      if (/<(?:table|html|workbook|worksheet|\?xml)/i.test(headText)) {
        sheets = parseHtmlOrXmlXls(buffer.toString("utf8"));
      } else {
        return {
          ok: false,
          items: [],
          invalidRows: [],
          needsAi: true,
          aiReason:
            "Tệp .xls nhị phân cũ (BIFF8). Khuyến nghị lưu sang .xlsx/.csv để đọc nội bộ nhanh, hoặc dùng Gemini AI.",
          fileKind: "xls",
          sheetsScanned: 0,
          rowsScanned: 0,
        };
      }
    } else {
      return {
        ok: false,
        items: [],
        invalidRows: [{ rowNumber: 0, reason: "Định dạng tệp không được hỗ trợ." }],
        needsAi: false,
        fileKind: "unknown",
        sheetsScanned: 0,
        rowsScanned: 0,
      };
    }
  } catch (err) {
    return {
      ok: false,
      items: [],
      invalidRows: [
        {
          rowNumber: 0,
          reason: err instanceof Error ? err.message : "Không thể đọc cấu trúc tệp.",
        },
      ],
      needsAi: false,
      fileKind,
      sheetsScanned: 0,
      rowsScanned: 0,
    };
  }

  if (kind === "schedule") {
    return extractScheduleFromSheets(sheets, fileKind) as DocumentParseResult<
      T extends "schedule" ? RawScheduleRow : RawCourseRow
    >;
  }
  return extractCoursesFromSheets(sheets, fileKind) as DocumentParseResult<
    T extends "schedule" ? RawScheduleRow : RawCourseRow
  >;
}

import { inflateRawSync } from "node:zlib";

export interface RawScheduleRow {
  courseCode?: string;
  name?: string;
  classCode?: string;
  date?: string; // Normalized YYYY-MM-DD when valid
  rawDate?: string;
  examTime?: string;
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
  courseCode: string;
  name?: string;
  classCode?: string;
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
  hasCourseCodeColumn?: boolean;
  sanitizedPreviewForAi?: string;
}

export const MAX_UPLOAD_BYTES = 4 * 1024 * 1024; // 4 MB per file (safe under Vercel 4.5MB limit)
const MAX_ZIP_ENTRIES = 60;
const MAX_ZIP_UNCOMPRESSED_BYTES = 20 * 1024 * 1024;
const MAX_SHEETS = 25;
const MAX_ROWS_PER_SHEET = 2500;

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

export function normalizeCourseCode(raw?: string | null): string {
  if (!raw) return "";
  return raw
    .trim()
    .toUpperCase()
    .replace(/[\s_.\-/]+/g, "")
    .slice(0, 32);
}

export function normalizeClassCode(raw?: string | null): string {
  if (!raw) return "";
  return raw.normalize("NFKC").replace(/[\s\u200B-\u200D\uFEFF]/gu, "").toUpperCase();
}

// A bare subject (IT001), row number or MSSV cannot identify a section.
export function isClassCode(value: string): boolean {
  return value.length <= 64 &&
    /^(?:[A-Z]+[0-9]+[A-Z0-9]*[._/-][A-Z0-9]+|[A-Z]+[0-9]+[A-Z]+[0-9]+)(?:[._/-][A-Z0-9]+)*$/.test(value);
}

export function formatCourseCodeDisplay(raw?: string | null): string {
  if (!raw) return "";
  return raw.trim().toUpperCase().replace(/\s+/g, " ").slice(0, 32);
}

/**
 * Strip personal identifying information (student IDs, emails, phone numbers, CCCD)
 * before sending any text snippet to an external AI service.
 */
export function stripPiiFromText(text: string): string {
  return text
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "[EMAIL]")
    .replace(/(?:\+?84|0)(?:[\s.-]?\d){8,10}\b/g, "[PHONE]")
    .replace(/\b(?:mssv|ma sv|student id|cccd|cmnd)\s*[:#-]?\s*[A-Z0-9-]{5,15}\b/gi, "[ID]")
    .replace(/\b\d{8,12}\b/g, "[ID]");
}

const PII_HEADER_TOKENS = [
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

function isPiiHeader(header: string): boolean {
  const f = foldVi(header);
  return PII_HEADER_TOKENS.some((tok) => f === tok || f.includes(tok));
}

export function detectFileKind(
  filename: string,
  mimeType: string,
  buffer: Buffer
): "xlsx" | "xls" | "csv" | "pdf" | "image" | "unknown" {
  const lower = filename.toLowerCase();
  const mime = mimeType.toLowerCase();

  // Magic bytes check first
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
  const isZipMagic = buffer.length >= 4 && buffer[0] === 0x50 && buffer[1] === 0x4b && (buffer[2] === 0x03 || buffer[2] === 0x05);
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
  if (whole < 20000 || whole > 90000) return null; // roughly 1954..2146
  // Excel 1900 system: serial 1 = 1900-01-01, with bogus leap day 1900-02-29 (serial 60)
  const epochMs = is1904 ? Date.UTC(1904, 0, 1) : Date.UTC(1899, 11, 30);
  const adjustedDays = !is1904 && whole < 60 ? whole + 1 : whole;
  const dt = new Date(epochMs + adjustedDays * 86400000);
  return buildValidIsoDate(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
}

/**
 * Parse Vietnamese & international date strings without confusing day/month.
 * Supports:
 * - YYYY-MM-DD, YYYY/MM/DD
 * - DD/MM/YYYY, DD-MM-YYYY, DD.MM.YYYY (Vietnamese standard)
 * - DD/MM/YY (2000+YY)
 * - "Ngày DD tháng MM năm YYYY"
 * - Excel serial numbers (when passed as string or number)
 */
export function parseFlexibleDate(
  raw: string | number | null | undefined,
  opts?: { isExcelDateCell?: boolean; is1904?: boolean }
): { iso: string | null; extractedTime?: string } {
  if (raw === null || raw === undefined) return { iso: null };

  if (typeof raw === "number") {
    return { iso: excelSerialToIsoDate(raw, opts?.is1904) };
  }

  const trimmed = String(raw).trim();
  if (!trimmed) return { iso: null };

  // Extract optional time if bundled inside date cell (e.g., "15/06/2026 07:30")
  let extractedTime: string | undefined;
  const timeMatch = trimmed.match(/\b(\d{1,2}[:hH]\d{2}(?:\s*-\s*\d{1,2}[:hH]\d{2})?)\b/);
  if (timeMatch) {
    extractedTime = timeMatch[1].replace(/[hH]/g, ":");
  }

  // Pure numeric Excel serial string
  if (/^\d{5}(?:\.\d+)?$/.test(trimmed)) {
    const num = Number(trimmed);
    const iso = excelSerialToIsoDate(num, opts?.is1904);
    if (iso) return { iso, extractedTime };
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

  // DD/MM/YYYY or DD-MM-YYYY or DD.MM.YYYY (Vietnamese standard — never swap day/month!)
  const dmyMatch = trimmed.match(/\b(\d{1,2})[-/.](\d{1,2})[-/.](20\d{2}|\d{2})\b/);
  if (dmyMatch) {
    const day = Number(dmyMatch[1]);
    const month = Number(dmyMatch[2]);
    let year = Number(dmyMatch[3]);
    if (year < 100) year += 2000;
    const iso = buildValidIsoDate(year, month, day);
    return { iso, extractedTime };
  }

  // Fallback for Excel date cell with pure number
  if (opts?.isExcelDateCell && /^\d+(\.\d+)?$/.test(trimmed)) {
    return { iso: excelSerialToIsoDate(Number(trimmed), opts.is1904), extractedTime };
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
  // Locate End of Central Directory (EOCD) signature 0x06054b50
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
      if (compSize !== uncompSize) throw new Error("Sai kích thước XLSX.");
      content = Buffer.from(compressed);
    } else if (method === 8) {
      content = inflateRawSync(compressed, { maxOutputLength: Math.max(1, uncompSize) });
    } else {
      continue;
    }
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
    // Strip quoted literal text from format code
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

  // Map relationship ID -> target worksheet path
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

    const cellRe = /<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g;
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
            // Numeric value: convert if styled as Excel date
            const num = Number(rawVal);
            if (Number.isFinite(num) && dateStyles.has(styleIdx)) {
              const iso = excelSerialToIsoDate(num, is1904);
              value = iso ? iso + (num % 1 ? " " + excelTime(num % 1) : "") : rawVal;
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

    // Resolve <mergeCells>: copy top-left cell value across merged region
    const mergeRe = /<mergeCell\b[^>]*ref="([A-Z]+\d+):([A-Z]+\d+)"[^>]*\/?>/gi;
    let mm: RegExpExecArray | null;
    while ((mm = mergeRe.exec(sheetXml)) !== null) {
      const start = parseCellRef(mm[1]);
      const end = parseCellRef(mm[2]);
      if (!start || !end || end.col > 80) continue;
      const topVal = grid.get(start.row)?.get(start.col);
      if (!topVal) continue;
      // Only propagate bounded merges (avoid huge title banner merges > 20 rows)
      if (end.row - start.row > 20 || end.col - start.col > 15) continue;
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

/**
 * Parse HTML table or SpreadsheetML XML disguised as .xls (very common in VN university portals).
 */
export function parseHtmlOrXmlXls(text: string): ParsedSheet[] {
  const sheets: ParsedSheet[] = [];

  // SpreadsheetML (<Worksheet ss:Name="...">)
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

  // HTML <table>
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
 * HEADER DETECTION & STRUCTURED ROW EXTRACTION
 * ============================================================================ */

type ScheduleField =
  | "courseCode"
  | "name"
  | "classCode"
  | "date"
  | "shift"
  | "examTime"
  | "room"
  | "examFormat"
  | "note";

const SCHEDULE_HEADER_PATTERNS: Record<ScheduleField, string[]> = {
  courseCode: [
    "ma mon",
    "ma mon hoc",
    "ma hp",
    "ma hoc phan",
    "ma mh",
    "course code",
    "subject code",
    "course id",
    "subject id",
    "code",
  ],
  name: [
    "ten",
    "ten mh",
    "ten mon thi",
    "ten mon",
    "ten mon hoc",
    "ten hp",
    "ten hoc phan",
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
    "exam",
  ],
  classCode: [
    "ma lop",
    "ma lop hp",
    "lop hp",
    "lop hoc phan",
    "lop",
    "ma lop hoc phan",
    "ma lhp",
    "ma lop hp ly thuyet",
    "ma lop hoc",
    "ma lop hoc phan lhp",
    "malophocphan",
    "malophp",
    "ma lop thi",
    "lop thi",
    "ma lop mh",
    "malop",
    "class code",
    "class id",
    "class",
    "section",
    "section code",
  ],
  date: [
    "ngay thi",
    "ngay",
    "han nop",
    "han",
    "thoi gian thi",
    "ngay dien ra",
    "exam date",
    "date",
    "deadline",
    "due date",
  ],
  shift: ["ca", "ca thi", "kip thi", "buoi thi"],
  examTime: [
    "gio thi",
    "gio",

    "khung gio",
    "tiet",
    "gio bat dau",
    "exam time",
    "time",
    "start time",
    "session",
    "slot",
  ],
  room: [
    "phong thi",
    "phong",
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
  if (!f || f.length > 48) return null;
  if (isPiiHeader(cell)) return null;

  // Exact match first (prevents "ma lop" matching "ma")
  for (const field of Object.keys(SCHEDULE_HEADER_PATTERNS) as ScheduleField[]) {
    if (SCHEDULE_HEADER_PATTERNS[field].includes(f)) return field;
  }
  // Substring match with priority order (courseCode & classCode before name)
  const priority: ScheduleField[] = [
    "classCode",
    "courseCode",
    "shift",
    "date",
    "examTime",
    "room",
    "examFormat",
    "note",
    "name",
  ];
  for (const field of priority) {
    for (const pat of SCHEDULE_HEADER_PATTERNS[field]) {
      if (pat.length >= 4 && (" " + f + " ").includes(" " + pat + " ")) return field;
    }
  }
  return null;
}

function findHeaderRow(rows: string[][]): {
  headerIndex: number;
  mapping: Partial<Record<ScheduleField, number>>;
  score: number;
} {
  let best = { headerIndex: -1, mapping: {} as Partial<Record<ScheduleField, number>>, score: 0 };
  const limit = Math.min(rows.length, 40);
  for (let r = 0; r < limit; r++) {
    const mapping: Partial<Record<ScheduleField, number>> = {};
    let score = 0;
    for (let c = 0; c < rows[r].length; c++) {
      const field = matchHeaderField(rows[r][c]);
      if (field === "classCode" && mapping.classCode !== undefined &&
          /^ma ?lop/.test(foldVi(rows[r][c])) && !/^ma ?lop/.test(foldVi(rows[r][mapping.classCode]))) {
        mapping.classCode = c;
      }
      if (field && mapping[field] === undefined) {
        mapping[field] = c;
        score += field === "courseCode" || field === "date" || field === "name" ? 2 : 1;
      }
    }
    // A second header line may supply subcolumns under a merged heading.
    if (score && rows[r + 1] && !rows[r + 1].some(v => /\d/.test(v))) {
      rows[r + 1].forEach((v, c) => {
        const field = matchHeaderField(v) || matchHeaderField([rows[r][c], v].join(" "));
        if (field && mapping[field] === undefined && !Object.values(mapping).includes(c)) {
          mapping[field] = c;
          score++;
        }
      });
    }
    if (score > best.score) {
      best = { headerIndex: r, mapping, score };
    }
  }
  return best;
}

function buildSanitizedTablePreview(sheets: ParsedSheet[]): string {
  const lines: string[] = [];
  for (const sheet of sheets.slice(0, 5)) {
    lines.push(`=== Sheet ===`);
    const piiCols = new Set<number>();
    if (sheet.rows.length > 0) {
      for (let r = 0; r < Math.min(40, sheet.rows.length); r++) {
        sheet.rows[r].forEach((cell, idx) => {
          if (isPiiHeader(cell)) piiCols.add(idx);
        });
      }
    }
    for (const row of sheet.rows.slice(0, 80)) {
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

function excelTime(fraction: number) {
  return new Date(Math.round(fraction * 1440) * 60000).toISOString().slice(11, 16);
}

function isFooter(row: string[]) {
  return /^(?:tong cong|noi nhan|nguoi lap|ky ten|truong phong|hieu truong|kt hieu truong|phong dao tao|tp hcm ngay|thanh pho ho chi minh ngay)(?: |$)/.test(foldVi(row.find(v => v.trim()) ?? ""));
}

export function extractScheduleFromSheets(
  sheets: ParsedSheet[],
  fileKind: "xlsx" | "xls" | "csv"
): DocumentParseResult<RawScheduleRow> {
  const items: RawScheduleRow[] = [];
  const invalidRows: DocumentParseResult<RawScheduleRow>["invalidRows"] = [];
  let rowsScanned = 0;
  let anyCourseCodeCol = false;
  let recognizedSheets = 0;

  for (const sheet of sheets) {
    if (sheet.rows.length === 0) continue;
    const { headerIndex, mapping, score } = findHeaderRow(sheet.rows);
    if (headerIndex < 0 || score < 3 || (mapping.date === undefined && mapping.name === undefined)) {
      continue;
    }
    recognizedSheets++;
    const hasCodeCol = mapping.courseCode !== undefined || mapping.classCode !== undefined;
    const eventTable = mapping.name !== undefined &&
      /^(?:ten su kien|su kien|event|event name)$/.test(foldVi(sheet.rows[headerIndex][mapping.name]));
    const examTable = ((hasCodeCol || mapping.shift !== undefined) && !eventTable) ||
      sheet.rows.slice(0, headerIndex + 1).some(row => row.some(v => /\b(thi|mon hoc|hoc phan|ten mon|ten mh|exam)\b/.test(foldVi(v))));
    if (hasCodeCol) anyCourseCodeCol = true;

    for (let r = headerIndex + 1; r < sheet.rows.length; r++) {
      const row = sheet.rows[r];
      if (isFooter(row)) break;
      if (!row.some((c) => c.trim().length > 0)) continue;
      rowsScanned++;

      const courseCodeRaw =
        mapping.courseCode !== undefined ? (row[mapping.courseCode] ?? "").trim() : "";
      const nameRaw = mapping.name !== undefined ? (row[mapping.name] ?? "").trim() : "";
      const classCodeRaw =
        mapping.classCode !== undefined ? (row[mapping.classCode] ?? "").trim() : "";
      const dateRaw = mapping.date !== undefined ? (row[mapping.date] ?? "").trim() : "";
      const timeRaw = mapping.examTime !== undefined ? (row[mapping.examTime] ?? "").trim() : "";
      const roomRaw = mapping.room !== undefined ? (row[mapping.room] ?? "").trim() : "";
      const formatRaw =
        mapping.examFormat !== undefined ? (row[mapping.examFormat] ?? "").trim() : "";
      const noteRaw = mapping.note !== undefined ? (row[mapping.note] ?? "").trim() : "";

      // Skip repeated header rows inside merged/paginated sheets
      if (
        (courseCodeRaw && matchHeaderField(courseCodeRaw) === "courseCode") ||
        (dateRaw && matchHeaderField(dateRaw) === "date")
      ) {
        continue;
      }

      // Skip summary/footer rows with no date & no course code
      if (!courseCodeRaw && !classCodeRaw && !dateRaw) continue;

      const parsedDate = parseFlexibleDate(dateRaw);
      const shift = mapping.shift === undefined ? "" : row[mapping.shift]?.trim();
      const clock = /^0[.,]\d+$/.test(timeRaw) ? excelTime(Number(timeRaw.replace(",", "."))) : timeRaw;
      const examTime = [clock || parsedDate.extractedTime, shift && (/^ca/i.test(shift) ? shift : "Ca " + shift)].filter(Boolean).join(" · ");
      const classCode = normalizeClassCode(classCodeRaw || (mapping.classCode === undefined &&
        isClassCode(normalizeClassCode(courseCodeRaw)) ? courseCodeRaw : ""));

      if (!parsedDate.iso) {
        // Only record as invalid row if it actually looks like a data row (has name or code or non-empty date)
        if (dateRaw || courseCodeRaw || classCodeRaw) {
          invalidRows.push({
            rowNumber: r + 1,
            sheetName: sheet.name,
            reason: dateRaw
              ? `Ngày không hợp lệ: "${dateRaw}"`
              : "Thiếu ngày thi / ngày sự kiện",
            rawText: [courseCodeRaw, nameRaw, dateRaw].filter(Boolean).join(" — "),
          });
        }
        continue;
      }

      const displayName = nameRaw || (courseCodeRaw ? `Thi môn ${formatCourseCodeDisplay(courseCodeRaw)}` : "");
      if (!displayName) {
        invalidRows.push({
          rowNumber: r + 1,
          sheetName: sheet.name,
          reason: "Thiếu tên môn học / tên sự kiện",
          rawText: dateRaw,
        });
        continue;
      }

      const embeddedCode = nameRaw.split(/[\s,;()]+/).some(v =>
        isClassCode(normalizeClassCode(v)) || /^[A-Z]{2,6}\d{3,5}$/i.test(v));
      const missingCodeInExamTable = !isClassCode(classCode) &&
        (examTable || embeddedCode || !!courseCodeRaw || !!classCodeRaw || !!formatRaw || !!shift || /\b(thi|exam)\b/.test(foldVi(nameRaw)));

      items.push({
        courseCode: courseCodeRaw ? formatCourseCodeDisplay(courseCodeRaw) : undefined,
        name: displayName.slice(0, 120),
        classCode: classCode || undefined,
        date: parsedDate.iso,
        rawDate: dateRaw,
        examTime: examTime?.slice(0, 40),
        room: roomRaw ? roomRaw.slice(0, 40) : undefined,
        examFormat: formatRaw ? formatRaw.slice(0, 40) : undefined,
        note: noteRaw ? stripPiiFromText(noteRaw).slice(0, 140) : undefined,
        kind: classCode || missingCodeInExamTable ? "exam" : "event",
        needsConfirmation: missingCodeInExamTable || !nameRaw,
        confirmReason: !nameRaw ? "Thiếu tên môn. Hãy kiểm tra trước khi lưu." : missingCodeInExamTable
          ? "Cần xác nhận mã lớp học phần chưa rõ"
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
        "Không nhận diện được cấu trúc cột lịch thi chuẩn trong tệp bảng tính. Cần Gemini AI hỗ trợ đọc cấu trúc phức tạp.",
      fileKind,
      sheetsScanned: sheets.length,
      rowsScanned,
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
    hasCourseCodeColumn: anyCourseCodeCol,
  };
}

export function extractCoursesFromSheets(
  sheets: ParsedSheet[],
  fileKind: "xlsx" | "xls" | "csv"
): DocumentParseResult<RawCourseRow> {
  const items: RawCourseRow[] = [];
  const invalidRows: DocumentParseResult<RawCourseRow>["invalidRows"] = [];
  const seen = new Set<string>();
  let rowsScanned = 0;
  let recognizedSheets = 0;

  for (const sheet of sheets) {
    if (sheet.rows.length === 0) continue;
    const { headerIndex, mapping } = findHeaderRow(sheet.rows);

    const column = mapping.classCode ?? mapping.courseCode;
    const start = column === undefined ? 0 : headerIndex + 1;
    if (column !== undefined) recognizedSheets++;
    for (const row of sheet.rows.slice(start)) {
      if (isFooter(row)) break;
      rowsScanned++;
      const cells = column === undefined ? row : [row[column] || ""];
      for (const cell of cells) {
        const classCode = normalizeClassCode(cell);
        if (!isClassCode(classCode) || seen.has(classCode)) continue;
        seen.add(classCode);
        const code = mapping.courseCode === undefined ? "" : row[mapping.courseCode];
        items.push({ classCode, courseCode: code ? formatCourseCodeDisplay(code) : "" });
      }
    }
  }

  if (items.length === 0) {
    return {
      ok: false,
      items: [],
      invalidRows,
      needsAi: recognizedSheets === 0,
      aiReason: "Chưa đọc được mã lớp. Hãy nhập mã lớp thủ công.",
      fileKind,
      sheetsScanned: sheets.length,
      rowsScanned,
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
  };
}

export function parseManualCoursesText(rawText: string): RawCourseRow[] {
  const rows = parseCsvMatrix(rawText);
  if (findHeaderRow(rows).mapping.classCode !== undefined) {
    return extractCoursesFromSheets([{ name: "B", rows }], "csv").items;
  }
  const codes = rawText.normalize("NFKC").replace(/[^\S\r\n]*([.\/_])[^\S\r\n]*/g, "$1")
    .split(/[\s,;|()]+/).map(normalizeClassCode).filter(isClassCode);
  return [...new Set(codes)].map(classCode => ({ courseCode: "", classCode }));
}

// Headerless clipboard lines: classify only unambiguous class/name/date
// or named public events. Other prose goes through the existing review path.
function clipboardSchedule(rows: string[][]): string[][] | undefined {
  const result: string[][] = [["Mã lớp", "Tên sự kiện", "Ngày", "Giờ", "Ca", "Phòng"]];
  for (const cells of rows) {
    if (isFooter(cells)) break;
    const line = cells.join(" ").normalize("NFKC").trim();
    const date = line.match(/\b(?:\d{1,2}[./-]\d{1,2}[./-]20\d{2}|20\d{2}-\d{2}-\d{2})\b/);
    if (!date || line.length > 400) return;
    const time = line.match(/\b\d{1,2}[:hH]\d{2}\b/);
    const shift = line.match(/\bca\s*\d+\b/i);
    const room = line.match(/\b(?:phòng|phong|room)\s*:?\s*([\w.-]+)/i);
    const tokens = line.replace(date[0], " ").replace(time?.[0] || "", " ")
      .replace(shift?.[0] || "", " ").replace(room?.[0] || "", " ").trim().split(/[\s|;]+/);
    const codes = tokens.filter(v => isClassCode(normalizeClassCode(v)));
    const name = tokens.filter(v => !codes.includes(v)).join(" ").replace(/^[-– ]+|[-– ]+$/g, "");
    if (!name || codes.length > 1 || /\b\d{8,}\b/.test(name)) return;
    if (!codes.length && !/^(hoi thao|seminar|nghi le|su kien|workshop|hoi nghi|le khai giang)\b/.test(foldVi(name))) return;
    result.push([codes[0] || "", name, date[0], time?.[0] || "", shift?.[0] || "", room?.[1] || ""]);
  }
  return result.length > 1 ? result : undefined;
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
          ? "Tệp PDF cần Gemini AI để đọc bảng biểu và trích xuất lịch."
          : "Ảnh chụp lịch cần Gemini AI để nhận diện văn bản và bảng biểu.",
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
      const rows = parseCsvMatrix(text);
      const plain = kind === "schedule" && findHeaderRow(rows).score < 3 ? clipboardSchedule(rows) : undefined;
      sheets = [{ name: filename, rows: plain ?? rows }];
    } else if (fileKind === "xls") {
      // Check if HTML or SpreadsheetML disguised as .xls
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

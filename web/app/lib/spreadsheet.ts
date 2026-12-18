// Reads any client's Excel or CSV file and maps its columns to e-Bupot fields.
// Everything here runs in the browser.
import * as XLSX from "xlsx";
import { FORMS, type Kind, type Row } from "./ebupot";

type Cell = { value: string | number; id: string; damaged: boolean };
export type Sheet = { name: string; rows: Map<number, Map<number, Cell>>; merges: XLSX.Range[]; width: number };
export type Source = { type: "column"; column: number } | { type: "fixed"; value: string } | { type: "empty" };
export type Mapping = Record<string, Source>;

const ID_FIELDS = ["npwp_penerima", "id_tku_penerima", "id_tku_pemotong"];
// The only typed value we remember. Anything else (ID TKU, tax code, rate, dates) could belong
// to one client and be wrong for the next client whose file has the same columns.
const REMEMBERED_VALUES = ["jenis_dokumen"];
const safeToRemember = (mapping: Mapping): Mapping =>
  Object.fromEntries(
    Object.entries(mapping).filter(([field, s]) => s.type === "column" || (s.type === "fixed" && REMEMBERED_VALUES.includes(field)))
  );

export const fieldsOf = (kind: Kind) => [...FORMS[kind].required, ...FORMS[kind].optional];

// ── Reading ──

function readCell(cell: XLSX.CellObject): Cell {
  if (cell.t === "n") {
    const format = String(cell.z || "");
    const number = Number(cell.v);
    if (XLSX.SSF.is_date(format)) {
      const iso = XLSX.SSF.format("yyyy-mm-dd", number);
      return { value: iso, id: iso, damaged: false };
    }
    // A format such as 00.000.000.0-000.000 shows leading zeros that the number itself lacks
    const shown = String(cell.w ?? "").replace(/[\s.-]/g, "");
    const id = /^\d{15,16}$/.test(shown) && Number(shown) === number ? shown : String(number);
    const value = format.includes("%") ? Number((number * 100).toFixed(6)) : number;
    // Excel keeps 15 digits of a number, so a longer NPWP has already been changed
    return { value, id, damaged: number >= 1e15 };
  }
  const text = cell.t === "e" ? String(cell.w ?? "#ERROR") : String(cell.v).replace(/\s+/g, " ").trim();
  return { value: text, id: text, damaged: false };
}

export async function readWorkbook(file: File): Promise<Sheet[]> {
  let book: XLSX.WorkBook;
  try {
    // raw keeps CSV values as text instead of turning long NPWPs into numbers
    book = XLSX.read(await file.arrayBuffer(), { type: "array", raw: true, cellNF: true });
  } catch {
    throw new Error("File tidak bisa dibaca. Pastikan file Excel atau CSV, dan tidak memakai password.");
  }
  const sheets = book.SheetNames.map((name) => {
    const source = book.Sheets[name] ?? {};
    const rows: Sheet["rows"] = new Map();
    let width = 0;
    for (const key of Object.keys(source)) {
      const cell = source[key] as XLSX.CellObject;
      if (key.startsWith("!") || cell.v === undefined || cell.v === null || cell.v === "") continue;
      const { r, c } = XLSX.utils.decode_cell(key);
      const read = readCell(cell);
      if (read.value === "") continue;
      if (!rows.has(r)) rows.set(r, new Map());
      rows.get(r)!.set(c, read);
      width = Math.max(width, c + 1);
    }
    return { name, rows: new Map([...rows].sort((a, b) => a[0] - b[0])), merges: source["!merges"] ?? [], width };
  }).filter((sheet) => sheet.rows.size > 0);
  if (!sheets.length) throw new Error("File kosong.");
  return sheets;
}

// ── Finding the header and guessing columns ──

const normalize = (text: string) => text.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

// Most specific pattern first; `not` rules out lookalikes
const PATTERNS: Record<string, { match: RegExp[]; not?: RegExp }> = {
  npwp_penerima: {
    match: [/^npwp (nik )?penerima/, /npwp.*(vendor|supplier|rekanan|lawan|penerima|pihak)/, /^((no|nomor) )?(npwp nik|nik npwp|npwp)$/, /npwp/, /^((no|nomor) )?(nik|ktp)$/],
    not: /pemotong|pemungut|nama|alamat|tku/,
  },
  kode_objek_pajak: { match: [/kode objek/, /^kop$/, /kode.*(pajak|pph)/, /objek pajak/], not: /nama|faktur|map/ },
  dpp: { match: [/^dpp$/, /^dpp pph/, /dasar pe(ngenaan|motongan)/, /dpp/, /bruto/, /nilai (jasa|transaksi|tagihan|invoice)/], not: /ppn|nama/ },
  penghasilan_bruto: { match: [/penghasilan bruto/, /bruto/, /^penghasilan$/, /^(jumlah |nilai )?(honor|honorarium|upah|imbalan)$/], not: /nama|kode|id tku/ },
  tarif: { match: [/^tarif$/, /tarif.*pph/, /tarif/, /^rate$/], not: /ppn/ },
  jenis_dokumen: { match: [/(jenis|tipe) dok/] },
  nomor_dokumen: { match: [/(^| )(no|nomor) (dok|bukti)/, /dok.* (no|nomor)$/, /(no|nomor) (invoice|inv|tagihan|kontrak)/, /(invoice|tagihan) (no|nomor)$/, /(no|nomor) (seri )?faktur/, /^invoice$/], not: /tgl|tanggal|sp2d|potong/ },
  tanggal_dokumen: { match: [/(tgl|tanggal) dok/, /dok.* (tgl|tanggal)$/, /(tgl|tanggal) (invoice|inv|tagihan|faktur|kontrak)/, /(invoice|tagihan) (tgl|tanggal)$/, /^(tgl|tanggal)$/] },
  tanggal_pemotongan: { match: [/(tgl|tanggal) (pe)?(motongan|mungutan|potong|pungut)/, /(tgl|tanggal) (bukti potong|bupot)/, /(tgl|tanggal) (pem)?bayar/] },
  status_ptkp: { match: [/ptkp/] },
  deemed: { match: [/deemed/, /^norma/] },
  id_tku_penerima: { match: [/(tku|nitku).*(penerima|vendor|supplier)/] },
  id_tku_pemotong: { match: [/(tku|nitku).*(pemotong|pemungut)/] },
  fasilitas: { match: [/fasilitas/] },
  opsi_pembayaran: { match: [/opsi pembayaran/] },
  nomor_sp2d: { match: [/sp2d/] },
};

/** Column titles, including group titles that sit in merged cells above them. */
export function headersOf(sheet: Sheet, headerRow: number): string[] {
  const textAt = (r: number, c: number) => String(sheet.rows.get(r)?.get(c)?.value ?? "");
  return Array.from({ length: sheet.width }, (_, c) => {
    const merge = sheet.merges.find((m) => m.s.c <= c && c <= m.e.c && m.s.r <= headerRow && headerRow <= m.e.r);
    const own = merge ? textAt(merge.s.r, merge.s.c) : textAt(headerRow, c);
    const group = sheet.merges.find(
      (m) => m.e.r === headerRow - 1 && m.s.c <= c && c <= m.e.c && m.e.c > m.s.c && m.e.c - m.s.c + 1 <= sheet.width / 2
    );
    const title = group ? textAt(group.s.r, group.s.c) : "";
    return title && own ? `${title} ${own}` : own;
  });
}

export function guessMapping(headers: string[], kind: Kind): Mapping {
  const names = headers.map(normalize);
  const used = new Set<number>();
  const mapping: Mapping = {};
  for (const field of fieldsOf(kind)) {
    // Our own template uses the field names as titles
    let column = names.indexOf(normalize(field));
    const pattern = PATTERNS[field];
    for (const match of pattern?.match ?? []) {
      if (column >= 0) break;
      column = names.findIndex((n, i) => n && !used.has(i) && match.test(n) && !pattern.not?.test(n));
    }
    if (column >= 0) used.add(column);
    mapping[field] = column >= 0 ? { type: "column", column } : { type: "empty" };
  }
  return mapping;
}

const matched = (mapping: Mapping) => Object.values(mapping).filter((s) => s.type === "column").length;

/** The row among the first 40 whose titles match the most fields. */
export function findHeaderRow(sheet: Sheet, kind: Kind): number {
  let best = { row: sheet.rows.keys().next().value as number, score: 0 };
  for (const row of [...sheet.rows.keys()].slice(0, 40)) {
    const score = matched(guessMapping(headersOf(sheet, row), kind));
    if (score > best.score) best = { row, score };
  }
  return best.row;
}

export function bestSheet(sheets: Sheet[], kind: Kind): number {
  const scores = sheets.map((s) => matched(guessMapping(headersOf(s, findHeaderRow(s, kind)), kind)));
  return scores.indexOf(Math.max(...scores));
}

// ── Building rows ──

export type Built = { rows: Row[]; rowNumbers: number[]; skipped: number[]; damaged: { row: number; field: string }[] };

export function buildRows(sheet: Sheet, headerRow: number, mapping: Mapping, kind: Kind): Built {
  const built: Built = { rows: [], rowNumbers: [], skipped: [], damaged: [] };
  const amount = kind === "bppu" ? "dpp" : "penghasilan_bruto";
  const sourced = Object.entries(mapping).flatMap(([field, s]) => (s.type === "column" ? [[field, s.column] as const] : []));
  if (!sourced.length) return built;

  for (const [r, cells] of sheet.rows) {
    if (r <= headerRow) continue;
    const row: Row = {};
    for (const [field, source] of Object.entries(mapping)) {
      if (source.type === "fixed") row[field] = source.value.trim();
      else if (source.type === "column") {
        const cell = cells.get(source.column);
        row[field] = cell ? (ID_FIELDS.includes(field) ? cell.id : cell.value) : "";
      } else row[field] = "";
    }
    const has = (field: string) => mapping[field].type === "column" && row[field] !== "";
    const texts = [...cells.values()].map((c) => String(c.value));
    const isTotal = !has("npwp_penerima") && texts.some((t) => /^(grand |sub ?)?(total|jumlah)\b/i.test(t));
    const isNote = !has("npwp_penerima") && !has(amount);
    const isNumbering = texts.length > 2 && texts.every((t) => /^\(?\d{1,2}\)?$/.test(t));
    if (isTotal || isNote || isNumbering) {
      built.skipped.push(r + 1);
      continue;
    }
    for (const [field, column] of sourced) {
      if (ID_FIELDS.includes(field) && cells.get(column)?.damaged) built.damaged.push({ row: r + 1, field });
    }
    built.rows.push(row);
    built.rowNumbers.push(r + 1);
  }
  return built;
}

// ── Remembering layouts in this browser ──

const STORE = "pajakia_layouts";
const signature = (headers: string[], kind: Kind) => `${kind}|${headers.map(normalize).join("|")}`;

function layouts(): [string, Mapping][] {
  try {
    const saved = JSON.parse(localStorage.getItem(STORE) || "[]");
    return Array.isArray(saved) ? saved.map(([key, mapping]) => [key, safeToRemember(mapping)]) : [];
  } catch {
    return [];
  }
}

export function recallLayout(headers: string[], kind: Kind): Mapping | null {
  const saved = layouts().find(([key]) => key === signature(headers, kind))?.[1];
  return saved ? { ...guessMapping([], kind), ...saved } : null;
}

export function rememberLayout(headers: string[], kind: Kind, mapping: Mapping) {
  const key = signature(headers, kind);
  try {
    localStorage.setItem(STORE, JSON.stringify([[key, safeToRemember(mapping)], ...layouts().filter(([k]) => k !== key)].slice(0, 50)));
  } catch {
    // Private browsing or full storage: the tool still works, it just does not remember
  }
}

export function forgetLayout(headers: string[], kind: Kind) {
  try {
    localStorage.setItem(STORE, JSON.stringify(layouts().filter(([k]) => k !== signature(headers, kind))));
  } catch {}
}

// ── One uploaded file: its sheets, the chosen header row and the column mapping ──

export type Upload = { sheets: Sheet[]; sheet: number; headerRow: number; mapping: Mapping; remembered: boolean };

export const titlesOf = (upload: Upload) => headersOf(upload.sheets[upload.sheet], upload.headerRow);

/** Choose the header row and columns for a sheet, reusing a remembered layout when there is one. */
export function arrange(sheets: Sheet[], index: number, kind: Kind, headerRow = findHeaderRow(sheets[index], kind)): Upload {
  const titles = headersOf(sheets[index], headerRow);
  const saved = recallLayout(titles, kind);
  return { sheets, sheet: index, headerRow, mapping: saved ?? guessMapping(titles, kind), remembered: Boolean(saved) };
}

/** Copy a confirmed layout to another file with the same columns, without client-specific values. */
export const copyLayout = (mapping: Mapping, kind: Kind): Mapping => ({ ...guessMapping([], kind), ...safeToRemember(mapping) });

export const sameLayout = (a: Upload, b: Upload, kind: Kind) => signature(titlesOf(a), kind) === signature(titlesOf(b), kind);

/** The client's own NPWP, when a line above the table states exactly one. */
export function findOwnNpwp(upload: Upload): string {
  const found = new Set<string>();
  for (const [r, cells] of upload.sheets[upload.sheet].rows) {
    if (r >= upload.headerRow) break;
    const line = [...cells.values()];
    if (!line.some((c) => /npwp/i.test(String(c.value)))) continue;
    for (const cell of line) {
      if (cell.damaged) continue;
      for (const match of cell.id.match(/\d[\d.\s-]{13,22}\d/g) ?? []) {
        const digits = match.replace(/\D/g, "");
        if (digits.length === 15 || digits.length === 16) found.add(digits);
      }
    }
  }
  return found.size === 1 ? [...found][0] : "";
}

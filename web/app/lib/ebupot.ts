import * as XLSX from "xlsx";

const API = "/api/v1/coretax"; // proxied, see next.config.ts

export type Kind = "bppu" | "bp21";
export type Row = Record<string, string | number>;
export type Issue = {
  severity: "error" | "warning";
  code: string;
  label: string;
  fix: string;
  row: number | null;
  field: string | null;
  value: string | null;
};
export type CheckResult = {
  is_valid: boolean;
  kind: Kind | null;
  total_records: number;
  error_count: number;
  warning_count: number;
  errors: Issue[];
  warnings: Issue[];
};
export type Decoded = { matched: boolean; title: string; explanation: string; fix: string; severity: string };
export type Check = { code: string; label: string; fix: string };

const ID_COLUMNS = ["npwp_penerima", "id_tku_penerima", "id_tku_pemotong"];

export const FORMS: Record<Kind, { name: string; required: string[]; optional: string[]; sample: string[] }> = {
  bppu: {
    name: "BPPU (PPh Unifikasi)",
    required: [
      "npwp_penerima", "kode_objek_pajak", "dpp", "jenis_dokumen", "nomor_dokumen", "tanggal_dokumen", "tanggal_pemotongan",
    ],
    optional: ["tarif", "id_tku_penerima", "fasilitas", "id_tku_pemotong", "opsi_pembayaran", "nomor_sp2d"],
    sample: ["0012345678901000", "24-104-08", "10000000", "CommercialInvoice", "INV-001", "15/01/2026", "31/01/2026", "2"],
  },
  bp21: {
    name: "BP21 (PPh 21 selain pegawai tetap)",
    required: [
      "npwp_penerima", "status_ptkp", "kode_objek_pajak", "penghasilan_bruto", "tarif",
      "jenis_dokumen", "nomor_dokumen", "tanggal_dokumen", "tanggal_pemotongan",
    ],
    optional: ["deemed", "id_tku_penerima", "fasilitas", "id_tku_pemotong"],
    sample: ["0012345678901000", "TK/0", "21-100-07", "10000000", "5", "Contract", "K-001", "15/01/2026", "31/01/2026"],
  },
};

const HELP = [
  ["Kolom", "Petunjuk"],
  ["npwp_penerima", "NPWP/NIK 16 digit, atau NPWP lama 15 digit. Simpan sebagai Text."],
  ["kode_objek_pajak", "Sesuai template DJP, misalnya 24-104-08 (BPPU) atau 21-100-07 (BP21)."],
  ["tarif", "Dalam persen. Untuk BPPU boleh kosong: diisi dari referensi DJP."],
  ["deemed", "Dalam persen. Boleh kosong: diisi dari referensi DJP."],
  ["jenis_dokumen", "Announcement, CommercialInvoice, Contract, CurrentAccount, Decree, DeedOfEngagement, DeedOfGeneral, Other, OtherFacilityDoc, PaymentProof, StatementLetter, TaxInvoice, TaxRegulationDoc, TradeConfirmation"],
  ["tanggal_*", "DD/MM/YYYY atau YYYY-MM-DD."],
  ["id_tku_*", "22 digit. Boleh kosong: diisi NPWP/NIK + 000000."],
  ["fasilitas", "Boleh kosong: diisi N/A (tanpa fasilitas)."],
  ["opsi_pembayaran, nomor_sp2d", "Hanya untuk instansi pemerintah."],
];

/** Blank template whose cells are Text, so Excel keeps every NPWP digit. */
export function downloadTemplate(kind: Kind) {
  const form = FORMS[kind];
  const columns = [...form.required, ...form.optional];
  const blank = Array.from({ length: 300 }, () => columns.map(() => ""));
  const sheet = XLSX.utils.aoa_to_sheet([columns, columns.map((_, i) => form.sample[i] ?? ""), ...blank]);
  for (const key of Object.keys(sheet)) if (!key.startsWith("!")) sheet[key].z = "@";
  sheet["!cols"] = columns.map(() => ({ wch: 22 }));
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, sheet, "DATA");
  XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet(HELP), "PETUNJUK");
  XLSX.writeFile(book, `template_${kind}.xlsx`);
}

function cellValue(cell: XLSX.CellObject | undefined): string | number {
  if (!cell || cell.v === undefined || cell.v === null) return "";
  if (cell.t === "e") throw new Error("Ada sel berisi error Excel (misalnya #N/A). Perbaiki dulu, lalu upload lagi.");
  if (cell.t === "n") {
    const format = String(cell.z || "");
    if (XLSX.SSF.is_date(format)) return XLSX.SSF.format("yyyy-mm-dd", cell.v);
    if (format.includes("%")) return Number((Number(cell.v) * 100).toFixed(6));
    return Number(cell.v);
  }
  return String(cell.v).trim();
}

/** Read the first sheet. Throws a message for the user when the file cannot be used safely. */
export async function readRows(file: File, kind: Kind): Promise<Row[]> {
  // raw keeps CSV values as text instead of turning long NPWPs into numbers
  const book = XLSX.read(await file.arrayBuffer(), { type: "array", raw: true, cellNF: true });
  const sheet = book.Sheets[book.SheetNames[0]];
  if (!sheet?.["!ref"]) throw new Error("File kosong atau tidak dapat dibaca.");
  const range = XLSX.utils.decode_range(sheet["!ref"]);
  const at = (r: number, c: number) => sheet[XLSX.utils.encode_cell({ r, c })] as XLSX.CellObject | undefined;

  const columns: string[] = [];
  for (let c = range.s.c; c <= range.e.c; c++) {
    columns.push(String(at(range.s.r, c)?.v ?? "").trim().toLowerCase().replace(/\s+/g, "_"));
  }
  const missing = FORMS[kind].required.filter((name) => !columns.includes(name));
  if (missing.length) {
    throw new Error(`Kolom tidak ditemukan: ${missing.join(", ")}. Pakai template ${kind.toUpperCase()} di atas.`);
  }

  const rows: Row[] = [];
  for (let r = range.s.r + 1; r <= range.e.r; r++) {
    const row: Row = {};
    columns.forEach((name, i) => {
      if (!name) return;
      const cell = at(r, range.s.c + i);
      // Excel keeps 15 digits of a number, so a longer NPWP stored as a number is already wrong
      if (ID_COLUMNS.includes(name) && cell?.t === "n" && Number(cell.v) >= 1e15) {
        throw new Error(
          `Baris ${r + 1}, kolom ${name}: nomor disimpan sebagai angka, jadi Excel sudah mengubah digit terakhirnya. ` +
            "Format kolom sebagai Text, ketik ulang nomornya dari dokumen asli, lalu upload lagi."
        );
      }
      const value = cellValue(cell);
      row[name] = ID_COLUMNS.includes(name) ? String(value) : value;
    });
    if (Object.values(row).some((v) => v !== "")) rows.push(row);
  }
  if (!rows.length) throw new Error("Tidak ada baris data di dalam file.");
  return rows;
}

async function post<T>(path: string, body: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API}${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch {
    throw new Error("Server tidak bisa dihubungi. Periksa koneksi, lalu coba lagi.");
  }
  if (!res.ok) throw new Error(`Server gagal memproses permintaan (kode ${res.status}). Coba lagi sebentar.`);
  return res.json();
}

export const checkRows = (kind: Kind, rows: Row[], npwp: string, masa: number, tahun: number) =>
  post<CheckResult & { xml: string | null }>("/check/ebupot", {
    jenis: kind, bukti_potong: rows, pemotong_npwp: npwp, masa, tahun,
  });
export const validateXml = (xml: string) => post<CheckResult>("/validate", { xml_content: xml });
export const decodeError = (message: string) => post<Decoded>("/decode-error", { error_message: message });

export async function fetchChecks(): Promise<Check[]> {
  const res = await fetch(`${API}/known-errors`);
  if (!res.ok) throw new Error();
  return (await res.json()).errors;
}

export function downloadText(content: string, filename: string) {
  const url = URL.createObjectURL(new Blob([content], { type: "application/xml" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

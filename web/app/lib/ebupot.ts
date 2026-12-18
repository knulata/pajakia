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

export const MONTHS = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];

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

const DOCUMENTS: [string, string][] = [
  ["CommercialInvoice", "Invoice / surat tagihan"], ["TaxInvoice", "Faktur pajak"], ["Contract", "Kontrak"],
  ["PaymentProof", "Bukti pembayaran"], ["StatementLetter", "Surat pernyataan"], ["Announcement", "Pengumuman"],
  ["CurrentAccount", "Jasa giro"], ["Decree", "Surat keputusan"], ["DeedOfEngagement", "Akta perjanjian"],
  ["DeedOfGeneral", "Akta RUPS"], ["TradeConfirmation", "Trade confirmation"], ["TaxRegulationDoc", "Dokumen perpajakan"],
  ["OtherFacilityDoc", "Dokumen fasilitas lainnya"], ["Other", "Lainnya"],
];
const same = (values: string[]) => values.map((v): [string, string] => [v, v]);

export const FIELD_INFO: Record<string, { label: string; hint?: string; options?: [string, string][] }> = {
  npwp_penerima: { label: "NPWP/NIK penerima" },
  kode_objek_pajak: { label: "Kode objek pajak", hint: "Contoh: 24-104-08" },
  dpp: { label: "DPP PPh", hint: "Nilai sebelum PPN" },
  penghasilan_bruto: { label: "Penghasilan bruto" },
  tarif: { label: "Tarif PPh (%)", hint: "BPPU: kalau kosong, diisi dari referensi DJP" },
  jenis_dokumen: { label: "Jenis dokumen", options: DOCUMENTS },
  nomor_dokumen: { label: "Nomor dokumen", hint: "Misalnya nomor invoice" },
  tanggal_dokumen: { label: "Tanggal dokumen" },
  tanggal_pemotongan: { label: "Tanggal pemotongan", hint: "Format DD/MM/YYYY" },
  status_ptkp: { label: "Status PTKP", options: same(["TK/0", "TK/1", "TK/2", "TK/3", "K/0", "K/1", "K/2", "K/3"]) },
  deemed: { label: "Deemed (%)", hint: "Kalau kosong, diisi dari referensi DJP" },
  id_tku_penerima: { label: "ID TKU penerima", hint: "Kalau kosong: NPWP/NIK + 000000" },
  id_tku_pemotong: { label: "ID TKU pemotong", hint: "Kalau kosong: NPWP pemotong + 000000" },
  fasilitas: { label: "Fasilitas pajak", hint: "Kalau kosong: tanpa fasilitas. Pakai kode pada template DJP." },
  opsi_pembayaran: { label: "Opsi pembayaran", hint: "Khusus instansi pemerintah", options: same(["N/A", "Imprest", "Direct"]) },
  nomor_sp2d: { label: "Nomor SP2D", hint: "Khusus instansi pemerintah" },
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

export const downloadText = (content: string, filename: string) =>
  downloadBlob(new Blob([content], { type: "application/xml" }), filename);

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

import { useRef, useState } from "react";
import IssueList from "./IssueList";
import LayoutEditor from "./LayoutEditor";
import {
  FIELD_INFO, FORMS, MONTHS, checkRows, downloadBlob,
  type CheckResult, type Kind,
} from "../lib/ebupot";
import {
  arrange, bestSheet, buildRows, copyLayout, findOwnNpwp, readWorkbook, rememberLayout, sameLayout, titlesOf,
  type Built, type Upload,
} from "../lib/spreadsheet";
import { zipTexts } from "../lib/zip";

type Client = {
  id: number;
  file: string;
  upload: Upload | null;
  built: Built | null;
  confirmed: boolean;
  npwp: string;
  npwpFromFile: boolean;
  result: (CheckResult & { xml: string | null }) | null;
  problem: string; // unreadable file or failed request
};
type State = "unreadable" | "empty" | "columns" | "damaged" | "npwp" | "ready" | "failed" | "errors" | "done";

const MAX_FILES = 100;
const THIS_YEAR = new Date().getFullYear();
const field = "mt-1 w-full rounded-lg border border-[var(--border)] bg-white px-3 py-2 text-sm";
const primary =
  "rounded-lg bg-[var(--primary)] px-4 py-3 text-sm font-semibold text-white hover:bg-[var(--primary-dark)] disabled:cursor-not-allowed disabled:bg-gray-300";
const secondary =
  "rounded-lg border border-[var(--border)] bg-white px-3 py-2 text-sm font-semibold hover:border-[var(--primary)]";

const TONE: Record<State, string> = {
  unreadable: "text-red-800", empty: "text-red-800", damaged: "text-red-800", failed: "text-red-800", errors: "text-red-800",
  columns: "text-yellow-900", npwp: "text-yellow-900", ready: "text-[var(--primary)]", done: "text-green-800",
};

// Fictional clients, each with a different layout. The third has an empty invoice number.
const SAMPLES: [string, string][] = [
  ["PT Contoh Satu.csv", `PT CONTOH SATU
NPWP: 09.876.543.2-109.000

No;Nama Vendor;NPWP Vendor;No. Invoice;Tgl Invoice;Kode Objek Pajak;DPP;Tarif;Jenis Dokumen;Tgl Bayar
1;CV Arsitek Contoh;01.234.567.8-901.000;INV-001;15/01/2026;24-104-08;10.000.000;2%;Invoice;31/01/2026
;TOTAL;;;;;10.000.000;;;`],
  ["CV Contoh Dua.csv", `CV CONTOH DUA
NPWP;08.765.432.1-098.000
Tanggal Potong;NPWP Rekanan;Kode Objek;Nilai Jasa;Nomor Dokumen;Tanggal Dokumen;Jenis Dok
31/01/2026;02.345.678.9-012.000;24-104-06;7.500.000;K-010;05/01/2026;Kontrak`],
  ["PT Contoh Tiga.csv", `PT CONTOH TIGA
NPWP: 07.654.321.0-987.000
NPWP Supplier;Kode Objek Pajak;DPP PPh;No Invoice;Tgl Invoice;Jenis Dokumen;Tgl Pemotongan
03.456.789.0-123.000;24-104-08;4.000.000;;12/01/2026;Invoice;31/01/2026`],
];

const unmapped = (c: Client, kind: Kind) => FORMS[kind].required.some((f) => c.upload!.mapping[f].type === "empty");

function stateOf(c: Client, kind: Kind): State {
  if (!c.upload || !c.built) return "unreadable";
  if (!c.confirmed || unmapped(c, kind)) return "columns";
  if (!c.built.rows.length) return "empty";
  if (c.built.damaged.length) return "damaged";
  if (!c.npwp.trim()) return "npwp";
  if (c.problem) return "failed";
  if (!c.result) return "ready";
  return c.result.xml ? "done" : "errors";
}

function labelOf(c: Client, state: State): string {
  switch (state) {
    case "unreadable": case "failed": return c.problem;
    case "empty": return "Tidak ada bukti potong yang terbaca";
    case "columns": return "Cocokkan kolom dulu";
    case "damaged": return "Ada nomor yang rusak di Excel";
    case "npwp": return "Isi NPWP pemotong";
    case "ready": return "Siap diperiksa";
    case "errors": return wrongPeriod(c) ? "Semua tanggal di luar masa pajak. Periksa pilihan masa pajak di atas" : `${c.result!.error_count} kesalahan`;
    case "done": return c.result!.warning_count ? `XML siap, ${c.result!.warning_count} peringatan` : "XML siap";
  }
}

/** Every row falls outside the chosen month: more likely a wrong month than a client's mistake. */
const wrongPeriod = (c: Client) => {
  const rows = new Set(c.result?.errors.filter((e) => e.code === "DATE_BEFORE_PERIOD").map((e) => e.row));
  // The server lists at most 200 problems, so a long file counts when all listed rows have it
  return rows.size > 0 && rows.size === new Set(c.result!.errors.map((e) => e.row)).size && rows.size >= Math.min(c.built!.rows.length, 100);
};

/** What the client has to fix, one line per problem, using their own Excel row numbers. */
function problemLines(c: Client): string[] {
  const groups = new Map<string, number[]>();
  const add = (text: string, row: number) => groups.set(text, [...(groups.get(text) ?? []), row]);
  for (const d of c.built?.damaged ?? []) add(`${FIELD_INFO[d.field].label}: digit terakhir berubah karena disimpan sebagai angka di Excel`, d.row);
  for (const e of c.result?.errors ?? []) {
    if (!e.row) continue;
    const name = e.field ? `${FIELD_INFO[e.field]?.label ?? e.field}: ` : "";
    add(`${name}${e.label.charAt(0).toLowerCase()}${e.label.slice(1)}`, c.built!.rowNumbers[e.row - 1]);
  }
  return [...groups].map(([text, rows]) => {
    const unique = [...new Set(rows)];
    const more = unique.length > 20 ? `, dan ${unique.length - 20} baris lainnya` : "";
    return `- ${text} (baris ${unique.slice(0, 20).join(", ")}${more})`;
  });
}

function messageFor(c: Client, period: string): string {
  const lines = problemLines(c);
  if (!lines.length) return "";
  return [
    `Halo, kami sedang menyiapkan bukti potong masa ${period} dari file "${c.file}". Ada data yang perlu diperbaiki:`,
    "", ...lines, "", "Mohon diperbaiki di file Excel tersebut, lalu kirim kembali ke kami. Terima kasih.",
  ].join("\n");
}

/** One XML name per client file, safe on every computer. */
function xmlNames(clients: Client[], kind: Kind, period: string): string[] {
  const used = new Set<string>();
  return clients.map((c) => {
    const stem = c.file.replace(/\.[^.]+$/, "").normalize("NFKD").replace(/[^A-Za-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 60) || "klien";
    let name = `${stem}_${kind}_${period}`;
    for (let n = 2; used.has(name.toLowerCase()); n++) name = `${stem}_${n}_${kind}_${period}`;
    used.add(name.toLowerCase());
    return `${name}.xml`;
  });
}

export default function BatchTool() {
  const [kind, setKind] = useState<Kind>("bppu");
  const [masa, setMasa] = useState(new Date().getMonth() + 1);
  const [tahun, setTahun] = useState(THIS_YEAR);
  const [clients, setClients] = useState<Client[]>([]);
  const [openId, setOpenId] = useState<number | null>(null);
  const [busy, setBusy] = useState("");
  const [notice, setNotice] = useState("");
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const nextId = useRef(1);

  const period = `${MONTHS[masa - 1]} ${tahun}`;
  const states = clients.map((c) => stateOf(c, kind));
  const toCheck = clients.filter((_, i) => states[i] === "ready" || states[i] === "failed");
  const done = clients.filter((_, i) => states[i] === "done");
  const blocked = clients.length - toCheck.length - done.length;

  const patch = (id: number, change: Partial<Client>) => setClients((all) => all.map((c) => (c.id === id ? { ...c, ...change } : c)));
  const clearResults = () => setClients((all) => all.map((c) => (c.upload ? { ...c, result: null, problem: "" } : c)));

  function place(upload: Upload, forKind: Kind): Partial<Client> {
    const built = buildRows(upload.sheets[upload.sheet], upload.headerRow, upload.mapping, forKind);
    return { upload, built, result: null, problem: "" };
  }

  async function addFiles(files: File[], forKind = kind, replace = false) {
    const room = MAX_FILES - (replace ? 0 : clients.length);
    setNotice(files.length > room ? `Maksimal ${MAX_FILES} file sekaligus. ${files.length - room} file tidak ditambahkan.` : "");
    setBusy("Membaca file...");
    const added: Client[] = [];
    for (const file of files.slice(0, room)) {
      const client: Client = {
        id: nextId.current++, file: file.name, upload: null, built: null, confirmed: false, npwp: "", npwpFromFile: false, result: null, problem: "",
      };
      try {
        const sheets = await readWorkbook(file);
        const upload = arrange(sheets, bestSheet(sheets, forKind), forKind);
        const npwp = findOwnNpwp(upload);
        Object.assign(client, place(upload, forKind), { confirmed: upload.remembered, npwp, npwpFromFile: Boolean(npwp) });
      } catch (e) {
        client.problem = e instanceof Error ? e.message : "File tidak bisa dibaca.";
      }
      added.push(client);
    }
    setClients((all) => (replace ? added : [...all, ...added]));
    setBusy("");
  }

  function pick(e: React.ChangeEvent<HTMLInputElement>) {
    const files = [...(e.target.files ?? [])];
    e.target.value = "";
    if (files.length) addFiles(files);
  }

  function fillSample() {
    setKind("bppu");
    setMasa(1);
    setTahun(2026);
    setOpenId(null);
    addFiles(SAMPLES.map(([name, text]) => new File([text], name)), "bppu", true);
  }

  function changeKind(next: Kind) {
    setKind(next);
    setOpenId(null);
    setClients((all) => all.map((c) => {
      if (!c.upload) return c;
      const upload = arrange(c.upload.sheets, bestSheet(c.upload.sheets, next), next);
      return { ...c, ...place(upload, next), confirmed: upload.remembered };
    }));
  }

  /** Accept this file's columns, and use them for waiting files with the same column titles. */
  function confirm(client: Client) {
    const upload = client.upload!;
    rememberLayout(titlesOf(upload), kind, upload.mapping);
    setClients((all) => all.map((c) => {
      if (c.id === client.id) return { ...c, confirmed: true };
      if (c.confirmed || !c.upload || !sameLayout(c.upload, upload, kind)) return c;
      return { ...c, ...place({ ...c.upload, mapping: copyLayout(upload.mapping, kind), remembered: true }, kind), confirmed: true };
    }));
    setOpenId(null);
  }

  async function checkAll() {
    const queue = [...toCheck];
    let finished = 0;
    setOpenId(null);
    setBusy(`Memeriksa 0 dari ${queue.length} file...`);
    const worker = async () => {
      for (let c = queue.shift(); c; c = queue.shift()) {
        try {
          patch(c.id, { result: await checkRows(kind, c.built!.rows, c.npwp, masa, tahun), problem: "" });
        } catch (e) {
          patch(c.id, { result: null, problem: e instanceof Error ? e.message : "Gagal diperiksa. Coba lagi." });
        }
        finished++;
        setBusy(`Memeriksa ${finished} dari ${toCheck.length} file...`);
      }
    };
    await Promise.all([worker(), worker(), worker()]);
    setBusy("");
  }

  function downloadZip() {
    const stamp = `${tahun}${String(masa).padStart(2, "0")}`;
    const names = xmlNames(done, kind, stamp);
    downloadBlob(zipTexts(done.map((c, i) => ({ name: names[i], content: c.result!.xml! }))), `pajakia_${kind}_${stamp}.zip`);
  }

  async function copyMessage(id: number, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
    } catch {
      setNotice("Pesan tidak bisa disalin otomatis. Pilih teksnya, lalu salin.");
    }
  }

  const editor = (c: Client) => (
    <LayoutEditor
      kind={kind}
      upload={c.upload!}
      built={c.built!}
      idPrefix="batch"
      onChange={(upload) => patch(c.id, { ...place(upload, kind), confirmed: false })}
    />
  );

  function row(c: Client, state: State) {
    const open = openId === c.id;
    const message = (state === "errors" && !wrongPeriod(c)) || state === "damaged" ? messageFor(c, period) : "";
    const own = c.npwp.replace(/\D/g, "");
    const twin = own && clients.find((o) => o.id !== c.id && o.npwp.replace(/\D/g, "") === own);
    const action = state === "columns" ? "Cocokkan kolom" : state === "errors" || state === "damaged" ? "Lihat masalah" : "Lihat detail";
    return (
      <li key={c.id} className="py-4">
        <div className="grid gap-3 md:grid-cols-[1fr_14rem_auto] md:items-center">
          <div className="min-w-0">
            <p className="break-words font-semibold">{c.file}</p>
            <p className={`text-sm font-medium ${TONE[state]}`}>
              {labelOf(c, state)}
              {c.built && state !== "columns" && <span className="font-normal text-[var(--text-secondary)]"> ({c.built.rows.length} bukti potong)</span>}
            </p>
          </div>
          {c.upload ? (
            <label className="text-xs font-medium">
              NPWP pemotong
              <input
                value={c.npwp}
                inputMode="numeric"
                onChange={(e) => patch(c.id, { npwp: e.target.value, npwpFromFile: false, result: null, problem: "" })}
                className={field}
              />
              {c.npwpFromFile && <span className="mt-1 block font-normal text-[var(--text-secondary)]">Dibaca dari file. Periksa lagi.</span>}
              {twin && <span className="mt-1 block font-normal text-yellow-900">Sama dengan {twin.file}. Pastikan benar.</span>}
            </label>
          ) : <span />}
          <div className="flex gap-2">
            {c.upload && (
              <button aria-expanded={open} aria-label={`${action}: ${c.file}`} onClick={() => setOpenId(open ? null : c.id)} className={secondary}>
                {open ? "Tutup" : action}
              </button>
            )}
            <button aria-label={`Hapus ${c.file} dari daftar`} onClick={() => setClients((all) => all.filter((o) => o.id !== c.id))} className={secondary}>
              Hapus
            </button>
          </div>
        </div>

        {open && c.upload && c.built && (
          <div className="mt-4 min-w-0 space-y-4 rounded-lg border border-[var(--border)] p-4">
            {message && (
              <div className="space-y-2">
                <label className="block text-sm font-semibold">
                  Pesan untuk klien
                  <textarea readOnly value={message} rows={Math.min(12, message.split("\n").length + 2)} className={`${field} font-normal`} />
                </label>
                <button onClick={() => copyMessage(c.id, message)} className={secondary}>
                  {copiedId === c.id ? "Pesan disalin" : "Salin pesan"}
                </button>
              </div>
            )}
            {c.result && <IssueList result={c.result} rowNumbers={c.built.rowNumbers} />}
            {c.confirmed ? (
              <details>
                <summary className="cursor-pointer text-sm font-semibold">Ubah pencocokan kolom</summary>
                <div className="mt-4 space-y-4">{editor(c)}</div>
              </details>
            ) : editor(c)}
            {!c.confirmed && (
              <button onClick={() => confirm(c)} disabled={unmapped(c, kind)} className={`w-full ${primary}`}>
                Kolom sudah benar
              </button>
            )}
          </div>
        )}
      </li>
    );
  }

  return (
    <fieldset disabled={Boolean(busy)} className="min-w-0 space-y-5 rounded-xl border border-[var(--border)] bg-white p-6">
      <div>
        <h2 className="text-lg font-bold">Banyak klien sekaligus</h2>
        <p className="text-sm text-[var(--text-secondary)]">
          Pilih semua Excel klien untuk satu masa pajak. Satu file untuk satu klien. Susunan kolom yang sama cukup dicocokkan sekali.
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <label className="text-sm font-medium">
          Jenis bukti potong
          <select value={kind} onChange={(e) => changeKind(e.target.value as Kind)} className={field}>
            {Object.entries(FORMS).map(([id, form]) => <option key={id} value={id}>{form.name}</option>)}
          </select>
        </label>
        <label className="text-sm font-medium">
          Masa pajak
          <select value={masa} onChange={(e) => { setMasa(Number(e.target.value)); clearResults(); }} className={field}>
            {MONTHS.map((name, i) => <option key={name} value={i + 1}>{name}</option>)}
          </select>
        </label>
        <label className="text-sm font-medium">
          Tahun pajak
          <select value={tahun} onChange={(e) => { setTahun(Number(e.target.value)); clearResults(); }} className={field}>
            {[THIS_YEAR, THIS_YEAR - 1].map((y) => <option key={y}>{y}</option>)}
          </select>
        </label>
      </div>

      <div>
        <button
          onClick={() => input.current?.click()}
          className="w-full rounded-lg border-2 border-dashed border-[var(--border)] p-6 text-center text-sm font-semibold hover:border-[var(--primary)] hover:bg-blue-50"
        >
          {clients.length ? "Tambah file klien" : "Pilih semua file klien"}
        </button>
        <input ref={input} type="file" multiple accept=".csv,.xlsx,.xls" aria-label="File klien" className="hidden" onChange={pick} />
        {!clients.length && (
          <button onClick={fillSample} className="mt-3 text-sm font-semibold text-[var(--primary)] hover:underline">
            Coba dengan 3 file contoh
          </button>
        )}
      </div>

      {notice && <p role="alert" className="rounded-lg bg-yellow-50 p-3 text-sm text-yellow-900">{notice}</p>}

      {clients.length > 0 && (
        <>
          <p role="status" className="text-sm font-semibold">
            {busy || `${clients.length} file: ${done.length} XML siap, ${toCheck.length} siap diperiksa, ${blocked} perlu tindakan`}
          </p>
          <ul className="divide-y divide-[var(--border)] border-y border-[var(--border)]">{clients.map((c, i) => row(c, states[i]))}</ul>
          <div className="grid gap-3 sm:grid-cols-2">
            <button onClick={checkAll} disabled={!toCheck.length} className={primary}>Periksa {toCheck.length} file</button>
            <button onClick={downloadZip} disabled={!done.length} className={primary}>Download ZIP ({done.length} XML)</button>
          </div>
          {done.length > 0 && done.length < clients.length && (
            <p className="text-sm text-yellow-900">{clients.length - done.length} file belum punya XML dan tidak ikut di ZIP.</p>
          )}
        </>
      )}
      <p className="text-xs text-[var(--text-secondary)]">Daftar ini tidak disimpan. Kalau halaman ditutup, file perlu dipilih lagi.</p>
    </fieldset>
  );
}

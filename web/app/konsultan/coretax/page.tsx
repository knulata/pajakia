"use client";

import { useEffect, useRef, useState } from "react";
import IssueList from "../../components/IssueList";
import {
  FORMS, checkRows, decodeError, downloadTemplate, downloadText, fetchChecks, readRows, validateXml,
  type Check, type CheckResult, type Decoded, type Kind, type Row,
} from "../../lib/ebupot";

type Tab = "generator" | "validator" | "decoder" | "checks";

const TABS: { id: Tab; label: string }[] = [
  { id: "generator", label: "Generator XML" },
  { id: "validator", label: "Validator" },
  { id: "decoder", label: "Error Decoder" },
  { id: "checks", label: "Daftar Pemeriksaan" },
];

const SAMPLE_ERRORS = [
  "Invalid NPWP format in row 14, 15 digits only",
  "Value cannot be null",
  "PPh dipotong tidak sesuai DPP x Tarif pada baris 8",
];

// Fictional
const SAMPLE_ROWS: Row[] = [
  {
    npwp_penerima: "01.234.567.8-901.000", kode_objek_pajak: "24-104-08", dpp: "10.000.000", tarif: "2",
    jenis_dokumen: "CommercialInvoice", nomor_dokumen: "INV-001", tanggal_dokumen: "15/01/2026", tanggal_pemotongan: "31/01/2026",
  },
];

const MONTHS = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];
const THIS_YEAR = new Date().getFullYear();
const field = "w-full rounded-lg border border-[var(--border)] bg-white px-3 py-2 text-sm";
const primary =
  "rounded-lg bg-[var(--primary)] px-4 py-3 text-sm font-semibold text-white hover:bg-[var(--primary-dark)] disabled:cursor-not-allowed disabled:bg-gray-300";
const card = "rounded-xl border border-[var(--border)] bg-white p-6 space-y-4";
const dropzone =
  "w-full rounded-lg border-2 border-dashed border-[var(--border)] p-6 text-center text-sm hover:border-[var(--primary)] hover:bg-blue-50";

const messageOf = (e: unknown) => (e instanceof Error ? e.message : "Terjadi kesalahan. Coba lagi.");

export default function CoretaxPage() {
  const [tab, setTab] = useState<Tab>("generator");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const [kind, setKind] = useState<Kind>("bppu");
  const [rows, setRows] = useState<Row[]>([]);
  const [fileName, setFileName] = useState("");
  const [npwp, setNpwp] = useState("");
  const [masa, setMasa] = useState(new Date().getMonth() + 1);
  const [tahun, setTahun] = useState(THIS_YEAR);
  const [generated, setGenerated] = useState<(CheckResult & { xml: string | null }) | null>(null);
  const rowsInput = useRef<HTMLInputElement>(null);

  const [xml, setXml] = useState("");
  const [xmlName, setXmlName] = useState("");
  const [validation, setValidation] = useState<CheckResult | null>(null);
  const xmlInput = useRef<HTMLInputElement>(null);

  const [message, setMessage] = useState("");
  const [decoded, setDecoded] = useState<Decoded | null>(null);

  const [checks, setChecks] = useState<Check[] | null>(null);

  useEffect(() => {
    if (tab !== "checks" || checks) return;
    fetchChecks().then(setChecks).catch(() => setError("Daftar tidak bisa dimuat. Buka ulang tab ini sebentar lagi."));
  }, [tab, checks]);

  function openTab(next: Tab) {
    setError("");
    setTab(next);
    // The tools sit below the fold
    requestAnimationFrame(() =>
      document.getElementById("coretax-tools")?.scrollIntoView({ behavior: "smooth", block: "start" })
    );
  }

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (e) {
      setError(messageOf(e));
    } finally {
      setBusy(false);
    }
  }

  function changeKind(next: Kind) {
    setKind(next);
    setRows([]);
    setFileName("");
    setGenerated(null);
    setError("");
  }

  function pickRows(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = ""; // so the same file can be chosen again after a fix
    if (!file) return;
    setRows([]);
    setGenerated(null);
    setFileName(file.name);
    run(async () => setRows(await readRows(file, kind)));
  }

  function fillSample() {
    openTab("generator");
    changeKind("bppu");
    setRows(SAMPLE_ROWS);
    setFileName("Data contoh");
    setNpwp("0098765432109000");
    setMasa(1);
    setTahun(2026);
  }

  const generate = () =>
    run(async () => {
      setGenerated(null);
      const result = await checkRows(kind, rows, npwp, masa, tahun);
      setGenerated(result);
      if (result.xml) downloadText(result.xml, `${kind}_${tahun}${String(masa).padStart(2, "0")}.xml`);
    });

  function pickXml(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setValidation(null);
    setXmlName(file.name);
    run(async () => setXml(await file.text()));
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold">Coretax Co-Pilot</h1>
        <p className="text-sm text-[var(--text-secondary)]">
          Buat XML bukti potong, periksa sebelum upload, dan pahami pesan error. Langsung dari browser.
        </p>
      </div>

      <div className="rounded-xl border border-yellow-300 bg-yellow-50 p-4 text-sm text-yellow-900">
        <strong>Versi pilot.</strong> File mengikuti struktur template resmi DJP (BPPU v3 dan BP21 v4), tetapi belum diuji dengan
        impor langsung ke Coretax. Coba dulu dengan satu bukti potong dan periksa hasilnya di Coretax.
      </div>

      <div className="flex flex-wrap gap-2">
        <button onClick={fillSample} className="rounded-lg border border-[var(--border)] bg-white px-3 py-2 text-xs font-semibold hover:border-[var(--primary)]">
          Isi contoh generator
        </button>
        <button onClick={() => openTab("decoder")} className="rounded-lg border border-[var(--border)] bg-white px-3 py-2 text-xs font-semibold hover:border-[var(--primary)]">
          Buka Error Decoder
        </button>
      </div>

      <div id="coretax-tools" className="scroll-mt-4 flex gap-1 overflow-x-auto rounded-lg bg-gray-100 p-1">
        {TABS.map((t) => (
          <button
            key={t.id}
            onClick={() => { setError(""); setTab(t.id); }}
            className={`whitespace-nowrap rounded-md px-4 py-2 text-sm font-medium transition-colors ${
              tab === t.id ? "bg-white shadow-sm" : "text-[var(--text-secondary)] hover:text-[var(--text)]"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p>}

      {tab === "generator" && (
        <div className={card}>
          <div>
            <h2 className="text-lg font-bold">Excel ke XML e-Bupot</h2>
            <p className="text-sm text-[var(--text-secondary)]">
              NPWP 15 digit, titik dan strip, format rupiah, serta tanggal DD/MM/YYYY dirapikan. Nomor yang rusak karena Excel
              ditolak, bukan ditebak.
            </p>
          </div>

          <label className="block text-sm font-medium">
            1. Jenis bukti potong
            <select value={kind} onChange={(e) => changeKind(e.target.value as Kind)} className={`mt-1 ${field}`}>
              {Object.entries(FORMS).map(([id, form]) => <option key={id} value={id}>{form.name}</option>)}
            </select>
          </label>

          <div>
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm font-medium">2. File Excel atau CSV</span>
              <button onClick={() => downloadTemplate(kind)} className="text-sm font-semibold text-[var(--primary)] hover:underline">
                Download template {kind.toUpperCase()}
              </button>
            </div>
            <button onClick={() => rowsInput.current?.click()} className={dropzone}>
              <span className="font-semibold">{fileName || "Pilih file"}</span>
              {rows.length > 0 && <span className="mt-1 block text-green-800">{rows.length} baris terbaca</span>}
            </button>
            <input ref={rowsInput} type="file" accept=".csv,.xlsx,.xls" className="hidden" onChange={pickRows} />
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <label className="text-sm font-medium">
              3. NPWP pemotong
              <input value={npwp} onChange={(e) => { setNpwp(e.target.value); setGenerated(null); }} inputMode="numeric" className={`mt-1 ${field}`} />
            </label>
            <label className="text-sm font-medium">
              Masa pajak
              <select value={masa} onChange={(e) => { setMasa(Number(e.target.value)); setGenerated(null); }} className={`mt-1 ${field}`}>
                {MONTHS.map((name, i) => <option key={name} value={i + 1}>{name}</option>)}
              </select>
            </label>
            <label className="text-sm font-medium">
              Tahun pajak
              <select value={tahun} onChange={(e) => { setTahun(Number(e.target.value)); setGenerated(null); }} className={`mt-1 ${field}`}>
                {[THIS_YEAR, THIS_YEAR - 1].map((y) => <option key={y}>{y}</option>)}
              </select>
            </label>
          </div>

          <button onClick={generate} disabled={busy || !rows.length || !npwp.trim()} className={`w-full ${primary}`}>
            {busy ? "Memproses..." : `Periksa dan buat XML (${rows.length} bukti potong)`}
          </button>

          {generated && (
            <>
              <IssueList result={generated} />
              <p className={`rounded-lg p-3 text-sm ${generated.xml ? "bg-green-50 text-green-800" : "bg-gray-50"}`}>
                {generated.xml
                  ? "File XML sudah didownload. Coba impor satu bukti potong dulu di Coretax."
                  : "XML belum dibuat. Perbaiki kesalahan di Excel, lalu upload lagi."}
              </p>
            </>
          )}
        </div>
      )}

      {tab === "validator" && (
        <div className={card}>
          <div>
            <h2 className="text-lg font-bold">Periksa XML sebelum upload</h2>
            <p className="text-sm text-[var(--text-secondary)]">
              Untuk file impor BPPU dan BP21, termasuk yang dibuat dengan converter DJP.
            </p>
          </div>
          <button onClick={() => xmlInput.current?.click()} className={dropzone}>
            <span className="font-semibold">{xmlName || "Pilih file XML"}</span>
          </button>
          <input ref={xmlInput} type="file" accept=".xml,text/xml" className="hidden" onChange={pickXml} />
          <button onClick={() => run(async () => setValidation(await validateXml(xml)))} disabled={busy || !xml} className={`w-full ${primary}`}>
            {busy ? "Memeriksa..." : "Periksa file"}
          </button>
          {validation && (
            <>
              <IssueList result={validation} />
              {validation.is_valid && (
                <p className="rounded-lg bg-green-50 p-3 text-sm text-green-800">
                  Tidak ada kesalahan pada hal yang kami periksa. Coretax tetap melakukan pemeriksaan sendiri, misalnya status NPWP.
                </p>
              )}
            </>
          )}
        </div>
      )}

      {tab === "decoder" && (
        <div className={card}>
          <div>
            <h2 className="text-lg font-bold">Apa arti error ini?</h2>
            <p className="text-sm text-[var(--text-secondary)]">Tempel pesan error dari Coretax. Jangan sertakan data klien.</p>
          </div>
          <textarea
            aria-label="Pesan error Coretax"
            maxLength={2000}
            value={message}
            onChange={(e) => { setMessage(e.target.value); setDecoded(null); }}
            rows={4}
            className={field}
          />
          <div className="flex flex-wrap gap-2">
            {SAMPLE_ERRORS.map((sample) => (
              <button
                key={sample}
                onClick={() => { setMessage(sample); setDecoded(null); }}
                className="rounded-full border border-[var(--border)] bg-gray-50 px-3 py-1 text-left text-xs font-medium hover:border-[var(--primary)]"
              >
                {sample}
              </button>
            ))}
          </div>
          <button onClick={() => run(async () => setDecoded(await decodeError(message)))} disabled={busy || !message.trim()} className={primary}>
            {busy ? "Memproses..." : "Jelaskan error"}
          </button>
          {decoded && (
            <div role="status" className={`rounded-lg p-4 text-sm ${decoded.matched ? "bg-blue-50" : "bg-yellow-50"}`}>
              <div className="font-bold">{decoded.title}</div>
              <p className="mt-2">{decoded.explanation}</p>
              <p className="mt-2"><strong>Solusi:</strong> {decoded.fix}</p>
            </div>
          )}
        </div>
      )}

      {tab === "checks" && (
        <div className={card}>
          <div>
            <h2 className="text-lg font-bold">Yang diperiksa Pajakia</h2>
            <p className="text-sm text-[var(--text-secondary)]">
              Disusun dari petunjuk pengisian dan daftar kode pada template DJP. Ini bukan daftar resmi error Coretax.
            </p>
          </div>
          {!checks && !error && <p className="text-sm">Memuat...</p>}
          <ul className="divide-y divide-[var(--border)]">
            {checks?.map((c) => (
              <li key={c.code} className="py-3 text-sm">
                <div className="font-medium">{c.label}</div>
                <div className="text-[var(--text-secondary)]">{c.fix}</div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

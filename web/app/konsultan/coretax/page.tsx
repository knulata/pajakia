"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import ColumnMapper from "../../components/ColumnMapper";
import IssueList from "../../components/IssueList";
import {
  FORMS, checkRows, decodeError, downloadTemplate, downloadText, fetchChecks, validateXml,
  type Check, type CheckResult, type Decoded, type Kind,
} from "../../lib/ebupot";
import {
  bestSheet, buildRows, findHeaderRow, forgetLayout, guessMapping, headersOf, readWorkbook, recallLayout, rememberLayout,
  type Mapping, type Sheet,
} from "../../lib/spreadsheet";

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

// Fictional, laid out like a typical client file
const SAMPLE_CSV = [
  "PT CONTOH KLIEN",
  "Rekap PPh 23 Januari 2026",
  "",
  "No;Nama Vendor;NPWP Vendor;No. Invoice;Tgl Invoice;Kode Objek Pajak;DPP;Tarif;Tgl Bayar",
  "1;CV Arsitek Contoh;01.234.567.8-901.000;INV-001;15/01/2026;24-104-08;10.000.000;2%;31/01/2026",
  "2;PT Jasa Contoh;02.345.678.9-012.000;INV-002;20/01/2026;24-104-06;7.500.000;2%;31/01/2026",
  ";TOTAL;;;;;17.500.000;;",
].join("\n");

type Upload = { sheets: Sheet[]; sheet: number; headerRow: number; mapping: Mapping; remembered: boolean };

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
  const [upload, setUpload] = useState<Upload | null>(null);
  const [fileName, setFileName] = useState("");
  const [npwp, setNpwp] = useState("");
  const [masa, setMasa] = useState(new Date().getMonth() + 1);
  const [tahun, setTahun] = useState(THIS_YEAR);
  const [generated, setGenerated] = useState<(CheckResult & { xml: string | null }) | null>(null);
  const rowsInput = useRef<HTMLInputElement>(null);

  const sheet = upload?.sheets[upload.sheet];
  const headers = useMemo(() => (sheet && upload ? headersOf(sheet, upload.headerRow) : []), [sheet, upload]);
  const built = useMemo(() => (sheet && upload ? buildRows(sheet, upload.headerRow, upload.mapping, kind) : null), [sheet, upload, kind]);
  const unmapped = upload ? FORMS[kind].required.some((f) => upload.mapping[f].type === "empty") : true;
  const ready = Boolean(built?.rows.length && !built.damaged.length && !unmapped && npwp.trim());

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

  // The homepage links straight to the Error Decoder
  useEffect(() => {
    if (window.location.hash === "#decoder") openTab("decoder");
  }, []);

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

  /** Choose the header row and columns for a sheet, reusing a remembered layout when there is one. */
  function arrange(sheets: Sheet[], index: number, forKind: Kind, headerRow = findHeaderRow(sheets[index], forKind)): Upload {
    const titles = headersOf(sheets[index], headerRow);
    const saved = recallLayout(titles, forKind);
    return { sheets, sheet: index, headerRow, mapping: saved ?? guessMapping(titles, forKind), remembered: Boolean(saved) };
  }

  function change(next: Upload | null) {
    setUpload(next);
    setGenerated(null);
    setError("");
  }

  function changeKind(next: Kind) {
    setKind(next);
    change(upload && arrange(upload.sheets, bestSheet(upload.sheets, next), next));
  }

  function load(file: File, forKind: Kind) {
    change(null);
    setFileName(file.name);
    run(async () => {
      const sheets = await readWorkbook(file);
      setUpload(arrange(sheets, bestSheet(sheets, forKind), forKind));
    });
  }

  function pickRows(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = ""; // so the same file can be chosen again after a fix
    if (file) load(file, kind);
  }

  function fillSample() {
    openTab("generator");
    setKind("bppu");
    load(new File([SAMPLE_CSV], "contoh_rekap_klien.csv"), "bppu");
    setNpwp("0098765432109000");
    setMasa(1);
    setTahun(2026);
  }

  const generate = () =>
    run(async () => {
      setGenerated(null);
      if (!upload || !built) return;
      const result = await checkRows(kind, built.rows, npwp, masa, tahun);
      setGenerated(result);
      if (result.is_valid) rememberLayout(headers, kind, upload.mapping);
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
              Pakai Excel apa pun dari klien, tanpa menyalin ke template. Pajakia mencocokkan kolomnya, dan Anda memeriksanya
              sebelum XML dibuat.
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
                Belum punya file? Download template
              </button>
            </div>
            <button onClick={() => rowsInput.current?.click()} className={dropzone}>
              <span className="font-semibold">{fileName || "Pilih file"}</span>
            </button>
            <input ref={rowsInput} type="file" accept=".csv,.xlsx,.xls" className="hidden" onChange={pickRows} />
          </div>

          {upload && sheet && built && (
            <fieldset className="min-w-0 space-y-4 rounded-lg border border-[var(--border)] p-4">
              <legend className="px-1 text-sm font-medium">3. Cocokkan kolom</legend>
              {upload.remembered && (
                <p className="rounded-lg bg-blue-50 p-3 text-sm">
                  Susunan kolom ini sudah dikenal dari file sebelumnya.{" "}
                  <button
                    onClick={() => { forgetLayout(headers, kind); change(arrange(upload.sheets, upload.sheet, kind, upload.headerRow)); }}
                    className="font-semibold text-[var(--primary)] underline"
                  >
                    Cocokkan ulang
                  </button>
                </p>
              )}
              <div className="grid gap-3 sm:grid-cols-2">
                {upload.sheets.length > 1 && (
                  <label className="text-sm font-medium">
                    Sheet
                    <select value={upload.sheet} onChange={(e) => change(arrange(upload.sheets, Number(e.target.value), kind))} className={`mt-1 ${field}`}>
                      {upload.sheets.map((s, i) => <option key={s.name} value={i}>{s.name}</option>)}
                    </select>
                  </label>
                )}
                <label className="text-sm font-medium">
                  Baris judul kolom
                  <select value={upload.headerRow} onChange={(e) => change(arrange(upload.sheets, upload.sheet, kind, Number(e.target.value)))} className={`mt-1 ${field}`}>
                    {[...sheet.rows].slice(0, 40).map(([r, cells]) => (
                      <option key={r} value={r}>
                        Baris {r + 1}: {[...cells.values()].slice(0, 4).map((c) => c.value).join(", ").slice(0, 50)}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <ColumnMapper kind={kind} headers={headers} mapping={upload.mapping} built={built} onChange={(mapping) => change({ ...upload, mapping })} />
            </fieldset>
          )}

          <div className="grid gap-3 sm:grid-cols-3">
            <label className="text-sm font-medium">
              {upload ? 4 : 3}. NPWP pemotong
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

          <button onClick={generate} disabled={busy || !ready} className={`w-full ${primary}`}>
            {busy ? "Memproses..." : `Periksa dan buat XML (${built?.rows.length ?? 0} bukti potong)`}
          </button>

          {generated && (
            <>
              <IssueList result={generated} rowNumbers={built?.rowNumbers} />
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

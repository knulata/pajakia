"use client";

import { useState } from "react";
import Link from "next/link";
import IssueList from "../components/IssueList";
import { checkRows, decodeError, type CheckResult, type Decoded, type Row } from "../lib/ebupot";

const WA_NUMBER = "628131102445";

const STEPS = ["Error Decoder", "Rapikan Data", "Validator", "Masalah Anda"];

const SAMPLE_ERRORS = [
  "Invalid NPWP format in row 14, 15 digits only",
  "Value cannot be null",
  "Invalid date format in row 3",
];

// Fictional data
const base: Row = {
  kode_objek_pajak: "24-104-08", dpp: "10000000", tarif: "2", jenis_dokumen: "CommercialInvoice",
  tanggal_dokumen: "15/01/2026", tanggal_pemotongan: "31/01/2026",
};
const PAYER = "0098765432109000";

const MESSY_ROWS: Row[] = [
  { ...base, npwp_penerima: "01.234.567.8-901.000", nomor_dokumen: "INV-001", dpp: "Rp 10.000.000" },
  { ...base, npwp_penerima: "023456789012000", nomor_dokumen: "INV-002", dpp: "8,000,000", tanggal_pemotongan: "31-01-2026" },
];

// One problem per row: wrong form's tax code, empty document number, NPWP damaged by Excel
const FAULTY_ROWS: Row[] = [
  { ...base, npwp_penerima: "0012345678901000", nomor_dokumen: "INV-001", kode_objek_pajak: "21-100-07" },
  { ...base, npwp_penerima: "0023456789012000", nomor_dokumen: "" },
  { ...base, npwp_penerima: "3.45679E+14", nomor_dokumen: "INV-003" },
];

const CLEANED_TAGS = ["CounterpartTin", "TaxBase", "WithholdingDate"];
const MESSY_COLUMNS = ["npwp_penerima", "dpp", "tanggal_pemotongan"];

const primaryButton =
  "rounded-lg bg-[var(--primary)] px-5 py-3 text-sm font-semibold text-white hover:bg-[var(--primary-dark)] disabled:cursor-not-allowed disabled:bg-gray-300";
const field =
  "w-full rounded-lg border border-[var(--border)] bg-white px-3 py-2.5 text-sm focus:border-[var(--primary)] focus:outline-none focus:ring-2 focus:ring-blue-100";

export default function DemoPage() {
  const [step, setStep] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const [message, setMessage] = useState(SAMPLE_ERRORS[0]);
  const [decoded, setDecoded] = useState<Decoded | null>(null);
  const [unknownError, setUnknownError] = useState("");
  const [cleaned, setCleaned] = useState<string[][] | null>(null);
  const [validation, setValidation] = useState<CheckResult | null>(null);

  const [nama, setNama] = useState("");
  const [klien, setKlien] = useState("");
  const [masalah, setMasalah] = useState("");
  const [alat, setAlat] = useState("");

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError("");
    try {
      await action();
    } catch {
      setError("Server sedang tidak bisa dihubungi. Coba lagi sebentar, atau lanjut ke langkah berikutnya.");
    } finally {
      setBusy(false);
    }
  }

  function goTo(next: number) {
    setError("");
    setStep(next);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  const decode = () =>
    run(async () => {
      const result = await decodeError(message);
      setDecoded(result);
      if (!result.matched) setUnknownError(message.trim());
    });

  const clean = () =>
    run(async () => {
      const { xml } = await checkRows("bppu", MESSY_ROWS, PAYER, 1, 2026);
      const items = Array.from(new DOMParser().parseFromString(xml || "", "application/xml").getElementsByTagName("Bpu"));
      if (items.length !== MESSY_ROWS.length) throw new Error("Unexpected XML");
      setCleaned(items.map((item) => CLEANED_TAGS.map((tag) => item.getElementsByTagName(tag)[0]?.textContent || "")));
    });

  const validate = () =>
    run(async () => setValidation(await checkRows("bppu", FAULTY_ROWS, PAYER, 1, 2026)));

  const waText = [
    "Halo Pajakia, saya sudah mencoba demo dan tertarik ikut pilot.",
    `Nama: ${nama.trim()}`,
    `Jumlah klien: ${klien}`,
    `Masalah Coretax utama: ${masalah.trim()}`,
    alat && `Cara membuat XML sekarang: ${alat}`,
    unknownError && `Error yang belum dikenali demo: ${unknownError}`,
  ]
    .filter(Boolean)
    .join("\n");
  const formReady = Boolean(nama.trim() && klien && masalah.trim());

  return (
    <div className="min-h-screen">
      <nav className="border-b border-[var(--border)] bg-white">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-6 py-4">
          <Link href="/" className="text-xl font-extrabold text-[var(--primary)]">Pajakia</Link>
          <span className="text-sm text-[var(--text-secondary)]">Demo mandiri, sekitar 3 menit</span>
        </div>
      </nav>

      <main className="mx-auto max-w-3xl px-6 py-8">
        <ol className="mb-8 grid grid-cols-4 gap-2">
          {STEPS.map((label, i) => (
            <li key={label}>
              <button
                onClick={() => goTo(i)}
                aria-current={i === step ? "step" : undefined}
                className={`w-full border-t-4 pt-2 text-left text-xs font-semibold ${
                  i <= step ? "border-[var(--primary)] text-[var(--text)]" : "border-[var(--border)] text-[var(--text-secondary)]"
                }`}
              >
                {i + 1}. {label}
              </button>
            </li>
          ))}
        </ol>

        <div className="space-y-5 rounded-xl border border-[var(--border)] bg-white p-6">
          {step === 0 && (
            <>
              <div>
                <h1 className="text-2xl font-extrabold">Coretax menolak file Anda. Apa artinya?</h1>
                <p className="mt-2 text-sm text-[var(--text-secondary)]">
                  Pilih contoh, atau tempel pesan error yang pernah Anda terima. Jangan sertakan data klien.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {SAMPLE_ERRORS.map((sample) => (
                  <button
                    key={sample}
                    onClick={() => { setMessage(sample); setDecoded(null); }}
                    className="rounded-full border border-[var(--border)] bg-gray-50 px-3 py-1.5 text-left text-xs font-medium hover:border-[var(--primary)] hover:text-[var(--primary)]"
                  >
                    {sample}
                  </button>
                ))}
              </div>
              <textarea
                aria-label="Pesan error Coretax"
                maxLength={2000}
                rows={3}
                value={message}
                onChange={(e) => { setMessage(e.target.value); setDecoded(null); }}
                className={field}
              />
              <button onClick={decode} disabled={busy || !message.trim()} className={primaryButton}>
                {busy ? "Memproses..." : "Jelaskan error ini"}
              </button>
              {decoded && (
                <div role="status" className={`rounded-lg p-4 text-sm ${decoded.matched ? "bg-blue-50" : "bg-yellow-50"}`}>
                  {decoded.matched ? (
                    <>
                      <div className="font-bold">{decoded.title}</div>
                      <p className="mt-2">{decoded.explanation}</p>
                      <p className="mt-2"><strong>Solusi:</strong> {decoded.fix}</p>
                    </>
                  ) : (
                    <>
                      <div className="font-bold">Error ini belum kami kenali</div>
                      <p className="mt-2">
                        Kami akan menyertakannya di ringkasan pada langkah terakhir, supaya Anda bisa mengirimkannya ke kami.
                      </p>
                    </>
                  )}
                </div>
              )}
            </>
          )}

          {step === 1 && (
            <>
              <div>
                <h1 className="text-2xl font-extrabold">Format Excel berantakan? Dirapikan otomatis.</h1>
                <p className="mt-2 text-sm text-[var(--text-secondary)]">
                  Data fiktif ini memakai NPWP 15 digit serta format rupiah dan tanggal yang berbeda-beda.
                </p>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-[var(--border)] text-xs text-[var(--text-secondary)]">
                    <tr><th className="py-2 pr-4">NPWP</th><th className="py-2 pr-4">DPP</th><th className="py-2">Tanggal</th></tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border)]">
                    {MESSY_ROWS.map((r, i) => (
                      <tr key={r.nomor_dokumen}>
                        {MESSY_COLUMNS.map((column, c) => (
                          <td key={column} className="whitespace-nowrap py-3 pr-3 font-mono text-xs">
                            <div className={cleaned ? "text-gray-500 line-through" : ""}>{r[column]}</div>
                            {cleaned && <div className="mt-1 font-bold text-green-700">{cleaned[i][c]}</div>}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <button onClick={clean} disabled={busy} className={primaryButton}>
                {busy ? "Memproses..." : "Rapikan data"}
              </button>
              {cleaned && (
                <p role="status" className="rounded-lg bg-blue-50 p-4 text-sm">
                  Data sudah seragam dan masuk ke XML dengan struktur template resmi DJP (BPPU v3). File ini{" "}
                  <strong>belum diuji dengan impor langsung ke Coretax</strong>; itu kami lakukan bersama peserta pilot.
                </p>
              )}
            </>
          )}

          {step === 2 && (
            <>
              <div>
                <h1 className="text-2xl font-extrabold">Temukan kesalahan sebelum upload</h1>
                <p className="mt-2 text-sm text-[var(--text-secondary)]">
                  Ada tiga kesalahan di data BPPU fiktif ini. Bisa menemukannya sebelum validator?
                </p>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-[var(--border)] text-xs text-[var(--text-secondary)]">
                    <tr>{["NPWP", "Kode", "No. dokumen"].map((h) => <th key={h} className="py-2 pr-4">{h}</th>)}</tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border)]">
                    {FAULTY_ROWS.map((r) => (
                      <tr key={r.npwp_penerima} className="whitespace-nowrap font-mono text-xs">
                        <td className="py-3 pr-4">{r.npwp_penerima}</td>
                        <td className="py-3 pr-4">{r.kode_objek_pajak}</td>
                        <td className="py-3">{r.nomor_dokumen || "(kosong)"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <button onClick={validate} disabled={busy} className={primaryButton}>
                {busy ? "Memeriksa..." : "Periksa data"}
              </button>
              {validation && <IssueList result={validation} />}
            </>
          )}

          {step === 3 && (
            <>
              <div>
                <h1 className="text-2xl font-extrabold">Apa masalah Coretax terbesar Anda?</h1>
                <p className="mt-2 text-sm text-[var(--text-secondary)]">
                  Pajakia masih tahap pilot awal. Jawaban Anda menentukan apa yang kami kerjakan lebih dulu.
                  Uji coba 14 hari gratis, setelah itu mulai Rp 299rb/bulan.
                </p>
              </div>
              <label className="block text-sm font-medium">
                Nama
                <input value={nama} onChange={(e) => setNama(e.target.value)} autoComplete="name" className={`mt-1 ${field}`} />
              </label>
              <label className="block text-sm font-medium">
                Jumlah klien
                <select value={klien} onChange={(e) => setKlien(e.target.value)} className={`mt-1 ${field}`}>
                  <option value="">Pilih</option>
                  {["1-10", "11-25", "26-50", "Lebih dari 50"].map((o) => <option key={o}>{o}</option>)}
                </select>
              </label>
              <label className="block text-sm font-medium">
                Error atau pekerjaan Coretax yang paling menyita waktu
                <textarea rows={3} value={masalah} onChange={(e) => setMasalah(e.target.value)} className={`mt-1 ${field}`} />
              </label>
              <label className="block text-sm font-medium">
                Cara membuat XML sekarang (opsional)
                <select value={alat} onChange={(e) => setAlat(e.target.value)} className={`mt-1 ${field}`}>
                  <option value="">Pilih</option>
                  {["Converter Excel DJP", "Software lain", "Input manual di Coretax"].map((o) => <option key={o}>{o}</option>)}
                </select>
              </label>
              {formReady ? (
                <a
                  href={`https://wa.me/${WA_NUMBER}?text=${encodeURIComponent(waText)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`inline-block ${primaryButton}`}
                >
                  Kirim jawaban lewat WhatsApp
                </a>
              ) : (
                <button disabled className={primaryButton}>Kirim jawaban lewat WhatsApp</button>
              )}
              <p className="text-xs text-[var(--text-secondary)]">
                WhatsApp akan terbuka dengan jawaban Anda yang sudah terisi. Tidak perlu jadwal telepon; kami balas lewat chat.
              </p>
            </>
          )}

          {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p>}
        </div>

        <div className="mt-5 flex justify-between">
          {step > 0 ? (
            <button onClick={() => goTo(step - 1)} className="px-2 py-3 text-sm font-semibold text-[var(--text-secondary)] hover:text-[var(--text)]">
              Kembali
            </button>
          ) : <span />}
          {step < STEPS.length - 1 && (
            <button
              onClick={() => goTo(step + 1)}
              className="rounded-lg border border-[var(--border)] bg-white px-5 py-3 text-sm font-semibold hover:border-[var(--primary)] hover:text-[var(--primary)]"
            >
              Lanjut: {STEPS[step + 1]}
            </button>
          )}
        </div>
      </main>
    </div>
  );
}

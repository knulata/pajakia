import Link from "next/link";

/* ── Logo Component ── */
function PajakiaLogo({ size = 24 }: { size?: number }) {
  return (
    <Link href="/" className="flex items-center gap-2">
      <svg width={size} height={size} viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg">
        <rect width="64" height="64" rx="16" fill="#1a56db"/>
        <text x="32" y="45" textAnchor="middle" fontFamily="system-ui" fontWeight="800" fontSize="36" fill="white" letterSpacing="-2">P</text>
        <circle cx="44" cy="18" r="6" fill="#25D366" opacity="0.9"/>
        <path d="M41.5 18l2 2 3-3" fill="none" stroke="white" strokeWidth="1.5" strokeLinecap="round"/>
      </svg>
      <span className="text-xl font-extrabold text-[var(--primary)]">Pajakia</span>
    </Link>
  );
}

const PLANS = [
  { name: "Starter", price: "Rp 299rb", clients: "Hingga 10 klien" },
  { name: "Pro", price: "Rp 599rb", clients: "Hingga 25 klien", featured: true },
  { name: "Business", price: "Rp 999rb", clients: "Hingga 50 klien" },
  { name: "Enterprise", price: "Rp 1,5jt", clients: "Hingga 100+ klien" },
];

/* One highlighter colour per value, so it can be followed from the Excel file to the XML */
const MARK = { npwp: "bg-[#ffe27a]", dpp: "bg-[#a9ecc6]", tanggal: "bg-[#ffc3d4]" };

const EXCEL_ROWS = [
  ["1", "CV Arsitek Contoh", "01.234.567.8-901.000", "INV-001", "Rp 10.000.000", "31/01/2026"],
  ["2", "PT Jasa Contoh", "02.345.678.9-012.000", "INV-002", "Rp 7.500.000", "31/01/2026"],
];

const focus = "focus-visible:outline-2 focus-visible:outline-offset-4";

/* ── Illustrations. All names and numbers are fictional. ── */

function ExcelSheet() {
  const head = ["No", "Nama Vendor", "NPWP Vendor", "No. Invoice", "DPP", "Tgl Bayar"];
  // The narrowest screens show only the columns that reappear in the XML
  const hide = (i: number) => (i === 0 || i === 1 || i === 3 ? "hidden sm:table-cell" : "");
  const mark = (row: number, i: number) => (row === 0 ? { 2: MARK.npwp, 4: MARK.dpp, 5: MARK.tanggal }[i] ?? "" : "");
  return (
    <div className="overflow-hidden rounded-md bg-white text-[var(--text)] shadow-[0_24px_60px_-20px_rgba(6,20,66,.65)]">
      <div className="bg-[#1b7443] px-4 py-2 text-sm font-semibold text-white">rekap pph jan FINAL (2).xlsx</div>
      <table className="w-full border-collapse text-left text-[11px] sm:text-[13px]">
        <tbody>
          <tr><td colSpan={6} className="border border-[#d9dfe8] px-2 py-1.5 font-bold sm:px-3">PT CONTOH KLIEN</td></tr>
          <tr><td colSpan={6} className="border border-[#d9dfe8] px-2 py-1.5 sm:px-3">Rekap PPh 23 Januari 2026</td></tr>
          <tr className="bg-[#eef2f7] font-semibold">
            {head.map((h, i) => <td key={h} className={`border border-[#d9dfe8] px-2 py-1.5 sm:px-3 ${hide(i)}`}>{h}</td>)}
          </tr>
          {EXCEL_ROWS.map((row, r) => (
            <tr key={row[0]}>
              {row.map((cell, i) => (
                <td key={i} className={`whitespace-nowrap border border-[#d9dfe8] px-2 py-1.5 sm:px-3 ${hide(i)} ${mark(r, i)}`}>{cell}</td>
              ))}
            </tr>
          ))}
          <tr className="font-bold">
            <td className="hidden border border-[#d9dfe8] sm:table-cell" />
            <td className="hidden border border-[#d9dfe8] px-3 py-1.5 sm:table-cell">TOTAL</td>
            <td className="border border-[#d9dfe8] px-2 py-1.5"><span className="sm:hidden">TOTAL</span></td>
            <td className="hidden border border-[#d9dfe8] sm:table-cell" />
            <td className="whitespace-nowrap border border-[#d9dfe8] px-2 py-1.5 sm:px-3">Rp 17.500.000</td>
            <td className="border border-[#d9dfe8]" />
          </tr>
        </tbody>
      </table>
    </div>
  );
}

function XmlFile() {
  const tag = (name: string, value: string, mark = "") => (
    <div className="whitespace-nowrap pl-4">
      <span className="text-[#9db7f5]">&lt;{name}&gt;</span>
      <span className={mark ? `rounded-sm px-1 font-semibold text-[#0b1f57] ${mark}` : "text-white"}>{value}</span>
      <span className="hidden text-[#9db7f5] sm:inline">&lt;/{name}&gt;</span>
    </div>
  );
  return (
    <div className="overflow-hidden rounded-md bg-[#0b1f57] text-white shadow-[0_24px_60px_-20px_rgba(6,20,66,.8)]">
      <div className="bg-[#071540] px-4 py-2 text-sm font-semibold">bppu_202601.xml</div>
      <div className="px-3 py-3 font-mono text-[10.5px] leading-6 sm:px-4 sm:text-[13px] sm:leading-7">
        <div className="text-[#9db7f5]">&lt;Bpu&gt;</div>
        {tag("CounterpartTin", "0012345678901000", MARK.npwp)}
        {tag("TaxObjectCode", "24-104-08")}
        {tag("TaxBase", "10000000", MARK.dpp)}
        {tag("Rate", "2")}
        {tag("WithholdingDate", "2026-01-31", MARK.tanggal)}
        <div className="text-[#9db7f5]">&lt;/Bpu&gt;</div>
      </div>
    </div>
  );
}

function FilesPicture() {
  const files = [
    { name: "PPh23_jan.xlsx", x: "left-[6%] top-6 -rotate-3" },
    { name: "rekap vendor.csv", x: "right-[6%] top-[4.75rem] rotate-2" },
    { name: "rekap pph jan FINAL (2).xlsx", x: "left-[10%] top-[8.25rem] -rotate-1" },
  ];
  return (
    <div className="relative h-52 overflow-hidden rounded-lg bg-[#dfe9ff]">
      {files.map((f) => (
        <div key={f.name} className={`absolute flex items-center gap-2 rounded bg-white py-2 pl-2 pr-4 text-sm font-semibold shadow-md ${f.x}`}>
          <span className="grid h-7 w-6 grid-cols-2 gap-px rounded-sm bg-[#1b7443] p-1">
            {[0, 1, 2, 3, 4, 5].map((i) => <span key={i} className="bg-white/90" />)}
          </span>
          {f.name}
        </div>
      ))}
    </div>
  );
}

function MatchPicture() {
  const pairs = [
    ["NPWP Vendor", "NPWP penerima", MARK.npwp],
    ["DPP", "DPP PPh", MARK.dpp],
    ["Tgl Bayar", "Tanggal pemotongan", MARK.tanggal],
  ];
  return (
    <div className="flex h-52 flex-col justify-center gap-4 rounded-lg bg-[#dfe9ff] px-5">
      {pairs.map(([from, to, mark]) => (
        <div key={from} className="flex items-center text-[13px] font-semibold">
          <span className={`whitespace-nowrap rounded px-2.5 py-2 ${mark}`}>{from}</span>
          <span className="h-0.5 min-w-4 flex-1 bg-[var(--primary)]" />
          <span className="whitespace-nowrap rounded bg-white px-2.5 py-2 shadow-sm">{to}</span>
        </div>
      ))}
    </div>
  );
}

function ResultPicture() {
  return (
    <div className="flex h-52 flex-col justify-center gap-3 rounded-lg bg-[#dfe9ff] px-5 text-sm">
      <div className="rounded border-l-4 border-[#c62828] bg-white px-3 py-2.5 shadow-sm">
        <p className="font-bold text-[#b01f1f]">Kolom wajib kosong</p>
        <p>Baris 5 di Excel, Nomor dokumen</p>
      </div>
      <div className="rounded border-l-4 border-[#1b7443] bg-white px-3 py-2.5 shadow-sm">
        <p className="font-bold text-[#1b7443]">Setelah diperbaiki: 0 kesalahan</p>
        <p>bppu_202601.xml siap didownload</p>
      </div>
    </div>
  );
}

function DecoderPhone() {
  return (
    <div className="mx-auto w-[280px] rounded-[2.6rem] bg-[#0a1433] p-2.5 shadow-[0_30px_60px_-20px_rgba(6,20,66,.6)]">
      <div className="flex h-[540px] flex-col overflow-hidden rounded-[2.1rem] bg-[var(--bg)] text-[13px] text-[var(--text)]">
        <div className="flex justify-center bg-white pt-2.5"><span className="h-5 w-20 rounded-full bg-[#0a1433]" /></div>
        <div className="flex items-center gap-2 border-b border-[var(--border)] bg-white px-4 py-3">
          <span className="flex h-6 w-6 items-center justify-center rounded-md bg-[var(--primary)] text-xs font-extrabold text-white">P</span>
          <span className="text-base font-extrabold text-[var(--primary)]">Pajakia</span>
        </div>
        <div className="flex-1 px-4 py-4">
          <p className="text-base font-bold">Apa arti error ini?</p>
          <p className="mt-1 leading-relaxed text-[var(--text-secondary)]">Tempel pesan error dari Coretax.</p>
          <p className="mt-1.5 rounded-lg border border-[var(--border)] bg-white px-3 py-2.5">Value cannot be null</p>
          <p className="mt-3 rounded-lg bg-[var(--primary)] py-2.5 text-center font-semibold text-white">Jelaskan error</p>
          <div className="mt-4 rounded-lg bg-white p-3.5 shadow-sm">
            <p className="text-sm font-bold">Ada kolom yang kosong</p>
            <p className="mt-1.5 leading-relaxed">Coretax menemukan kolom wajib yang tidak terisi di file XML.</p>
            <p className="mt-2.5 rounded bg-[#d9f6e5] p-2.5 leading-relaxed">
              <strong>Solusi:</strong> periksa setiap baris dan lengkapi kolom yang kosong.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

function ClientsPicture() {
  const clients = [
    { name: "PT Contoh Satu", note: "12 bukti potong", state: "XML siap", tone: "text-[#1b7443]" },
    { name: "CV Contoh Dua", note: "8 bukti potong", state: "XML siap", tone: "text-[#1b7443]" },
    { name: "PT Contoh Tiga", note: "Nomor dokumen kosong di baris 5", state: "1 kesalahan", tone: "text-[#b01f1f]" },
  ];
  return (
    <div className="rounded-lg bg-[#dfe9ff] p-5 sm:p-8">
      <div className="divide-y divide-[var(--border)] rounded-md bg-white px-5 shadow-md">
        {clients.map((c) => (
          <div key={c.name} className="flex items-center justify-between gap-4 py-4">
            <div>
              <p className="font-bold">{c.name}</p>
              <p className="text-sm text-[var(--text-secondary)]">{c.note}</p>
            </div>
            <p className={`shrink-0 text-sm font-bold ${c.tone}`}>{c.state}</p>
          </div>
        ))}
      </div>
      <p className="mt-4 rounded-md bg-[var(--primary)] py-3 text-center font-bold text-white">Download ZIP (2 XML)</p>
    </div>
  );
}

const STEPS = [
  { title: "Upload Excel dari klien", desc: "Susunan kolomnya boleh berbeda-beda. Tidak perlu disalin ke template dulu.", picture: <FilesPicture /> },
  { title: "Periksa pencocokan kolom", desc: "Pajakia menyarankan kolom yang sesuai. Anda yang memastikan sudah benar.", picture: <MatchPicture /> },
  { title: "Perbaiki, lalu download XML", desc: "Kesalahan ditunjukkan sampai ke baris Excel-nya. XML-nya Anda impor sendiri di Coretax.", picture: <ResultPicture /> },
];

export default function Home() {
  const navLink = `hidden text-sm font-semibold text-[var(--text-secondary)] hover:text-[var(--text)] sm:block ${focus}`;
  return (
    <div className="min-h-screen bg-white">
      <nav className="sticky top-0 z-50 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
          <PajakiaLogo size={28} />
          <div className="flex items-center gap-7">
            <Link href="#cara-kerja" className={navLink}>Cara Kerja</Link>
            <Link href="#coretax" className={navLink}>Error Coretax</Link>
            <Link href="/kalkulator" className={navLink}>Kalkulator</Link>
            <Link href="#harga" className={navLink}>Harga</Link>
            <Link href="/konsultan/coretax" className={`rounded-lg bg-[var(--primary)] px-4 py-2 text-sm font-bold text-white hover:bg-[var(--primary-dark)] ${focus}`}>
              Coba Gratis
            </Link>
          </div>
        </div>
      </nav>

      {/* The sheet and the XML hang over the bottom edge of the blue */}
      <header className="bg-[linear-gradient(to_bottom,var(--primary)_calc(100%-7rem),white_calc(100%-7rem))] text-white">
        <div className="mx-auto max-w-6xl px-6 pt-14 md:pt-20">
          <div className="grid gap-8 lg:grid-cols-[1.35fr_1fr] lg:items-end lg:gap-14">
            <h1 className="text-[2.6rem] font-extrabold leading-[1.05] tracking-[-0.03em] md:text-5xl lg:text-[4rem]">
              <span className="sm:block">Ubah Excel klien</span> <span className="sm:block">jadi XML Coretax.</span>
            </h1>
            <div>
              <p className="text-lg leading-relaxed">
                Untuk konsultan pajak yang setiap bulan menerima Excel dengan format berbeda-beda. Buat XML bukti potong BPPU dan
                BP21 langsung dari browser, tanpa daftar.
              </p>
              <div className="mt-6 flex flex-wrap gap-3">
                <Link href="/konsultan/coretax" className={`rounded-lg bg-white px-6 py-3.5 font-bold text-[var(--primary)] hover:bg-[#dfe9ff] ${focus} focus-visible:outline-white`}>
                  Buat XML Sekarang
                </Link>
                <Link href="/demo" className={`rounded-lg border-2 border-white px-6 py-3 font-bold hover:bg-[var(--primary-dark)] ${focus} focus-visible:outline-white`}>
                  Lihat Demo 3 Menit
                </Link>
              </div>
            </div>
          </div>

          <div role="img" aria-label="Contoh: baris Excel dari klien diubah menjadi file XML. NPWP, DPP, dan tanggal dirapikan ke format Coretax." className="mt-12 md:mt-16">
            <div className="lg:grid lg:grid-cols-12">
              <div className="lg:col-span-8 lg:col-start-1 lg:row-start-1"><ExcelSheet /></div>
              <div className="relative mt-4 ml-6 sm:ml-24 lg:col-span-6 lg:col-start-7 lg:row-start-1 lg:ml-0 lg:mt-40"><XmlFile /></div>
            </div>
          </div>
          <p className="mt-5 text-sm text-[var(--text-secondary)]">Contoh dengan data fiktif. Warna yang sama menunjukkan data yang sama.</p>
        </div>
      </header>

      <section className="mx-auto max-w-6xl scroll-mt-20 px-6 py-24" id="cara-kerja">
        <h2 className="max-w-2xl text-3xl font-extrabold tracking-tight md:text-4xl">Tiga langkah dari file klien ke XML</h2>
        <ol className="mt-12 grid gap-12 lg:grid-cols-3 lg:gap-8">
          {STEPS.map((step, i) => (
            <li key={step.title} className="sm:grid sm:grid-cols-2 sm:items-center sm:gap-8 lg:block">
              <div aria-hidden="true">{step.picture}</div>
              <div className="mt-5 sm:mt-0 lg:mt-5">
                <h3 className="text-xl font-bold">{i + 1}. {step.title}</h3>
                <p className="mt-2 leading-relaxed text-[var(--text-secondary)]">{step.desc}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <section className="scroll-mt-16 bg-[#dfe9ff]" id="coretax">
        <div className="mx-auto grid max-w-6xl items-center gap-14 px-6 py-20 md:grid-cols-[1.25fr_1fr]">
          <div>
            <h2 className="text-3xl font-extrabold tracking-tight md:text-5xl md:leading-[1.1]">Coretax error. Langsung tahu solusinya.</h2>
            <p className="mt-5 max-w-lg text-lg leading-relaxed">
              Tempel pesan error dari Coretax. Untuk error yang sudah dikenal, Pajakia menjelaskan artinya dan cara memperbaikinya
              dalam bahasa Indonesia.
            </p>
            <dl className="mt-10 max-w-lg space-y-7">
              <div>
                <dt className="font-bold">Tanpa Pajakia</dt>
                <dd className="mt-2">
                  <span className="block rounded bg-white px-4 py-3 font-mono text-[15px] text-[#b01f1f]">Value cannot be null</span>
                  <span className="mt-2 block">Kolom apa? Baris yang mana? Anda mencari sendiri.</span>
                </dd>
              </div>
              <div>
                <dt className="font-bold">Dengan Pajakia</dt>
                <dd className="mt-2">
                  <span className="block rounded bg-[#1b7443] px-4 py-3 text-[15px] font-semibold text-white">Ada kolom yang kosong</span>
                  <span className="mt-2 block">Periksa file XML-nya di Validator untuk melihat kolom dan bukti potong yang bermasalah.</span>
                </dd>
              </div>
            </dl>
            <Link href="/konsultan/coretax#decoder" className={`mt-10 inline-block rounded-lg bg-[var(--primary)] px-6 py-3.5 font-bold text-white hover:bg-[var(--primary-dark)] ${focus}`}>
              Cari Arti Error Saya
            </Link>
          </div>
          <div role="img" aria-label="Error Decoder Pajakia di layar ponsel, menjelaskan error Value cannot be null."><DecoderPhone /></div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-6 py-24">
        <div className="grid items-center gap-12 lg:grid-cols-2">
          <div>
            <h2 className="text-3xl font-extrabold tracking-tight md:text-4xl">Banyak klien, sekali kerja</h2>
            <p className="mt-5 max-w-lg text-lg leading-relaxed text-[var(--text-secondary)]">
              Pilih semua Excel klien sekaligus. Anda langsung melihat klien mana yang siap dan mana yang datanya perlu diperbaiki.
              Semua XML yang siap didownload dalam satu ZIP.
            </p>
            <Link href="/konsultan/coretax#banyak-klien" className={`mt-8 inline-block rounded-lg bg-[var(--primary)] px-6 py-3.5 font-bold text-white hover:bg-[var(--primary-dark)] ${focus}`}>
              Coba Banyak Klien
            </Link>
          </div>
          <div role="img" aria-label="Contoh daftar klien: dua XML siap, satu klien perlu memperbaiki nomor dokumen."><ClientsPicture /></div>
        </div>
        <dl className="mt-20 grid gap-10 border-t border-[var(--border)] pt-12 md:grid-cols-2">
          <div>
            <dt className="text-lg font-bold">Validator</dt>
            <dd className="mt-1 leading-relaxed text-[var(--text-secondary)]">
              Sudah punya file XML? Temukan kolom kosong, kode objek pajak yang salah, dan NPWP yang rusak sebelum upload.
            </dd>
          </div>
          <div>
            <dt className="text-lg font-bold">
              <Link href="/kalkulator" className={`text-[var(--primary)] underline underline-offset-4 ${focus}`}>Kalkulator PPh 21</Link>
            </dt>
            <dd className="mt-1 leading-relaxed text-[var(--text-secondary)]">Hitung PPh 21 setahun lengkap dengan rincian per lapisan tarif.</dd>
          </div>
        </dl>
      </section>

      <section className="scroll-mt-16 bg-[var(--bg)]" id="harga">
        <div className="mx-auto max-w-6xl px-6 py-24">
          <h2 className="text-3xl font-extrabold tracking-tight md:text-4xl">Harga menurut jumlah klien</h2>
          <p className="mt-4 max-w-2xl text-lg text-[var(--text-secondary)]">
            Gratis 14 hari. Semua paket memakai alat yang sama. Perbedaannya hanya jumlah klien.
          </p>
          <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-4 lg:items-center">
            {PLANS.map((plan) => (
              <div key={plan.name} className={plan.featured ? "rounded-xl bg-[var(--primary)] p-6 text-white lg:py-12" : "rounded-xl border border-[var(--border)] bg-white p-6"}>
                <h3 className="text-lg font-bold">{plan.name}</h3>
                {plan.featured && <p className="mt-1 text-sm">Cocok untuk kantor konsultan kecil</p>}
                <p className="mt-4 text-4xl font-extrabold tracking-tight">{plan.price}</p>
                <p className="text-sm">per bulan</p>
                <p className="mt-4 font-semibold">{plan.clients}</p>
                <Link
                  href={`https://wa.me/628131102445?text=${encodeURIComponent(`Halo Pajakia, saya konsultan pajak dan mau coba gratis 14 hari paket ${plan.name}.`)}`}
                  className={`mt-6 block rounded-lg py-3 text-center text-sm font-bold ${focus} ${
                    plan.featured
                      ? "bg-white text-[var(--primary)] hover:bg-[#dfe9ff] focus-visible:outline-[var(--primary)]"
                      : "border-2 border-[var(--primary)] text-[var(--primary)] hover:bg-[#dfe9ff]"
                  }`}
                >
                  Coba 14 Hari Gratis
                </Link>
              </div>
            ))}
          </div>
          <p className="mt-8 text-sm text-[var(--text-secondary)]">
            File XML mengikuti struktur template resmi DJP. Coba dulu dengan satu bukti potong.
          </p>
        </div>
      </section>

      <section className="bg-[var(--primary)] text-white">
        <div className="mx-auto flex max-w-6xl flex-col gap-8 px-6 py-20 md:flex-row md:items-center md:justify-between">
          <div className="max-w-2xl">
            <h2 className="text-3xl font-extrabold tracking-tight md:text-4xl">Coba sendiri dalam 3 menit</h2>
            <p className="mt-3 text-lg">Ikuti demo dengan data contoh, tanpa daftar dan tanpa janji temu.</p>
          </div>
          <Link href="/demo" className={`shrink-0 self-start rounded-lg bg-white px-7 py-4 text-lg font-bold text-[var(--primary)] hover:bg-[#dfe9ff] md:self-auto ${focus} focus-visible:outline-white`}>
            Mulai Demo Mandiri
          </Link>
        </div>
      </section>

      <footer className="bg-white">
        <div className="mx-auto flex max-w-6xl flex-col gap-6 px-6 py-12 md:flex-row md:items-center md:justify-between">
          <div>
            <PajakiaLogo size={24} />
            <p className="mt-2 text-sm text-[var(--text-secondary)]">
              Alat bantu Coretax untuk konsultan pajak. Bukan produk DJP dan bukan pengganti konsultan pajak berlisensi.
            </p>
          </div>
          <div className="flex gap-6 text-sm text-[var(--text-secondary)]">
            <Link href="/kalkulator" className="hover:text-[var(--text)]">Kalkulator</Link>
            <Link href="https://wa.me/628131102445" className="hover:text-[var(--text)]">WhatsApp</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}

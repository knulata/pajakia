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

const TOOLS = [
  {
    title: "Excel ke XML",
    desc: "Buat file impor BPPU dan BP21 dengan struktur template resmi DJP. NPWP 15 digit, format rupiah, dan tanggal dirapikan.",
  },
  {
    title: "Validator",
    desc: "Temukan kolom kosong, kode objek pajak yang salah, dan NPWP yang rusak sebelum file diupload ke Coretax.",
  },
  {
    title: "Error Decoder",
    desc: "Tempel pesan error Coretax dan dapatkan penjelasan serta langkah perbaikannya dalam bahasa Indonesia.",
  },
  {
    title: "Kalkulator PPh 21",
    desc: "Hitung PPh 21 setahun lengkap dengan rincian per lapisan tarif.",
  },
];

const PLANNED = [
  "Memproses file banyak klien sekaligus",
  "Memakai format Excel Anda sendiri",
  "Rekonsiliasi bukti potong",
  "Akun dan penyimpanan data klien",
  "Dokumen masuk lewat WhatsApp",
  "e-Faktur dan bukti potong lainnya",
];

const PLANS = [
  { name: "Starter", price: "Rp 299rb", clients: "Hingga 10 klien" },
  { name: "Pro", price: "Rp 599rb", clients: "Hingga 25 klien" },
  { name: "Business", price: "Rp 999rb", clients: "Hingga 50 klien" },
  { name: "Enterprise", price: "Rp 1,5jt", clients: "Hingga 100+ klien" },
];

export default function Home() {
  return (
    <div className="min-h-screen">
      {/* Nav */}
      <nav className="sticky top-0 z-50 border-b border-[var(--border)] bg-white/80 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
          <PajakiaLogo size={28} />
          <div className="flex items-center gap-6">
            <Link href="/kalkulator" className="hidden sm:block text-sm font-medium text-[var(--text-secondary)] hover:text-[var(--text)]">
              Kalkulator
            </Link>
            <Link href="#cara-kerja" className="hidden sm:block text-sm font-medium text-[var(--text-secondary)] hover:text-[var(--text)]">
              Cara Kerja
            </Link>
            <Link href="#coretax" className="hidden sm:flex items-center gap-1 text-sm font-medium text-[var(--text-secondary)] hover:text-[var(--text)]">
              Coretax
            </Link>
            <Link href="#harga" className="hidden sm:block text-sm font-medium text-[var(--text-secondary)] hover:text-[var(--text)]">
              Harga
            </Link>
            <Link
              href="/konsultan/coretax"
              className="rounded-lg bg-[var(--primary)] px-4 py-2 text-sm font-semibold text-white hover:bg-[var(--primary-dark)]"
            >
              Buka Alat
            </Link>
          </div>
        </div>
      </nav>

      <section className="mx-auto grid max-w-6xl items-center gap-12 px-6 py-16 md:grid-cols-2 md:py-20">
        <div>
          <h1 className="mb-6 text-4xl font-extrabold leading-tight tracking-tight md:text-5xl lg:text-6xl">
            Coretax error.
            <br />
            <span className="text-[var(--primary)]">Langsung tahu solusinya.</span>
          </h1>
          <p className="mb-8 text-lg text-[var(--text-secondary)]">
            Alat bantu Coretax untuk konsultan pajak: ubah Excel bukti potong menjadi XML, periksa sebelum upload, dan pahami
            pesan error. Tanpa daftar, langsung dari browser.
          </p>
          <div className="flex flex-col gap-4 sm:flex-row">
            <Link
              href="/demo"
              className="rounded-xl bg-[var(--primary)] px-8 py-4 text-center text-lg font-bold text-white hover:bg-[var(--primary-dark)]"
            >
              Lihat Demo 3 Menit
            </Link>
            <Link
              href="/konsultan/coretax"
              className="rounded-xl border-2 border-[var(--border)] px-8 py-4 text-center text-lg font-bold hover:border-[var(--primary)] hover:text-[var(--primary)]"
            >
              Buka Alat Coretax
            </Link>
          </div>
        </div>

        <div className="rounded-2xl border border-[var(--border)] bg-white p-6 text-sm">
          <p className="font-semibold text-[var(--text-secondary)]">Pesan dari Coretax</p>
          <p className="mt-2 rounded-lg bg-red-50 p-3 font-mono text-red-800">Value cannot be null</p>
          <p className="mt-6 font-semibold text-[var(--text-secondary)]">Penjelasan Pajakia</p>
          <div className="mt-2 rounded-lg bg-blue-50 p-4">
            <p className="font-bold">Ada kolom yang kosong</p>
            <p className="mt-1">Coretax menemukan kolom wajib yang tidak terisi di file XML.</p>
            <p className="mt-3">
              <strong>Solusi:</strong> periksa setiap baris dan lengkapi kolom yang kosong.
            </p>
          </div>
        </div>
      </section>

      <section className="border-y border-[var(--border)] bg-white" id="coretax">
        <div className="mx-auto max-w-6xl px-6 py-20">
          <h2 className="mb-10 text-3xl font-extrabold">Yang bisa dipakai hari ini</h2>
          <div className="grid gap-x-12 gap-y-8 md:grid-cols-2">
            {TOOLS.map((tool) => (
              <div key={tool.title} className="border-t-2 border-[var(--primary)] pt-4">
                <h3 className="text-lg font-bold">{tool.title}</h3>
                <p className="mt-1 text-[var(--text-secondary)]">{tool.desc}</p>
              </div>
            ))}
          </div>
          <p className="mt-10 rounded-xl border border-yellow-300 bg-yellow-50 p-4 text-sm text-yellow-900">
            <strong>Pajakia masih versi pilot.</strong> File XML mengikuti struktur template DJP, tetapi belum diuji dengan impor
            langsung ke Coretax. Kami mencari konsultan pajak untuk mengujinya bersama.
          </p>
        </div>
      </section>

      <section className="mx-auto grid max-w-6xl gap-12 px-6 py-20 md:grid-cols-2" id="cara-kerja">
        <div>
          <h2 className="mb-6 text-3xl font-extrabold">Cara kerja</h2>
          <ol className="list-decimal space-y-4 pl-5">
            <li>Isi template Excel BPPU atau BP21, lalu pilih filenya.</li>
            <li>Pajakia merapikan format dan menunjukkan baris yang perlu diperbaiki.</li>
            <li>Download XML, lalu impor sendiri di Coretax.</li>
            <li>Kalau ditolak, tempel pesan errornya di Error Decoder.</li>
          </ol>
        </div>
        <div>
          <h2 className="mb-6 text-3xl font-extrabold">Sedang direncanakan</h2>
          <ul className="list-disc space-y-2 pl-5 text-[var(--text-secondary)]">
            {PLANNED.map((item) => <li key={item}>{item}</li>)}
          </ul>
          <p className="mt-4 text-sm">Belum tersedia. Urutannya ditentukan oleh masukan peserta pilot.</p>
        </div>
      </section>

      <section className="border-y border-[var(--border)] bg-white" id="harga">
        <div className="mx-auto max-w-6xl px-6 py-20">
          <h2 className="text-3xl font-extrabold">Harga</h2>
          <p className="mb-10 mt-3 max-w-2xl text-[var(--text-secondary)]">
            Gratis 14 hari. Selama pilot, semua paket memakai alat yang sama seperti di atas; perbedaannya hanya jumlah klien.
          </p>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {PLANS.map((plan) => (
              <div key={plan.name} className="rounded-xl border border-[var(--border)] p-6">
                <h3 className="font-bold">{plan.name}</h3>
                <div className="mt-2 text-2xl font-extrabold">
                  {plan.price}
                  <span className="text-sm font-normal text-[var(--text-secondary)]">/bulan</span>
                </div>
                <p className="mt-1 text-sm">{plan.clients}</p>
                <Link
                  href={`https://wa.me/628131102445?text=${encodeURIComponent(`Halo Pajakia, saya konsultan pajak dan mau coba pilot paket ${plan.name}.`)}`}
                  className="mt-5 block rounded-lg border border-[var(--border)] py-2.5 text-center text-sm font-semibold hover:border-[var(--primary)] hover:text-[var(--primary)]"
                >
                  Ikut pilot
                </Link>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-6 py-20 text-center">
        <h2 className="mb-4 text-4xl font-extrabold">Coba sendiri dalam 3 menit</h2>
        <p className="mx-auto mb-8 max-w-xl text-lg text-[var(--text-secondary)]">
          Lihat cara Pajakia menjelaskan error Coretax, merapikan data, dan menemukan kesalahan sebelum upload.
        </p>
        <Link
          href="/demo"
          className="inline-block rounded-xl bg-[var(--primary)] px-10 py-5 text-xl font-bold text-white hover:bg-[var(--primary-dark)]"
        >
          Mulai Demo Mandiri
        </Link>
      </section>

      <footer className="border-t border-[var(--border)] bg-white">
        <div className="mx-auto flex max-w-6xl flex-col gap-6 px-6 py-12 md:flex-row md:items-center md:justify-between">
          <div>
            <PajakiaLogo size={24} />
            <p className="mt-2 text-sm text-[var(--text-secondary)]">
              Alat bantu Coretax untuk konsultan pajak. Bukan produk DJP dan bukan pengganti konsultan pajak berlisensi.
            </p>
          </div>
          <div className="flex gap-6 text-sm text-[var(--text-secondary)]">
            <Link href="/kalkulator" className="hover:text-[var(--text)]">Kalkulator</Link>
            <Link href="/konsultan" className="hover:text-[var(--text)]">Dashboard</Link>
            <Link href="https://wa.me/628131102445" className="hover:text-[var(--text)]">WhatsApp</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}

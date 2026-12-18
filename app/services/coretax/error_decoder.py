"""Decode Coretax error messages — paste the cryptic message, get the fix.

Coretax often returns errors like:
- "ERR-7823: Submission rejected"
- "Invalid NPWP format in row 14"
- "File contains forbidden characters"

This module maps known error patterns to plain-language explanations and fixes.
"""

import re
from dataclasses import dataclass


@dataclass
class DecodedError:
    code: str
    title: str
    explanation: str
    fix: str
    severity: str  # "critical" | "warning" | "info"
    auto_fixable: bool


# Pattern → DecodedError mapping. Order matters (most specific first).
# Gaps are bounded: chained ".*" backtracks badly on long pasted text.
ERROR_PATTERNS: list[tuple[str, DecodedError]] = [
    (
        # https://news.ddtc.co.id/berita/nasional/1818523/
        r"(?i)value cannot be null",
        DecodedError(
            code="VALUE_NULL",
            title="Ada kolom yang kosong",
            explanation="Coretax menemukan kolom wajib yang tidak terisi di file XML. Karakter khusus juga bisa menjadi penyebab.",
            fix="Periksa setiap baris dan lengkapi kolom yang kosong. Validator Pajakia menunjukkan baris dan kolomnya.",
            severity="critical",
            auto_fixable=False,
        ),
    ),
    (
        r"(?i)pph.{0,80}(tidak sesuai|mismatch).{0,80}(dpp|tarif)|(dpp|tarif).{0,80}tidak sesuai",
        DecodedError(
            code="TAX_MISMATCH",
            title="PPh tidak sesuai dengan DPP dan tarif",
            explanation="PPh yang dipotong berbeda dari hasil DPP dikali tarif.",
            fix="Periksa DPP, tarif, dan pembulatan pada baris yang disebutkan.",
            severity="critical",
            auto_fixable=False,
        ),
    ),
    (
        r"(?i)npwp.{0,80}15.{0,80}digit|npwp.{0,80}length.{0,80}15",
        DecodedError(
            code="NPWP_OLD_FORMAT",
            title="NPWP masih format 15 digit lama",
            explanation="Sejak 2024, Coretax wajib NPWP 16 digit. NPWP 15 digit perlu ditambah angka 0 di depan.",
            fix="Tambahkan 0 di depan NPWP, lalu upload ulang. Generator XML Pajakia melakukan ini untuk Anda.",
            severity="critical",
            auto_fixable=True,
        ),
    ),
    (
        r"(?i)scientific.{0,80}notation|1\.\d+e\+",
        DecodedError(
            code="EXCEL_SCIENTIFIC",
            title="Excel mengubah NPWP jadi notasi ilmiah",
            explanation="Excel mengubah angka panjang (NPWP, NIK) ke format seperti 1.23E+15, dan sebagian digitnya hilang.",
            fix="Format kolom NPWP/NIK sebagai 'Text', lalu ketik ulang nomornya dari dokumen asli. Digit yang hilang tidak bisa dipulihkan.",
            severity="critical",
            auto_fixable=False,
        ),
    ),
    (
        r"(?i)forbidden.{0,80}character|invalid.{0,80}character|illegal.{0,80}character",
        DecodedError(
            code="FORBIDDEN_CHAR",
            title="Karakter terlarang dalam data",
            explanation="Karakter khusus seperti ' \" < > & atau baris baru di dalam sel dapat menggagalkan impor.",
            fix="Hapus karakter khusus dari data, terutama nomor dokumen, lalu buat ulang XML.",
            severity="critical",
            auto_fixable=False,
        ),
    ),
    (
        r"(?i)file.{0,80}too.{0,80}large|exceeds.{0,80}size.{0,80}limit",
        DecodedError(
            code="FILE_TOO_LARGE",
            title="File terlalu besar",
            explanation="Ukuran file melebihi batas upload Coretax.",
            fix="Pisahkan bukti potong menjadi beberapa file yang lebih kecil.",
            severity="critical",
            auto_fixable=False,
        ),
    ),
    (
        r"(?i)duplicate.{0,80}nomor|nomor.{0,80}duplicate|nomor bukti.{0,80}sudah ada",
        DecodedError(
            code="DUPLICATE_NOMOR",
            title="Nomor bukti potong duplikat",
            explanation="Setiap nomor bukti potong harus unik dalam satu masa pajak.",
            fix="Cek apakah bukti potong ini sudah pernah diupload, lalu hapus baris yang ganda.",
            severity="critical",
            auto_fixable=False,
        ),
    ),
    (
        r"(?i)invalid.{0,80}date|format.{0,80}tanggal|date.{0,80}format",
        DecodedError(
            code="INVALID_DATE",
            title="Format tanggal salah",
            explanation="File XML memakai format YYYY-MM-DD (contoh: 2025-12-31), bukan DD/MM/YYYY.",
            fix="Ubah tanggal ke format YYYY-MM-DD. Generator XML Pajakia mengubah DD/MM/YYYY untuk Anda.",
            severity="critical",
            auto_fixable=True,
        ),
    ),
    (
        r"(?i)kode.{0,80}objek.{0,80}pajak|kop.{0,80}invalid|invalid.{0,80}tax.{0,80}code",
        DecodedError(
            code="INVALID_KOP",
            title="Kode Objek Pajak tidak valid",
            explanation="Kode Objek Pajak harus format XX-XXX-XX (contoh: 21-100-01 untuk gaji karyawan).",
            fix="Cek kode di template resmi DJP, dan pastikan jenis formulirnya benar. Validator Pajakia memeriksa kode BPPU dan BP21.",
            severity="critical",
            auto_fixable=False,
        ),
    ),
    (
        r"(?i)session.{0,80}expired|timeout|sesi.{0,80}berakhir",
        DecodedError(
            code="SESSION_EXPIRED",
            title="Sesi Coretax kedaluwarsa",
            explanation="Sesi Coretax berakhir karena terlalu lama tidak aktif. Isian yang belum disimpan bisa hilang.",
            fix="Login ulang, lalu cek menu konsep/draft. Simpan konsep secara berkala saat mengisi.",
            severity="warning",
            auto_fixable=False,
        ),
    ),
    (
        r"(?i)maintenance|sedang dalam pemeliharaan|service.{0,80}unavailable|503",
        DecodedError(
            code="MAINTENANCE",
            title="Coretax sedang maintenance",
            explanation="Layanan Coretax sedang tidak tersedia. File Anda belum tentu salah.",
            fix="Jangan ubah data dulu. Coba lagi beberapa saat kemudian, dan cek pengumuman di pajak.go.id.",
            severity="warning",
            auto_fixable=False,
        ),
    ),
    (
        r"(?i)faktur.{0,80}tidak.{0,80}muncul|data.{0,80}tidak.{0,80}tampil|missing.{0,80}data",
        DecodedError(
            code="DATA_NOT_DISPLAYED",
            title="Data faktur tidak muncul setelah upload",
            explanation="Data bisa saja sudah terupload tetapi belum tampil di daftar.",
            fix="Tunggu 5-10 menit, refresh halaman. Jika tetap tidak muncul, cek di menu 'Riwayat Upload'. Jangan upload ulang sebelum mengeceknya.",
            severity="warning",
            auto_fixable=False,
        ),
    ),
    (
        r"(?i)e-?bupot|bukti.{0,80}potong",
        DecodedError(
            code="EBUPOT_GENERIC",
            title="Error pada upload e-Bupot",
            explanation="Error spesifik tidak terdeteksi dari pesan. Kemungkinan penyebab: format XML salah, NPWP invalid, atau kode objek pajak tidak dikenal.",
            fix="Periksa file XML BPPU atau BP21 Anda di Validator Pajakia.",
            severity="warning",
            auto_fixable=False,
        ),
    ),
    (
        r"(?i)e-?faktur",
        DecodedError(
            code="EFAKTUR_GENERIC",
            title="Error pada upload e-Faktur",
            explanation="Error spesifik tidak terdeteksi. Kemungkinan: nomor faktur salah format, NPWP pembeli invalid, atau DPP/PPN tidak konsisten.",
            fix="Periksa nomor faktur, NPWP pembeli, serta DPP dan PPN di converter e-Faktur DJP. Validator Pajakia belum mendukung e-Faktur.",
            severity="warning",
            auto_fixable=False,
        ),
    ),
]


def decode_error_code(error_message: str) -> DecodedError | None:
    """Try to match an error message to a known pattern.

    Returns None if no pattern matches.
    """
    if not error_message:
        return None

    msg = error_message.strip()

    for pattern, decoded in ERROR_PATTERNS:
        if re.search(pattern, msg):
            return decoded

    return None


def suggest_fix(error_message: str) -> dict:
    """Decode an error and return a JSON-friendly dict with the fix.

    Returns a generic "unknown" response if the error doesn't match any known pattern.
    """
    decoded = decode_error_code(error_message)

    if decoded:
        return {
            "matched": True,
            "code": decoded.code,
            "title": decoded.title,
            "explanation": decoded.explanation,
            "fix": decoded.fix,
            "severity": decoded.severity,
            "auto_fixable": decoded.auto_fixable,
            "original_message": error_message,
        }

    return {
        "matched": False,
        "code": "UNKNOWN",
        "title": "Error tidak dikenal",
        "explanation": "Pesan error ini belum ada dalam database Pajakia.",
        "fix": "Coba: 1) Cek format file, 2) Validasi NPWP, 3) Hubungi support Pajakia dengan screenshot error ini.",
        "severity": "warning",
        "auto_fixable": False,
        "original_message": error_message,
    }

"""e-Bupot import XML in DJP's official format, for BPPU and BP21.

Element names, their order and the code lists come from DJP's own converters
("BPPU Excel to XML v.3" and "BP21 Excel to XML v.4"). Generation and
validation share one rule set, so a file we generate is checked the same way
as a file the user uploads.

Identity numbers are never guessed: Excel drops digits from long numbers, and a
repaired NPWP can look valid while belonging to somebody else.
"""

import re
from dataclasses import asdict, dataclass, field
from datetime import date, datetime
from decimal import Decimal
from xml.etree import ElementTree as ET
from xml.sax.saxutils import escape

from app.services.coretax.reference import BP21_CODES, BPPU_CODES

DOCUMENT_TYPES = (
    "Announcement", "CommercialInvoice", "Contract", "CurrentAccount", "Decree",
    "DeedOfEngagement", "DeedOfGeneral", "Other", "OtherFacilityDoc", "PaymentProof",
    "StatementLetter", "TaxInvoice", "TaxRegulationDoc", "TradeConfirmation",
)
# Indonesian names, as listed in DJP's templates, plus the everyday word "invoice"
DOCUMENT_NAMES = {
    "pengumuman": "Announcement", "surat tagihan": "CommercialInvoice", "invoice": "CommercialInvoice",
    "kontrak": "Contract", "jasa giro": "CurrentAccount", "akta perjanjian": "DeedOfEngagement",
    "akta rups": "DeedOfGeneral", "lainnya": "Other", "dokumen fasilitas lainnya": "OtherFacilityDoc",
    "bukti pembayaran": "PaymentProof", "surat pernyataan": "StatementLetter", "faktur pajak": "TaxInvoice",
    "dokumen perpajakan": "TaxRegulationDoc",
}
PTKP_STATUSES = ("TK/0", "TK/1", "TK/2", "TK/3", "K/0", "K/1", "K/2", "K/3")
PAYMENT_OPTIONS = ("N/A", "Imprest", "Direct")
MAX_RECORDS = 5000
MAX_XML_CHARS = 4_000_000
MAX_LISTED_ISSUES = 200  # per severity; the counts stay exact
# Plain decimals only: formatting "1e999999999" would expand to gigabytes
PLAIN_NUMBER = re.compile(r"-?[0-9]{1,20}(\.[0-9]{1,20})?")
ARTICLE_17_RATES = {Decimal(r) for r in (5, 15, 25, 30, 35)}
MONTHS = {
    name: i
    for i, names in enumerate(
        ("jan januari", "feb februari", "mar maret", "apr april", "mei", "jun juni", "jul juli",
         "agu agt agustus", "sep september", "okt oktober", "nov november", "des desember"), 1)
    for name in names.split()
}


@dataclass(frozen=True)
class Form:
    root: str
    list_tag: str
    item: str
    facilities: tuple[str, ...]
    # (XML element, column in our Excel template), in DJP's order
    fields: tuple[tuple[str, str], ...]


FORMS = {
    "bppu": Form(
        "BpuBulk", "ListOfBpu", "Bpu",
        ("N/A", "TaxExAr22", "TaxExAr23", "TaxExIntDep", "TaxExIntPhtb", "DTP", "PP23", "ETC"),
        (
            ("TaxPeriodMonth", "masa_pajak"),
            ("TaxPeriodYear", "tahun_pajak"),
            ("CounterpartTin", "npwp_penerima"),
            ("IDPlaceOfBusinessActivityOfIncomeRecipient", "id_tku_penerima"),
            ("TaxCertificate", "fasilitas"),
            ("TaxObjectCode", "kode_objek_pajak"),
            ("TaxBase", "dpp"),
            ("Rate", "tarif"),
            ("Document", "jenis_dokumen"),
            ("DocumentNumber", "nomor_dokumen"),
            ("DocumentDate", "tanggal_dokumen"),
            ("IDPlaceOfBusinessActivity", "id_tku_pemotong"),
            ("GovTreasurerOpt", "opsi_pembayaran"),
            ("SP2DNumber", "nomor_sp2d"),
            ("WithholdingDate", "tanggal_pemotongan"),
        ),
    ),
    "bp21": Form(
        "Bp21Bulk", "ListOfBp21", "Bp21",
        ("N/A", "TaxExAr21", "DTP", "ETC"),
        (
            ("TaxPeriodMonth", "masa_pajak"),
            ("TaxPeriodYear", "tahun_pajak"),
            ("CounterpartTin", "npwp_penerima"),
            ("IDPlaceOfBusinessActivityOfIncomeRecipient", "id_tku_penerima"),
            ("StatusTaxExemption", "status_ptkp"),
            ("TaxCertificate", "fasilitas"),
            ("TaxObjectCode", "kode_objek_pajak"),
            ("Gross", "penghasilan_bruto"),
            ("Deemed", "deemed"),
            ("Rate", "tarif"),
            ("Document", "jenis_dokumen"),
            ("DocumentNumber", "nomor_dokumen"),
            ("DocumentDate", "tanggal_dokumen"),
            ("IDPlaceOfBusinessActivity", "id_tku_pemotong"),
            ("WithholdingDate", "tanggal_pemotongan"),
        ),
    ),
}

# Every check we run: key -> (label, how to fix it)
CHECKS = {
    "XML_UNREADABLE": ("File bukan XML yang valid", "Buat ulang file XML, lalu coba lagi."),
    "WRONG_FORMAT": ("Struktur file tidak sesuai format impor DJP",
                     "Gunakan format BpuBulk (BPPU) atau Bp21Bulk (BP21)."),
    "NO_RECORDS": ("Tidak ada bukti potong di dalam file", "Isi minimal satu baris data."),
    "TOO_MANY_RECORDS": (f"Lebih dari {MAX_RECORDS} bukti potong dalam satu file", "Bagi menjadi beberapa file."),
    "FIELD_EMPTY": ("Kolom wajib kosong", "Lengkapi kolom ini. Kolom kosong dapat menggagalkan impor."),
    "ID_DAMAGED": ("Nomor rusak karena Excel (notasi ilmiah)",
                   "Digit yang hilang tidak bisa dipulihkan. Format kolom sebagai Text, lalu ketik ulang nomornya."),
    "ID_INVALID": ("NPWP/NIK harus 16 digit", "Periksa nomor pada dokumen asli. NPWP lama boleh 15 digit."),
    "TKU_INVALID": ("ID TKU harus 22 digit", "Isi 22 digit, atau kosongkan untuk memakai 16 digit NPWP + 000000."),
    "TKU_MISMATCH": ("ID TKU tidak diawali NPWP/NIK yang sama", "Pastikan ID TKU milik wajib pajak yang benar."),
    "PERIOD_INVALID": ("Masa atau tahun pajak tidak valid", "Masa harus 1-12 dan tahun harus 4 digit."),
    "DATE_INVALID": ("Tanggal tidak valid", "Gunakan format DD/MM/YYYY atau YYYY-MM-DD."),
    "DATE_BEFORE_PERIOD": ("Tanggal pemotongan sebelum masa pajak",
                           "Tanggal pemotongan tidak boleh lebih awal dari masa pajak bukti potong."),
    "AMOUNT_INVALID": ("Nilai harus angka lebih dari 0", "Periksa nilai rupiah pada baris ini."),
    "RATE_INVALID": ("Tarif atau deemed harus angka 0-100", "Isi dalam persen, misalnya 2 atau 2,5."),
    "RATE_UNUSUAL": ("Tarif atau deemed berbeda dari referensi DJP",
                     "Pastikan tarif benar, misalnya karena fasilitas atau penerima tanpa NPWP."),
    "CODE_UNKNOWN": ("Kode objek pajak tidak ada di template DJP untuk formulir ini",
                     "Periksa kode, dan pastikan Anda memilih formulir yang benar (BPPU atau BP21)."),
    "CHOICE_INVALID": ("Isian tidak ada di daftar pilihan DJP", "Gunakan salah satu kode pada template DJP."),
    "INVOICE_NUMBER": ("Nomor faktur pajak tidak lazim", "Untuk TaxInvoice, isi nomor faktur pajak yang valid (angka saja)."),
    "SPECIAL_CHARACTER": ("Ada karakter khusus", "Karakter seperti & < > ' \" dapat menggagalkan impor. Sebaiknya dihapus."),
    "SP2D_MISSING": ("Nomor SP2D wajib untuk pembayaran Direct", "Isi nomor SP2D, atau ubah opsi pembayaran."),
    "POSSIBLE_DUPLICATE": ("Baris ini sama dengan baris lain", "Pastikan bukti potong tidak tercatat dua kali."),
}


@dataclass
class Issue:
    severity: str  # "error" | "warning"
    code: str
    label: str
    fix: str
    row: int | None = None
    field: str | None = None
    value: str | None = None


@dataclass
class Result:
    kind: str | None = None
    total_records: int = 0
    errors: list[Issue] = field(default_factory=list)
    warnings: list[Issue] = field(default_factory=list)
    error_count: int = 0
    warning_count: int = 0

    @property
    def is_valid(self) -> bool:
        return self.error_count == 0

    def add(self, code: str, row: int | None = None, name: str | None = None, value: str | None = None,
            warning: bool = False) -> None:
        label, fix = CHECKS[code]
        if warning:
            self.warning_count += 1
        else:
            self.error_count += 1
        target = self.warnings if warning else self.errors
        if len(target) < MAX_LISTED_ISSUES:
            shown = value[:100] if value else None
            target.append(Issue("warning" if warning else "error", code, label, fix, row, name, shown))

    def to_dict(self) -> dict:
        return {
            "is_valid": self.is_valid,
            "kind": self.kind,
            "total_records": self.total_records,
            "error_count": self.error_count,
            "warning_count": self.warning_count,
            "errors": [asdict(i) for i in self.errors],
            "warnings": [asdict(i) for i in self.warnings],
        }


# ── Normalising spreadsheet values ──
# Each returns the official form, or the original text when it cannot be
# converted safely. Validation then reports that text to the user.

def _text(value) -> str:
    if value is None or isinstance(value, bool):
        return ""
    return " ".join(str(value).split())


def clean_tin(value) -> str:
    """Remove separators and add the leading 0 to a 15-digit NPWP."""
    text = _text(value)
    if not re.fullmatch(r"[\d.\-\s]+", text) or isinstance(value, float):
        return text
    digits = re.sub(r"\D", "", text)
    return "0" + digits if len(digits) == 15 else digits


def clean_number(value) -> str:
    """Accept 1500000, "Rp 1.500.000", "1,500,000.00" and "2,5"; return a plain decimal."""
    text = re.sub(r"(?i)^rp\.?\s*", "", _text(value)).rstrip("%").strip()
    if isinstance(value, (int, float)):
        number = text
    elif re.fullmatch(r"\d{1,3}(\.\d{3})+(,\d+)?", text):
        number = text.replace(".", "").replace(",", ".")
    elif re.fullmatch(r"\d{1,3}(,\d{3})+(\.\d+)?", text):
        number = text.replace(",", "")
    else:
        number = text.replace(",", ".") if text.count(",") == 1 and "." not in text else text
    if not PLAIN_NUMBER.fullmatch(number):
        return text
    plain = format(Decimal(number), "f")
    return plain.rstrip("0").rstrip(".") if "." in plain else plain


def clean_rate(value) -> str:
    """Like clean_number, but "2.500" is 2.5 percent rather than 2500."""
    text = _text(value).rstrip("%").strip()
    if re.fullmatch(r"\d{1,3}[.,]\d+", text):
        return clean_number(float(text.replace(",", ".")))
    return clean_number(value)


def clean_date(value) -> str:
    """Accept ISO, DD/MM/YYYY and "31 Januari 2026". Never reads MM/DD."""
    if isinstance(value, (date, datetime)):
        return value.strftime("%Y-%m-%d")
    text = _text(value)
    if m := re.fullmatch(r"(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:[T ][\d:.]+)?", text):
        year, month, day = map(int, m.groups())
    elif m := re.fullmatch(r"(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})", text):
        day, month, year = map(int, m.groups())
    elif (m := re.fullmatch(r"(\d{1,2})[ -]([A-Za-z]+)[ -](\d{4})", text)) and m[2].lower() in MONTHS:
        day, month, year = int(m[1]), MONTHS[m[2].lower()], int(m[3])
    else:
        return text
    try:
        return date(year, month, day).isoformat()
    except ValueError:
        return text


def _choice(value, options: tuple[str, ...], default: str = "") -> str:
    text = _text(value) or default
    return next((o for o in options if o.lower() == text.lower()), text)


def build_records(kind: str, rows: list[dict], tin: str, month: int, year: int) -> tuple[str, list[dict]]:
    """Turn spreadsheet rows into records keyed by official element name."""
    form = FORMS[kind]
    tin = clean_tin(tin)
    records = []
    for row in rows:
        code = _text(row.get("kode_objek_pajak"))
        counterpart = clean_tin(row.get("npwp_penerima"))
        values = {
            "masa_pajak": str(month),
            "tahun_pajak": str(year),
            "npwp_penerima": counterpart,
            "id_tku_penerima": clean_tin(row.get("id_tku_penerima"))
            or (counterpart + "000000" if re.fullmatch(r"\d{16}", counterpart) else ""),
            "fasilitas": _choice(row.get("fasilitas"), form.facilities, "N/A"),
            "kode_objek_pajak": code,
            "tarif": clean_rate(row.get("tarif")),
            "jenis_dokumen": _choice(
                DOCUMENT_NAMES.get(_text(row.get("jenis_dokumen")).lower(), row.get("jenis_dokumen")), DOCUMENT_TYPES),
            "nomor_dokumen": _text(row.get("nomor_dokumen")),
            "tanggal_dokumen": clean_date(row.get("tanggal_dokumen")),
            "id_tku_pemotong": clean_tin(row.get("id_tku_pemotong"))
            or (tin + "000000" if re.fullmatch(r"\d{16}", tin) else ""),
            "tanggal_pemotongan": clean_date(row.get("tanggal_pemotongan")),
        }
        if kind == "bppu":
            values["dpp"] = clean_number(row.get("dpp"))
            values["opsi_pembayaran"] = _choice(row.get("opsi_pembayaran"), PAYMENT_OPTIONS, "N/A")
            values["nomor_sp2d"] = _text(row.get("nomor_sp2d"))
            if not values["tarif"] and code in BPPU_CODES:
                values["tarif"] = BPPU_CODES[code][0]
        else:
            values["penghasilan_bruto"] = clean_number(row.get("penghasilan_bruto"))
            # "TK0", "TK-0" and "tk 0" all mean TK/0
            status = re.sub(r"(?i)^(tk|k)[\s/-]?([0-3])$", r"\1/\2", _text(row.get("status_ptkp")))
            values["status_ptkp"] = _choice(status, PTKP_STATUSES)
            values["deemed"] = clean_rate(row.get("deemed"))
            if code in BP21_CODES:
                deemed, rate, _ = BP21_CODES[code]
                values["deemed"] = values["deemed"] or deemed
                # TER and article 17 rates depend on income, so the user supplies them
                if not values["tarif"] and _decimal(rate) is not None:
                    values["tarif"] = rate
        records.append({tag: values[column] for tag, column in form.fields})
    return tin, records


# ── Checking ──

def _decimal(text: str) -> Decimal | None:
    return Decimal(text) if PLAIN_NUMBER.fullmatch(text) and text[0] != "-" else None


def _iso(text: str) -> date | None:
    try:
        return date.fromisoformat(text) if re.fullmatch(r"\d{4}-\d{2}-\d{2}", text) else None
    except ValueError:
        return None


def _check_id(result: Result, text: str, length: int, code: str, row: int | None, name: str) -> bool:
    if re.fullmatch(r"\d{%d}" % length, text):
        return True
    damaged = re.fullmatch(r"\d+([.,]\d+)?[eE]\+?\d+", text)
    result.add("ID_DAMAGED" if damaged else code, row, name, text)
    return False


def check_records(kind: str, tin: str, records: list[dict]) -> Result:
    form = FORMS[kind]
    result = Result(kind=kind, total_records=len(records))
    columns = dict(form.fields)

    if not tin:
        result.add("FIELD_EMPTY", None, "npwp_pemotong")
    else:
        _check_id(result, tin, 16, "ID_INVALID", None, "npwp_pemotong")
    if not records:
        result.add("NO_RECORDS")

    seen: set[tuple] = set()
    for n, rec in enumerate(records, 1):
        empty = {t for t, _ in form.fields if not rec[t]} - {"SP2DNumber"}
        for tag, column in form.fields:
            # A missing ID TKU only repeats a problem already reported for the NPWP
            if tag in empty and not tag.startswith("IDPlaceOfBusinessActivity"):
                result.add("FIELD_EMPTY", n, column)

        def has(tag: str) -> bool:
            return tag in rec and tag not in empty

        month, year = rec["TaxPeriodMonth"], rec["TaxPeriodYear"]
        period_ok = bool(re.fullmatch(r"0?[1-9]|1[0-2]", month) and re.fullmatch(r"20\d\d", year))
        if has("TaxPeriodMonth") and has("TaxPeriodYear") and not period_ok:
            result.add("PERIOD_INVALID", n, "masa_pajak", f"{month}/{year}")

        counterpart_ok = has("CounterpartTin") and _check_id(
            result, rec["CounterpartTin"], 16, "ID_INVALID", n, "npwp_penerima")
        for tag, owner, owner_ok in (
            ("IDPlaceOfBusinessActivityOfIncomeRecipient", rec["CounterpartTin"], counterpart_ok),
            ("IDPlaceOfBusinessActivity", tin, bool(re.fullmatch(r"\d{16}", tin))),
        ):
            if not has(tag):
                if owner_ok:
                    result.add("FIELD_EMPTY", n, columns[tag])
            elif _check_id(result, rec[tag], 22, "TKU_INVALID", n, columns[tag]) and owner_ok \
                    and not rec[tag].startswith(owner):
                # DJP's own sample pairs a payer with another NPWP's ID TKU, so this is not fatal
                result.add("TKU_MISMATCH", n, columns[tag], rec[tag], warning=True)

        choices = [("TaxCertificate", form.facilities), ("Document", DOCUMENT_TYPES)]
        choices.append(("GovTreasurerOpt", PAYMENT_OPTIONS) if kind == "bppu"
                       else ("StatusTaxExemption", PTKP_STATUSES))
        for tag, options in choices:
            if has(tag) and rec[tag] not in options:
                result.add("CHOICE_INVALID", n, columns[tag], rec[tag])

        amount_tag = "TaxBase" if kind == "bppu" else "Gross"
        if has(amount_tag) and not (_decimal(rec[amount_tag]) or 0) > 0:
            result.add("AMOUNT_INVALID", n, columns[amount_tag], rec[amount_tag])

        percents = {}
        for tag in ("Rate", "Deemed"):
            if has(tag):
                percents[tag] = _decimal(rec[tag])
                if percents[tag] is None or percents[tag] > 100:
                    result.add("RATE_INVALID", n, columns[tag], rec[tag])
                    percents[tag] = None

        code = rec["TaxObjectCode"]
        codes = BPPU_CODES if kind == "bppu" else BP21_CODES
        if has("TaxObjectCode") and code not in codes:
            result.add("CODE_UNKNOWN", n, "kode_objek_pajak", code)
        elif code in codes and rec["TaxCertificate"] != "ETC":
            expected = {"Rate": codes[code][0]} if kind == "bppu" else \
                {"Deemed": codes[code][0], "Rate": codes[code][1]}
            for tag, reference in expected.items():
                actual = percents.get(tag)
                if actual is None:
                    continue
                unusual = actual not in ARTICLE_17_RATES if reference == "PS17" else \
                    _decimal(reference) is not None and actual != Decimal(reference)
                if unusual:
                    shown = "5/15/25/30/35" if reference == "PS17" else reference
                    result.add("RATE_UNUSUAL", n, columns[tag], f"{rec[tag]}% (referensi {shown}%)", warning=True)

        for tag in ("DocumentDate", "WithholdingDate"):
            if has(tag) and _iso(rec[tag]) is None:
                result.add("DATE_INVALID", n, columns[tag], rec[tag])
        withheld = _iso(rec["WithholdingDate"])
        if withheld and period_ok and withheld < date(int(year), int(month), 1):
            result.add("DATE_BEFORE_PERIOD", n, "tanggal_pemotongan", rec["WithholdingDate"])

        number = rec["DocumentNumber"]
        if rec["Document"] == "TaxInvoice" and number and not re.fullmatch(r"\d{16,17}", number):
            result.add("INVOICE_NUMBER", n, "nomor_dokumen", number, warning=True)
        if re.search(r"[&<>'\"]", number):
            result.add("SPECIAL_CHARACTER", n, "nomor_dokumen", number, warning=True)
        if rec.get("GovTreasurerOpt") == "Direct" and not rec["SP2DNumber"]:
            result.add("SP2D_MISSING", n, "nomor_sp2d")

        key = tuple(rec.values())
        if key in seen:
            result.add("POSSIBLE_DUPLICATE", n, "nomor_dokumen", number, warning=True)
        seen.add(key)

    return result


# ── XML ──

def build_xml(kind: str, tin: str, records: list[dict]) -> str:
    """Write the file the way Excel exports DJP's template."""
    form = FORMS[kind]
    lines = [
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
        f'<{form.root} xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">',
        f"\t<TIN>{escape(tin)}</TIN>",
        f"\t<{form.list_tag}>",
    ]
    for rec in records:
        lines.append(f"\t\t<{form.item}>")
        for tag, _ in form.fields:
            lines.append(f"\t\t\t<{tag}>{escape(rec[tag])}</{tag}>" if rec[tag] else f'\t\t\t<{tag} xsi:nil="true"/>')
        lines.append(f"\t\t</{form.item}>")
    lines += [f"\t</{form.list_tag}>", f"</{form.root}>", ""]
    return "\n".join(lines)


def generate(kind: str, rows: list[dict], tin: str, month: int, year: int) -> tuple[str | None, Result]:
    """Return the XML and its check result. No XML is produced while errors remain."""
    tin, records = build_records(kind, rows, tin, month, year)
    result = check_records(kind, tin, records)
    return (build_xml(kind, tin, records) if result.is_valid else None), result


def validate_xml(content: str) -> Result:
    """Check an existing import file. The form is detected from its root element."""
    if "<!DOCTYPE" in content or "<!ENTITY" in content:
        result = Result()
        result.add("XML_UNREADABLE")
        return result
    try:
        # Bytes, because ElementTree rejects str input that declares an encoding
        root = ET.fromstring(content.lstrip("\ufeff \r\n\t").encode("utf-8"))
    except (ET.ParseError, ValueError, LookupError):
        result = Result()
        result.add("XML_UNREADABLE")
        return result

    kind = next((k for k, f in FORMS.items() if f.root == root.tag), None)
    container = root.find(FORMS[kind].list_tag) if kind else None
    if kind is None or container is None:
        result = Result(kind=kind)
        result.add("WRONG_FORMAT", value=root.tag)
        return result

    if len(container) > MAX_RECORDS:
        result = Result(kind=kind, total_records=len(container))
        result.add("TOO_MANY_RECORDS")
        return result

    form = FORMS[kind]
    order = [tag for tag, _ in form.fields]
    records, misplaced = [], []
    for n, item in enumerate(container, 1):
        if item.tag != form.item or [child.tag for child in item] != order:
            misplaced.append(n)
        records.append({tag: (item.findtext(tag) or "").strip() for tag in order})
    result = check_records(kind, (root.findtext("TIN") or "").strip(), records)
    for n in misplaced:
        result.add("WRONG_FORMAT", n)
    return result

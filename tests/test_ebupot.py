"""e-Bupot files must match DJP's converter and never contain guessed data."""

import time
from xml.etree import ElementTree as ET

import pytest
from httpx import ASGITransport, AsyncClient

from app.main import app
from app.services.coretax import CHECKS, generate, suggest_fix, validate_xml
from app.services.coretax.ebupot import clean_date, clean_number, clean_rate, clean_tin

PAYER = "3172022407981234"
BPPU_ROW = {  # row 4 of DJP's "BPPU Excel to XML v.3"
    "npwp_penerima": "3172024806201234", "id_tku_penerima": "3172024806201234000000", "fasilitas": "N/A",
    "kode_objek_pajak": "22-100-07", "dpp": "10000", "tarif": "0.25", "jenis_dokumen": "CommercialInvoice",
    "nomor_dokumen": "0100012292489165", "tanggal_dokumen": "2024-01-13",
    "id_tku_pemotong": "3172022407981234000000", "opsi_pembayaran": "N/A", "nomor_sp2d": "",
    "tanggal_pemotongan": "2025-01-01",
}
BP21_ROW = {  # row 5 of DJP's "BP21 Excel to XML v.4"
    "npwp_penerima": "3172024806201234", "status_ptkp": "TK/0", "fasilitas": "DTP",
    "kode_objek_pajak": "21-100-07", "penghasilan_bruto": "10000000", "deemed": "50", "tarif": "5",
    "jenis_dokumen": "CommercialInvoice", "nomor_dokumen": "0100012292489165", "tanggal_dokumen": "2022-02-26",
    "tanggal_pemotongan": "2025-01-01",
}


def run(kind="bppu", tin=PAYER, month=1, year=2025, rows=None, **changes):
    base = BPPU_ROW if kind == "bppu" else BP21_ROW
    return generate(kind, rows or [{**base, **changes}], tin, month, year)


def codes(issues):
    return [i.code for i in issues]


def test_bppu_matches_official_structure():
    xml, result = run()
    assert result.is_valid and not result.warnings
    root = ET.fromstring(xml.encode())
    assert root.tag == "BpuBulk" and root.findtext("TIN") == PAYER
    assert [(e.tag, e.text) for e in root.find("ListOfBpu/Bpu")] == [
        ("TaxPeriodMonth", "1"), ("TaxPeriodYear", "2025"), ("CounterpartTin", "3172024806201234"),
        ("IDPlaceOfBusinessActivityOfIncomeRecipient", "3172024806201234000000"), ("TaxCertificate", "N/A"),
        ("TaxObjectCode", "22-100-07"), ("TaxBase", "10000"), ("Rate", "0.25"), ("Document", "CommercialInvoice"),
        ("DocumentNumber", "0100012292489165"), ("DocumentDate", "2024-01-13"),
        ("IDPlaceOfBusinessActivity", "3172022407981234000000"), ("GovTreasurerOpt", "N/A"),
        ("SP2DNumber", None), ("WithholdingDate", "2025-01-01"),
    ]


def test_bp21_matches_official_structure():
    xml, result = run("bp21")
    assert result.is_valid and not result.warnings
    root = ET.fromstring(xml.encode())
    assert root.tag == "Bp21Bulk"
    assert [(e.tag, e.text) for e in root.find("ListOfBp21/Bp21")] == [
        ("TaxPeriodMonth", "1"), ("TaxPeriodYear", "2025"), ("CounterpartTin", "3172024806201234"),
        ("IDPlaceOfBusinessActivityOfIncomeRecipient", "3172024806201234000000"), ("StatusTaxExemption", "TK/0"),
        ("TaxCertificate", "DTP"), ("TaxObjectCode", "21-100-07"), ("Gross", "10000000"), ("Deemed", "50"),
        ("Rate", "5"), ("Document", "CommercialInvoice"), ("DocumentNumber", "0100012292489165"),
        ("DocumentDate", "2022-02-26"), ("IDPlaceOfBusinessActivity", "3172022407981234000000"),
        ("WithholdingDate", "2025-01-01"),
    ]


@pytest.mark.parametrize("kind", ["bppu", "bp21"])
def test_generated_file_passes_validator(kind):
    xml, _ = run(kind)
    result = validate_xml(xml)
    assert result.is_valid and result.kind == kind and result.total_records == 1


@pytest.mark.parametrize("value", ["1.23457E+15", "1,23457E+15", 1.23457e15, "3.17202E+15"])
def test_damaged_npwp_is_rejected_not_guessed(value):
    xml, result = run(npwp_penerima=value, id_tku_penerima="")
    assert xml is None and "FIELD_EMPTY" not in codes(result.errors)
    assert set(codes(result.errors)) <= {"ID_DAMAGED", "ID_INVALID"} and result.errors


def test_npwp_cleaning():
    assert clean_tin("01.234.567.8-901.000") == "0012345678901000"
    assert clean_tin("3172 0248 0620 1234") == "3172024806201234"
    assert clean_tin("12345678901234") == "12345678901234"  # 14 digits: not padded
    for bad in ("12345678901234", "31720248062012345"):
        assert codes(run(npwp_penerima=bad, id_tku_penerima="")[1].errors) == ["ID_INVALID"]


def test_numbers_and_dates():
    for text in ("1.500.000", "1,500,000", "Rp 1.500.000", "1500000", 1500000, "1.500.000,00", 1500000.0):
        assert clean_number(text) == "1500000"
    assert [clean_rate(v) for v in ("2,5", "2.5", "2.5%", 2.5, "2.650", "100", 0.25)] == \
        ["2.5", "2.5", "2.5", "2.5", "2.65", "100", "0.25"]
    for text in ("31/01/2026", "31-01-2026", "2026-01-31", "31 Januari 2026", "31-Jan-2026", "2026-01-31 00:00:00"):
        assert clean_date(text) == "2026-01-31"
    assert clean_date("05/01/2026") == "2026-01-05"
    assert clean_date("12/31/2026") == "12/31/2026"  # never read as MM/DD


@pytest.mark.parametrize("changes, code", [
    ({"nomor_dokumen": ""}, "FIELD_EMPTY"),
    ({"kode_objek_pajak": "21-100-01"}, "CODE_UNKNOWN"),
    ({"dpp": "abc"}, "AMOUNT_INVALID"),
    ({"dpp": "0"}, "AMOUNT_INVALID"),
    ({"dpp": "-5"}, "AMOUNT_INVALID"),
    ({"tarif": "200"}, "RATE_INVALID"),
    ({"jenis_dokumen": "Nota"}, "CHOICE_INVALID"),
    ({"tanggal_dokumen": "31/02/2026"}, "DATE_INVALID"),
    ({"tanggal_pemotongan": "31/12/2024"}, "DATE_BEFORE_PERIOD"),
    ({"id_tku_penerima": "123"}, "TKU_INVALID"),
    ({"opsi_pembayaran": "Direct"}, "SP2D_MISSING"),
])
def test_errors_block_the_file(changes, code):
    xml, result = run(**changes)
    assert xml is None and codes(result.errors) == [code] and result.errors[0].row == 1


def test_warnings_do_not_block():
    xml, result = run(tarif="0.5")
    assert xml and codes(result.warnings) == ["RATE_UNUSUAL"]
    xml, result = run(rows=[BPPU_ROW, BPPU_ROW])
    assert xml and codes(result.warnings) == ["POSSIBLE_DUPLICATE"]
    xml, result = run(nomor_dokumen="A&B<1>")
    assert xml and codes(result.warnings) == ["SPECIAL_CHARACTER"]
    assert ET.fromstring(xml.encode()).findtext(".//DocumentNumber") == "A&B<1>"


def test_defaults_come_from_djp_reference():
    xml, result = run(tarif="", id_tku_penerima="", id_tku_pemotong="", fasilitas="")
    assert result.is_valid and "<Rate>0.25</Rate>" in xml
    _, result = run("bp21", tarif="")  # article 17 rate cannot be derived
    assert codes(result.errors) == ["FIELD_EMPTY"]


def test_everyday_wording():
    for text, code in (("Invoice", "CommercialInvoice"), ("faktur pajak", "TaxInvoice"), ("Kontrak", "Contract")):
        xml, _ = run(jenis_dokumen=text)
        assert f"<Document>{code}</Document>" in xml
    for text in ("TK0", "tk-0", "TK 0", "TK/0"):
        assert "<StatusTaxExemption>TK/0</StatusTaxExemption>" in run("bp21", status_ptkp=text)[0]
    assert codes(run("bp21", status_ptkp="TK/9")[1].errors) == ["CHOICE_INVALID"]


def test_payer_and_period_errors():
    assert codes(run(tin="", id_tku_pemotong="")[1].errors) == ["FIELD_EMPTY"]
    assert codes(run(month=13)[1].errors) == ["PERIOD_INVALID"]
    assert codes(generate("bppu", [], PAYER, 1, 2025)[1].errors) == ["NO_RECORDS"]


def test_validator_rejects_other_files():
    assert codes(validate_xml("bukan xml").errors) == ["XML_UNREADABLE"]
    assert codes(validate_xml('<!DOCTYPE a [<!ENTITY b "c">]><a/>').errors) == ["XML_UNREADABLE"]
    assert codes(validate_xml("<CoretaxBuktiPotong/>").errors) == ["WRONG_FORMAT"]
    xml, _ = run()
    assert "WRONG_FORMAT" in codes(validate_xml(xml.replace("<Rate>0.25</Rate>", "")).errors)


def test_decoder():
    assert suggest_fix("Value cannot be null. (Parameter 'x')")["code"] == "VALUE_NULL"
    assert suggest_fix("PPh dipotong tidak sesuai DPP x Tarif pada baris 8")["code"] == "TAX_MISMATCH"
    assert suggest_fix("sesuatu yang lain")["matched"] is False


def test_hostile_input_stays_small_and_fast():
    start = time.perf_counter()
    for value in ("1e999999999", "-1E-999999999", "9" * 100_000, 1e300, "NaN", "Infinity"):
        xml, result = run(dpp=value)
        assert xml is None and codes(result.errors) == ["AMOUNT_INVALID"]
        assert len(result.errors[0].value) <= 100
        run(tarif=value)

    _, result = run(rows=[{}] * 5000)
    assert len(result.errors) == 200 and result.error_count > 5000

    many = "<BpuBulk><TIN>1</TIN><ListOfBpu>" + "<Bpu/>" * 5001 + "</ListOfBpu></BpuBulk>"
    assert codes(validate_xml(many).errors) == ["TOO_MANY_RECORDS"]

    for text in ("pph" * 666, "pph" * 300 + "tidak sesuai" * 90, "npwp" * 300 + "15" * 400, "dpp" * 666):
        suggest_fix(text)
    assert time.perf_counter() - start < 3


@pytest.mark.asyncio
async def test_api():
    body = {"jenis": "bppu", "bukti_potong": [BPPU_ROW], "pemotong_npwp": PAYER, "masa": 1, "tahun": 2025}
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        base = "/api/v1/coretax"
        ok = await client.post(f"{base}/xml/ebupot", json=body)
        assert ok.status_code == 200 and "<BpuBulk" in ok.text
        bad = await client.post(f"{base}/xml/ebupot", json={**body, "bukti_potong": [{**BPPU_ROW, "dpp": ""}]})
        assert bad.status_code == 422 and bad.json()["errors"][0]["field"] == "dpp"
        check = await client.post(f"{base}/check/ebupot", json=body)
        assert check.json()["is_valid"] and check.json()["xml"] == ok.text
        valid = await client.post(f"{base}/validate", json={"xml_content": ok.text})
        assert valid.json()["is_valid"]
        assert (await client.post(f"{base}/decode-error", json={"error_message": "x" * 2001})).status_code == 422
        assert (await client.get(f"{base}/known-errors")).json()["total"] == len(CHECKS)

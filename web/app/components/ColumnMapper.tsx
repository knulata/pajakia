import { FIELD_INFO, FORMS, type Kind } from "../lib/ebupot";
import { fieldsOf, type Built, type Mapping, type Source } from "../lib/spreadsheet";

const control = "w-full rounded-lg border border-[var(--border)] bg-white px-3 py-2 text-sm";

type Props = { kind: Kind; headers: string[]; mapping: Mapping; built: Built; idPrefix?: string; onChange: (mapping: Mapping) => void };

export default function ColumnMapper({ kind, headers, mapping, built, idPrefix = "map", onChange }: Props) {
  const { required } = FORMS[kind];
  const columns = headers.map((title, i) => ({ title, i })).filter((c) => c.title);
  const missing = required.filter((f) => mapping[f].type === "empty");
  const set = (field: string, source: Source) => onChange({ ...mapping, [field]: source });

  const line = (field: string) => {
    const source = mapping[field];
    const { label, options, hint } = FIELD_INFO[field];
    const needed = required.includes(field);
    return (
      <div key={field} className="grid gap-2 py-3 sm:grid-cols-2 sm:gap-4">
        <div className="text-sm">
          <label htmlFor={`${idPrefix}-${field}`} className="font-medium">{label}</label>
          {needed && source.type === "empty" && <span className="ml-2 font-semibold text-red-700">Pilih kolom</span>}
          {hint && <p className="text-xs text-[var(--text-secondary)]">{hint}</p>}
        </div>
        <div className="space-y-2">
          <select
            id={`${idPrefix}-${field}`}
            className={control}
            value={source.type === "column" ? `c${source.column}` : source.type}
            onChange={(e) => {
              const v = e.target.value;
              set(field, v === "empty" ? { type: "empty" } : v === "fixed" ? { type: "fixed", value: "" } : { type: "column", column: Number(v.slice(1)) });
            }}
          >
            <option value="empty">{needed ? "Belum dipilih" : "Kosongkan"}</option>
            <option value="fixed">Isi sama untuk semua baris</option>
            {columns.map((c) => <option key={c.i} value={`c${c.i}`}>Kolom: {c.title}</option>)}
          </select>
          {source.type === "fixed" && (options ? (
            <select aria-label={`Isi ${label}`} className={control} value={source.value} onChange={(e) => set(field, { type: "fixed", value: e.target.value })}>
              <option value="">Pilih isi</option>
              {options.map(([value, name]) => <option key={value} value={value}>{name}</option>)}
            </select>
          ) : (
            <input aria-label={`Isi ${label}`} className={control} value={source.value} onChange={(e) => set(field, { type: "fixed", value: e.target.value })} />
          ))}
        </div>
      </div>
    );
  };

  const shown = fieldsOf(kind).filter((f) => mapping[f].type !== "empty");
  return (
    <div className="space-y-4">
      <div className="divide-y divide-[var(--border)]">{required.map(line)}</div>
      <details open={FORMS[kind].optional.some((f) => mapping[f].type === "fixed")}>
        <summary className="cursor-pointer text-sm font-semibold">Kolom tambahan (boleh kosong)</summary>
        <div className="divide-y divide-[var(--border)]">{FORMS[kind].optional.map(line)}</div>
      </details>

      {built.rows.length > 0 && shown.length > 0 && (
        <div>
          <p className="mb-2 text-sm font-semibold">Cek dulu: sudah di kolom yang benar?</p>
          <div className="overflow-x-auto rounded-lg border border-[var(--border)]">
            <table className="w-full text-left text-xs">
              <thead className="bg-gray-50">
                <tr>
                  <th className="whitespace-nowrap px-3 py-2">Baris</th>
                  {shown.map((f) => <th key={f} className="whitespace-nowrap px-3 py-2">{FIELD_INFO[f].label}</th>)}
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {built.rows.slice(0, 3).map((row, i) => (
                  <tr key={built.rowNumbers[i]}>
                    <td className="px-3 py-2">{built.rowNumbers[i]}</td>
                    {shown.map((f) => <td key={f} className="whitespace-nowrap px-3 py-2">{String(row[f]) || "(kosong)"}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
      <p className="text-sm">
        {built.rows.length} bukti potong terbaca.
        {built.skipped.length > 0 &&
          ` Baris yang dilewati (total atau catatan): ${built.skipped.slice(0, 10).join(", ")}${built.skipped.length > 10 ? `, dan ${built.skipped.length - 10} lainnya` : ""}.`}
      </p>
      {missing.length > 0 && (
        <p className="rounded-lg bg-yellow-50 p-3 text-sm text-yellow-900">
          Lengkapi dulu: {missing.map((f) => FIELD_INFO[f].label).join(", ")}.
        </p>
      )}
      {built.damaged.length > 0 && (
        <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">
          Excel sudah mengubah digit terakhir pada {built.damaged.length} nomor, karena disimpan sebagai angka (baris{" "}
          {[...new Set(built.damaged.map((d) => d.row))].slice(0, 10).join(", ")}). Format kolomnya sebagai Text, ketik ulang
          dari dokumen asli, lalu upload lagi.
        </p>
      )}
    </div>
  );
}

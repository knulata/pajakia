import ColumnMapper from "./ColumnMapper";
import type { Kind } from "../lib/ebupot";
import { arrange, forgetLayout, titlesOf, type Built, type Upload } from "../lib/spreadsheet";

const field = "mt-1 w-full rounded-lg border border-[var(--border)] bg-white px-3 py-2 text-sm";

type Props = { kind: Kind; upload: Upload; built: Built; onChange: (upload: Upload) => void; idPrefix?: string };

/** Sheet, header row and column choices for one uploaded file. */
export default function LayoutEditor({ kind, upload, built, onChange, idPrefix }: Props) {
  const { sheets, sheet: index, headerRow } = upload;
  const headers = titlesOf(upload);
  return (
    <>
      {upload.remembered && (
        <p className="rounded-lg bg-blue-50 p-3 text-sm">
          Susunan kolom ini sudah dikenal dari file sebelumnya.{" "}
          <button
            onClick={() => { forgetLayout(headers, kind); onChange(arrange(sheets, index, kind, headerRow)); }}
            className="font-semibold text-[var(--primary)] underline"
          >
            Cocokkan ulang
          </button>
        </p>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        {sheets.length > 1 && (
          <label className="text-sm font-medium">
            Sheet
            <select value={index} onChange={(e) => onChange(arrange(sheets, Number(e.target.value), kind))} className={field}>
              {sheets.map((s, i) => <option key={s.name} value={i}>{s.name}</option>)}
            </select>
          </label>
        )}
        <label className="text-sm font-medium">
          Baris judul kolom
          <select value={headerRow} onChange={(e) => onChange(arrange(sheets, index, kind, Number(e.target.value)))} className={field}>
            {[...sheets[index].rows].slice(0, 40).map(([r, cells]) => (
              <option key={r} value={r}>
                Baris {r + 1}: {[...cells.values()].slice(0, 4).map((c) => c.value).join(", ").slice(0, 50)}
              </option>
            ))}
          </select>
        </label>
      </div>
      <ColumnMapper kind={kind} headers={headers} mapping={upload.mapping} built={built} idPrefix={idPrefix} onChange={(mapping) => onChange({ ...upload, mapping })} />
    </>
  );
}

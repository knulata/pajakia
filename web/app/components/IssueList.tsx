import { FIELD_INFO, type CheckResult } from "../lib/ebupot";

export default function IssueList({ result, rowNumbers }: { result: CheckResult; rowNumbers?: number[] }) {
  const issues = [...result.errors, ...result.warnings].slice(0, 100);
  const hidden = result.error_count + result.warning_count - issues.length;
  const place = (row: number) => (rowNumbers ? `Baris ${rowNumbers[row - 1]} di Excel` : `Bukti potong ke-${row}`);
  return (
    <div role="status" className="space-y-2">
      <p className={`text-sm font-bold ${result.errors.length ? "text-red-800" : "text-[var(--text)]"}`}>
        {result.total_records} bukti potong diperiksa: {result.error_count} kesalahan, {result.warning_count} peringatan
      </p>
      {issues.map((issue, i) => {
        const isError = issue.severity === "error";
        return (
          <div key={i} className={`rounded-lg p-3 text-sm ${isError ? "bg-red-50 text-red-800" : "bg-yellow-50 text-yellow-900"}`}>
            <div className="font-semibold">
              {isError ? "Kesalahan" : "Peringatan"}: {issue.label}
            </div>
            {(issue.row || issue.field || issue.value) && (
              <div className="mt-1 break-words text-xs">
                {[issue.row && place(issue.row), issue.field && (FIELD_INFO[issue.field]?.label ?? issue.field), issue.value && `isi: ${issue.value}`]
                  .filter(Boolean)
                  .join(", ")}
              </div>
            )}
            <div className="mt-1 text-xs">{issue.fix}</div>
          </div>
        );
      })}
      {hidden > 0 && <p className="text-xs">Dan {hidden} lainnya.</p>}
    </div>
  );
}

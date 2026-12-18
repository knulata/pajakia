import type { CheckResult } from "../lib/ebupot";

export default function IssueList({ result }: { result: CheckResult }) {
  const issues = [...result.errors, ...result.warnings];
  return (
    <div role="status" className="space-y-2">
      <p className={`text-sm font-bold ${result.errors.length ? "text-red-800" : "text-[var(--text)]"}`}>
        {result.total_records} bukti potong diperiksa: {result.errors.length} kesalahan, {result.warnings.length} peringatan
      </p>
      {issues.slice(0, 100).map((issue, i) => {
        const isError = issue.severity === "error";
        return (
          <div key={i} className={`rounded-lg p-3 text-sm ${isError ? "bg-red-50 text-red-800" : "bg-yellow-50 text-yellow-900"}`}>
            <div className="font-semibold">
              {isError ? "Kesalahan" : "Peringatan"}: {issue.label}
            </div>
            {(issue.row || issue.field || issue.value) && (
              <div className="mt-1 break-words text-xs">
                {[issue.row && `Bukti potong ke-${issue.row}`, issue.field, issue.value && `isi: ${issue.value}`]
                  .filter(Boolean)
                  .join(", ")}
              </div>
            )}
            <div className="mt-1 text-xs">{issue.fix}</div>
          </div>
        );
      })}
      {issues.length > 100 && <p className="text-xs">Dan {issues.length - 100} lainnya.</p>}
    </div>
  );
}

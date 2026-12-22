import type { ReportTable } from '@/services/report/activityReport';

/**
 * The activity-report table. Shared by the activity report and the F25 horse
 * calendar so their PDFs (the print stylesheet) are the same document. Rows
 * beyond `previewRows` are hidden on screen but printed, so a PDF is complete;
 * `printOnly` hides the whole table on screen (the calendar shows a grid).
 */
export function ReportTableView({
  table,
  previewRows = Number.POSITIVE_INFINITY,
  printOnly = false,
}: {
  table: ReportTable;
  previewRows?: number;
  printOnly?: boolean;
}) {
  return (
    <div className={printOnly ? 'print-only' : 'overflow-x-auto'}>
      <table className="w-full text-left text-[13px]" data-testid="report-table">
        <thead>
          <tr className="border-b border-line text-text-tertiary">
            {table.columns.map((c) => (
              <th key={c} className="px-2 py-1.5 font-medium">
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {table.rows.map((row, i) => (
            <tr key={i} className={`border-b border-line align-top${i >= previewRows ? ' hidden print:table-row' : ''}`}>
              {row.map((cell, j) => (
                <td key={j} className="px-2 py-1.5 text-text-primary">
                  {cell ?? ''}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

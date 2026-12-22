'use client';

import { useState } from 'react';
import { FileSpreadsheet, Printer } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { buildXlsx } from '@/services/export/xlsxWriter';
import { useTranslation } from '@/i18n/LocaleProvider';
import { log } from '@/lib/log';
import type { ReportTable } from '@/services/report/activityReport';

/** Excel = the mirrored xlsx writer, in the browser; PDF = the print stylesheet. */
export function ReportExportButtons({
  table,
  fileName,
  sheetName,
  disabled,
}: {
  table: ReportTable;
  fileName: string;
  sheetName: string;
  disabled: boolean;
}) {
  const { t } = useTranslation();
  const [error, setError] = useState<string | null>(null);

  const downloadXlsx = (): void => {
    setError(null);
    try {
      const bytes = buildXlsx([{ name: sheetName, columns: table.columns, rows: table.rows }]);
      const blob = new Blob([bytes as BlobPart], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) {
      log.error('report: xlsx export failed', { error: err instanceof Error ? err.message : String(err) });
      setError(t('report.exportError'));
    }
  };

  return (
    <div className="no-print flex flex-wrap items-center gap-2">
      <Button size="sm" variant="secondary" onClick={downloadXlsx} disabled={disabled}>
        <FileSpreadsheet size={14} /> {t('report.exportXlsx')}
      </Button>
      <Button size="sm" variant="secondary" onClick={() => window.print()} disabled={disabled}>
        <Printer size={14} /> {t('report.exportPdf')}
      </Button>
      {error !== null ? <p role="alert" className="text-[13px] text-danger">{error}</p> : null}
    </div>
  );
}

import ExcelJS from 'exceljs';
import type { ReportResult } from './report.types.js';

export async function reportToXlsx(r: ReportResult, subtitle: string): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'ServiceDesk Pro';
  const ws = wb.addWorksheet(r.title.slice(0, 31));

  ws.addRow([r.title]).font = { bold: true, size: 14 };
  ws.addRow([subtitle]).font = { italic: true, color: { argb: 'FF666666' } };
  ws.addRow([]);

  const header = ws.addRow(r.columns.map((c) => c.header));
  header.font = { bold: true };
  header.eachCell((cell) => {
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE8EEF8' } };
  });

  for (const row of r.rows) ws.addRow(r.columns.map((c) => row[c.key] ?? ''));
  if (r.totals) {
    const t = ws.addRow(r.columns.map((c, i) => (i === 0 ? 'Total' : (r.totals?.[c.key] ?? ''))));
    t.font = { bold: true };
  }

  r.columns.forEach((c, i) => {
    const col = ws.getColumn(i + 1);
    col.width = c.width ?? Math.max(12, c.header.length + 4);
    if (c.type === 'money') col.numFmt = '#,##0.00';
    if (c.type === 'date') col.numFmt = 'dd-mmm-yyyy';
    if (c.type === 'percent') col.numFmt = '0.0"%"';
  });

  // engineer-wise totals go on a second sheet
  const by = r.extra?.byEngineer as Record<string, number | string>[] | undefined;
  if (by?.length) {
    const s2 = wb.addWorksheet('By engineer');
    const cols = [['engineer', 'Engineer'], ['entries', 'Entries'], ['gst', 'GST amount (₹)'], ['job', 'Job amount (₹)'], ['pending', 'Pending (₹)'], ['approved', 'Approved (₹)'], ['closed', 'Closed (₹)'], ['total', 'Total (₹)']] as const;
    const h = s2.addRow(cols.map((c) => c[1]));
    h.font = { bold: true };
    for (const e of by) s2.addRow(cols.map((c) => e[c[0]]));
    cols.forEach((c, i) => { s2.getColumn(i + 1).width = i === 0 ? 22 : 16; if (i > 1) s2.getColumn(i + 1).numFmt = '#,##0.00'; });
  }

  const out = await wb.xlsx.writeBuffer();
  return Buffer.from(out as ArrayBuffer);
}

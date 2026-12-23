export interface ReportColumn {
  key: string;
  header: string;
  width?: number;
  type?: 'text' | 'number' | 'money' | 'date' | 'percent';
}

export interface ReportResult {
  title: string;
  columns: ReportColumn[];
  rows: Record<string, unknown>[];
  totals?: Record<string, unknown>;
  extra?: Record<string, unknown>;
}

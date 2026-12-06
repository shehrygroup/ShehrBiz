export type ExportColumn = {
  key: string;
  header: string;
  /** Visual alignment inside PDF cells. */
  align?: "left" | "right" | "center";
  /** Relative flex weight for PDF column width (default 1). */
  weight?: number;
};

export type ExportSummaryItem = {
  label: string;
  value: string;
};

export type ExportTable = {
  title: string;
  filename: string;
  columns: ExportColumn[];
  rows: Record<string, string | number | null | undefined>[];
  /** Period, filters, or secondary context under the title. */
  subtitle?: string;
  /** KPI / totals strip shown above the table. */
  summary?: ExportSummaryItem[];
  /** Footer totals row keyed by column key. */
  totals?: Record<string, string | number | null | undefined>;
  /** Formula or compliance notes under the table. */
  notes?: string[];
  orientation?: "portrait" | "landscape";
  /** ISO-ish stamp; defaults to now when rendering. */
  generatedAt?: string;
};

export type PageExportHandlers = {
  getTable?: () => ExportTable | null;
  hasError?: () => boolean;
  print?: () => void;
};

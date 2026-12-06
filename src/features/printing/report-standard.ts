import type { InstitutionSettings } from "@/features/settings-system/types";
import type { ExportColumn, ExportTable } from "./types";

export const REPORT_BRAND = {
  navy: "#152C5B",
  ink: "#141820",
  muted: "#64748B",
  line: "#E2E8F0",
  headBg: "#F1F5F9",
  cardBg: "#F8FAFC",
  accent: "#D97706",
} as const;

export type ReportBrandContext = {
  company: string;
  companyAr: string | null;
  taxId: string | null;
  crNumber: string | null;
  address: string | null;
  phone: string | null;
  email: string | null;
  letterheadTopMm: number;
  letterheadBottomMm: number;
  watermarkOpacity: number;
};

export function mmToPt(mm: number): number {
  return Number.isFinite(mm) ? mm * 2.834645669 : 0;
}

export function resolveReportBrand(
  institution: InstitutionSettings | null,
): ReportBrandContext {
  const company =
    institution?.company_name_en?.trim() ||
    institution?.company_name_ar?.trim() ||
    "ShehryBiz";
  const companyAr = institution?.company_name_ar?.trim() || null;
  return {
    company,
    companyAr:
      companyAr && companyAr !== company ? companyAr : null,
    taxId: institution?.tax_id?.trim() || null,
    crNumber: institution?.cr_number?.trim() || null,
    address: institution?.address?.trim() || null,
    phone: institution?.phone?.trim() || null,
    email: institution?.email?.trim() || null,
    letterheadTopMm: Number(institution?.letterhead_top_mm ?? 0) || 0,
    letterheadBottomMm: Number(institution?.letterhead_bottom_mm ?? 0) || 0,
    watermarkOpacity: Number(institution?.watermark_opacity ?? 0.08) || 0.08,
  };
}

export function resolveReportOrientation(
  table: Pick<ExportTable, "orientation" | "columns">,
): "portrait" | "landscape" {
  if (table.orientation) return table.orientation;
  return table.columns.length >= 8 ? "landscape" : "portrait";
}

export function formatReportGeneratedAt(value?: string): string {
  if (value?.trim()) return value.trim();
  const now = new Date();
  const iso = now.toISOString();
  return `${iso.slice(0, 10)} ${iso.slice(11, 19)} UTC`;
}

export function columnFlex(column: ExportColumn): number {
  const weight = column.weight;
  return Number.isFinite(weight) && (weight as number) > 0 ? (weight as number) : 1;
}

export function cellAlign(column: ExportColumn): "left" | "right" | "center" {
  return column.align ?? "left";
}

/** True when a totals object has any non-empty value for the given columns. */
export function hasReportTotals(
  totals: ExportTable["totals"] | undefined,
  columns: ExportColumn[],
): boolean {
  if (!totals) return false;
  return columns.some((column) => {
    const value = totals[column.key];
    return value !== null && value !== undefined && String(value).trim() !== "";
  });
}

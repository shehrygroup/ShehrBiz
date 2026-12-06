"use client";

import type { InstitutionSettings } from "@/features/settings-system/types";
import { downloadPdf } from "@/features/printing/pdf";
import type { ExportTable } from "@/features/printing/types";
import { money } from "./calc";
import type { SalaryReport } from "./salary-report";

export async function downloadSalaryReportPdf(
  report: SalaryReport,
  institution: InstitutionSettings | null,
  labels: {
    title: string;
    store: string;
    headcount: string;
    base: string;
    bonus: string;
    advances: string;
    deductions: string;
    net: string;
    code: string;
    name: string;
    iqama: string;
    bankCode: string;
    iban: string;
    totals: string;
    generated: string;
    formula: string;
  },
): Promise<void> {
  const table: ExportTable = {
    title: labels.title,
    filename: report.filename,
    subtitle: `${report.periodLabel} · ${report.storeLabel} · ${labels.formula}`,
    orientation: "landscape",
    summary: [
      { label: labels.store, value: report.storeLabel },
      { label: labels.headcount, value: String(report.totals.headcount) },
      { label: labels.base, value: money(report.totals.base) },
      { label: labels.bonus, value: money(report.totals.bonus) },
      { label: labels.advances, value: money(report.totals.advances) },
      { label: labels.deductions, value: money(report.totals.deductions) },
      { label: labels.net, value: money(report.totals.net) },
    ],
    columns: [
      { key: "code", header: labels.code, weight: 0.9 },
      { key: "name", header: labels.name, weight: 1.6 },
      { key: "iqama", header: labels.iqama, weight: 1.1 },
      { key: "bankCode", header: labels.bankCode, weight: 0.8 },
      { key: "iban", header: labels.iban, weight: 1.5 },
      { key: "base", header: labels.base, align: "right", weight: 0.9 },
      { key: "bonus", header: labels.bonus, align: "right", weight: 0.9 },
      { key: "advances", header: labels.advances, align: "right", weight: 0.9 },
      {
        key: "deductions",
        header: labels.deductions,
        align: "right",
        weight: 0.9,
      },
      { key: "net", header: labels.net, align: "right", weight: 0.9 },
    ],
    rows: report.rows.map((row) => ({
      code: row.employeeCode || "—",
      name: row.name,
      iqama: row.iqama || "—",
      bankCode: row.bankCode || "—",
      iban: row.iban || "—",
      base: money(row.base),
      bonus: money(row.bonus),
      advances: money(row.advances),
      deductions: money(row.deductions),
      net: money(row.net),
    })),
    totals: {
      code: labels.totals,
      name: String(report.totals.headcount),
      iqama: "",
      bankCode: "",
      iban: "",
      base: money(report.totals.base),
      bonus: money(report.totals.bonus),
      advances: money(report.totals.advances),
      deductions: money(report.totals.deductions),
      net: money(report.totals.net),
    },
    notes: [
      labels.formula,
      `${labels.generated}: institutional letterhead + watermark applied from Settings.`,
    ],
  };

  await downloadPdf(table, institution);
}

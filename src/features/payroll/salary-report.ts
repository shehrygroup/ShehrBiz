import { money, netPay, round2 } from "./calc";
import type { PayrollDraft } from "./types";

export type SalaryReportRow = {
  employeeCode: string;
  name: string;
  iqama: string;
  bankCode: string;
  iban: string;
  base: number;
  bonus: number;
  advances: number;
  deductions: number;
  net: number;
};

export type SalaryReportTotals = {
  headcount: number;
  base: number;
  bonus: number;
  advances: number;
  deductions: number;
  net: number;
};

export type SalaryReport = {
  periodLabel: string;
  filename: string;
  rows: SalaryReportRow[];
  totals: SalaryReportTotals;
};

/** Single-pass report builder — O(n), no intermediate allocations beyond the result. */
export function buildSalaryReport(
  drafts: PayrollDraft[],
  period: { year: number; month: number; label: string },
): SalaryReport {
  const rows: SalaryReportRow[] = new Array(drafts.length);
  let base = 0;
  let bonus = 0;
  let advances = 0;
  let deductions = 0;
  let net = 0;

  for (let i = 0; i < drafts.length; i += 1) {
    const draft = drafts[i]!;
    const rowBase = round2(draft.base);
    const rowBonus = round2(draft.bonus);
    const rowAdvances = round2(draft.advances);
    const rowDeductions = round2(draft.deductions);
    const rowNet = netPay(rowBase, rowBonus, rowAdvances, rowDeductions);
    rows[i] = {
      employeeCode: draft.employeeCode ?? "",
      name: draft.nameEn || draft.nameAr || "—",
      iqama: draft.iqama ?? "",
      bankCode: draft.bankCode ?? "",
      iban: draft.iban ?? "",
      base: rowBase,
      bonus: rowBonus,
      advances: rowAdvances,
      deductions: rowDeductions,
      net: rowNet,
    };
    base = round2(base + rowBase);
    bonus = round2(bonus + rowBonus);
    advances = round2(advances + rowAdvances);
    deductions = round2(deductions + rowDeductions);
    net = round2(net + rowNet);
  }

  const month = String(period.month).padStart(2, "0");
  return {
    periodLabel: period.label,
    filename: `salary-report-${period.year}-${month}`,
    rows,
    totals: {
      headcount: rows.length,
      base,
      bonus,
      advances,
      deductions,
      net,
    },
  };
}

export function salaryReportExportRows(report: SalaryReport) {
  return report.rows.map((row) => ({
    code: row.employeeCode,
    name: row.name,
    iqama: row.iqama,
    bankCode: row.bankCode,
    iban: row.iban,
    base: money(row.base),
    bonus: money(row.bonus),
    advances: money(row.advances),
    deductions: money(row.deductions),
    net: money(row.net),
  }));
}

export function salaryReportExportColumns(labels: {
  code: string;
  name: string;
  iqama: string;
  bankCode: string;
  iban: string;
  base: string;
  bonus: string;
  advances: string;
  deductions: string;
  net: string;
}) {
  return [
    { key: "code", header: labels.code },
    { key: "name", header: labels.name },
    { key: "iqama", header: labels.iqama },
    { key: "bankCode", header: labels.bankCode },
    { key: "iban", header: labels.iban },
    { key: "base", header: labels.base },
    { key: "bonus", header: labels.bonus },
    { key: "advances", header: labels.advances },
    { key: "deductions", header: labels.deductions },
    { key: "net", header: labels.net },
  ] as const;
}

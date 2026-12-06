import { csvEscape, money, netPay, round2 } from "./calc";
import type { PayrollDraft } from "./types";

/** Banking file columns. Store fields stay off this file. */
export const MUDAD_CSV_HEADERS = [
  "Employee ID",
  "Iqama/ID",
  "Bank Code",
  "IBAN",
  "Basic Salary",
  "Bonus/Allowances",
  "Deductions",
  "Net Salary",
] as const;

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

export type SalaryReportScope = {
  allStores: boolean;
  storeCode: string | null;
  storeLabel: string;
};

export type SalaryReport = {
  periodLabel: string;
  storeLabel: string;
  filename: string;
  mudadFilename: string;
  rows: SalaryReportRow[];
  totals: SalaryReportTotals;
};

const ALL_STORES_SCOPE: SalaryReportScope = {
  allStores: true,
  storeCode: null,
  storeLabel: "All Stores",
};

/** Empty store id means every draft, including employees with no store. */
export function filterPayrollDrafts(drafts: PayrollDraft[], storeId: string): PayrollDraft[] {
  if (!storeId) return drafts;
  return drafts.filter((draft) => draft.storeId === storeId);
}

export function payrollStoreSlug(storeCode: string | null, allStores: boolean): string {
  if (allStores) return "all-stores";
  const slug = (storeCode ?? "").toLowerCase().replace(/[^a-z0-9]+/g, "");
  return slug || "store";
}

/** Single-pass report builder — O(n), no intermediate allocations beyond the result. */
export function buildSalaryReport(
  drafts: PayrollDraft[],
  period: { year: number; month: number; label: string },
  scope: SalaryReportScope = ALL_STORES_SCOPE,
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
  const slug = payrollStoreSlug(scope.storeCode, scope.allStores);
  const periodKey = `${period.year}-${month}-${slug}`;
  return {
    periodLabel: period.label,
    storeLabel: scope.storeLabel,
    filename: `salary-report-${periodKey}`,
    mudadFilename: `payroll-mudad-${periodKey}`,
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

export function buildMudadCsv(report: SalaryReport): string {
  const lines = report.rows.map((row) =>
    [
      row.employeeCode,
      row.iqama,
      row.bankCode,
      row.iban,
      money(row.base),
      money(row.bonus),
      money(row.deductions),
      money(row.net),
    ]
      .map(csvEscape)
      .join(","),
  );
  return [MUDAD_CSV_HEADERS.join(","), ...lines].join("\r\n");
}

export function salaryExcelRows(report: SalaryReport) {
  const rows = report.rows.map((row) => ({
    code: row.employeeCode,
    iqama: row.iqama,
    bankCode: row.bankCode,
    iban: row.iban,
    name: row.name,
    base: money(row.base),
    bonus: money(row.bonus),
    advances: money(row.advances),
    deductions: money(row.deductions),
    net: money(row.net),
  }));
  return [
    ...rows,
    {
      code: "Totals",
      iqama: "",
      bankCode: "",
      iban: "",
      name: String(report.totals.headcount),
      base: money(report.totals.base),
      bonus: money(report.totals.bonus),
      advances: money(report.totals.advances),
      deductions: money(report.totals.deductions),
      net: money(report.totals.net),
    },
  ];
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

import { describe, expect, it } from "vitest";
import {
  MUDAD_CSV_HEADERS,
  buildMudadCsv,
  buildSalaryReport,
  filterPayrollDrafts,
  salaryExcelRows,
} from "./salary-report";
import type { PayrollDraft } from "./types";

function draft(partial: Partial<PayrollDraft> & Pick<PayrollDraft, "employeeId" | "nameEn">): PayrollDraft {
  return {
    employeeCode: "EMP-0001",
    nameAr: null,
    iqama: "1234567890",
    bank: "Al Rajhi",
    bankCode: "RJHI",
    iban: "SA0000000000000000000000",
    phone: null,
    email: null,
    storeId: null,
    storeCode: null,
    storeNameEn: null,
    storeNameAr: null,
    payrollId: null,
    base: 0,
    bonus: 0,
    advances: 0,
    deductions: 0,
    saved: true,
    ...partial,
  };
}

const shopA = draft({
  employeeId: "a",
  employeeCode: "EMP-0001",
  nameEn: "Ana",
  storeId: "store-a",
  storeCode: "SHP-001",
  storeNameEn: "Olaya",
  storeNameAr: "العليا",
  base: 5000,
  bonus: 500,
  advances: 200,
  deductions: 100,
});

const shopB = draft({
  employeeId: "b",
  employeeCode: "EMP-0002",
  nameEn: "Bob",
  storeId: "store-b",
  storeCode: "SHP-002",
  storeNameEn: "Malaz",
  base: 3000,
});

const unassigned = draft({
  employeeId: "c",
  employeeCode: "EMP-0003",
  nameEn: "No Store",
  storeId: null,
  base: 1000,
});

describe("buildSalaryReport", () => {
  it("aggregates blueprint net formula in one pass", () => {
    const report = buildSalaryReport(
      [
        draft({
          employeeId: "a",
          employeeCode: "EMP-0001",
          nameEn: "Ana",
          base: 5000,
          bonus: 500,
          advances: 200,
          deductions: 100,
        }),
        draft({
          employeeId: "b",
          employeeCode: "EMP-0002",
          nameEn: "Bob",
          base: 3000.129,
          bonus: 0,
          advances: 0,
          deductions: 0,
        }),
      ],
      { year: 2026, month: 11, label: "November 2026" },
    );

    expect(report.filename).toBe("salary-report-2026-11-all-stores");
    expect(report.storeLabel).toBe("All Stores");
    expect(report.periodLabel).toBe("November 2026");
    expect(report.totals.headcount).toBe(2);
    expect(report.rows[0]?.net).toBe(5200);
    expect(report.rows[1]?.base).toBe(3000.13);
    expect(report.totals.base).toBe(8000.13);
    expect(report.totals.bonus).toBe(500);
    expect(report.totals.advances).toBe(200);
    expect(report.totals.deductions).toBe(100);
    expect(report.totals.net).toBe(8200.13);
  });

  it("keeps unassigned employees on All stores and drops them for one store", () => {
    const drafts = [shopA, shopB, unassigned];
    expect(filterPayrollDrafts(drafts, "").map((row) => row.employeeId)).toEqual(["a", "b", "c"]);
    expect(filterPayrollDrafts(drafts, "store-a").map((row) => row.employeeId)).toEqual(["a"]);
    expect(filterPayrollDrafts(drafts, "store-missing")).toEqual([]);
  });

  it("builds PDF, Excel, and Mudad payloads from the active store only", () => {
    const filtered = filterPayrollDrafts([shopA, shopB, unassigned], "store-a");
    const report = buildSalaryReport(
      filtered,
      { year: 2026, month: 11, label: "November 2026" },
      { allStores: false, storeCode: "SHP-001", storeLabel: "Olaya" },
    );

    expect(report.filename).toBe("salary-report-2026-11-shp001");
    expect(report.mudadFilename).toBe("payroll-mudad-2026-11-shp001");
    expect(report.storeLabel).toBe("Olaya");
    expect(report.totals).toEqual({
      headcount: 1,
      base: 5000,
      bonus: 500,
      advances: 200,
      deductions: 100,
      net: 5200,
    });
    expect(report.rows.map((row) => row.employeeCode)).toEqual(["EMP-0001"]);

    const excel = salaryExcelRows(report);
    expect(excel.map((row) => row.code)).toEqual(["EMP-0001", "Totals"]);
    expect(excel.at(-1)?.net).toBe("5200.00");
    expect(excel.some((row) => "storeId" in row || "store_id" in row)).toBe(false);

    const csv = buildMudadCsv(report);
    const [header, ...lines] = csv.split("\r\n");
    expect(header?.split(",")).toEqual([...MUDAD_CSV_HEADERS]);
    expect(header).not.toMatch(/store/i);
    expect(lines).toEqual([
      "EMP-0001,1234567890,RJHI,SA0000000000000000000000,5000.00,500.00,100.00,5200.00",
    ]);
  });

  it("exports an empty store as zero totals and a header-only Mudad file", () => {
    const report = buildSalaryReport(
      filterPayrollDrafts([shopA, unassigned], "store-missing"),
      { year: 2026, month: 3, label: "March 2026" },
      { allStores: false, storeCode: "SHP-009", storeLabel: "Empty" },
    );
    expect(report.rows).toEqual([]);
    expect(report.totals.headcount).toBe(0);
    expect(report.filename).toBe("salary-report-2026-03-shp009");
    expect(buildMudadCsv(report)).toBe(MUDAD_CSV_HEADERS.join(","));
    expect(salaryExcelRows(report)).toEqual([
      {
        code: "Totals",
        iqama: "",
        bankCode: "",
        iban: "",
        name: "0",
        base: "0.00",
        bonus: "0.00",
        advances: "0.00",
        deductions: "0.00",
        net: "0.00",
      },
    ]);
  });

  it("handles an empty payroll without allocating fake totals", () => {
    const report = buildSalaryReport([], {
      year: 2026,
      month: 1,
      label: "January 2026",
    });
    expect(report.rows).toEqual([]);
    expect(report.totals).toEqual({
      headcount: 0,
      base: 0,
      bonus: 0,
      advances: 0,
      deductions: 0,
      net: 0,
    });
  });
});

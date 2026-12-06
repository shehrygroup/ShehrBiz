import { describe, expect, it } from "vitest";
import { buildSalaryReport } from "./salary-report";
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
    payrollId: null,
    base: 0,
    bonus: 0,
    advances: 0,
    deductions: 0,
    saved: true,
    ...partial,
  };
}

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

    expect(report.filename).toBe("salary-report-2026-11");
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

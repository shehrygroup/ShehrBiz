import { describe, expect, it } from "vitest";
import {
  columnFlex,
  formatReportGeneratedAt,
  hasReportTotals,
  mmToPt,
  resolveReportBrand,
  resolveReportOrientation,
} from "./report-standard";

describe("report standard helpers", () => {
  it("converts letterhead millimetres to PDF points", () => {
    expect(mmToPt(10)).toBeCloseTo(28.34645669, 5);
    expect(mmToPt(Number.NaN)).toBe(0);
  });

  it("resolves brand defaults from institution settings", () => {
    const brand = resolveReportBrand({
      id: "1",
      company_name_en: "Shehry Trading",
      company_name_ar: "شهري",
      logo_key: null,
      cr_number: "101",
      tax_id: "3",
      address: "Riyadh",
      phone: "050",
      email: "ops@example.com",
      admin_whatsapp: null,
      letterhead_top_mm: 12,
      letterhead_bottom_mm: 8,
      watermark_opacity: 0.1,
    });
    expect(brand.company).toBe("Shehry Trading");
    expect(brand.companyAr).toBe("شهري");
    expect(brand.letterheadTopMm).toBe(12);
    expect(brand.taxId).toBe("3");
  });

  it("auto-selects landscape for wide tables", () => {
    expect(
      resolveReportOrientation({
        columns: Array.from({ length: 8 }, (_, i) => ({
          key: `c${i}`,
          header: `C${i}`,
        })),
      }),
    ).toBe("landscape");
    expect(
      resolveReportOrientation({
        orientation: "portrait",
        columns: Array.from({ length: 10 }, (_, i) => ({
          key: `c${i}`,
          header: `C${i}`,
        })),
      }),
    ).toBe("portrait");
  });

  it("detects totals and formats generated stamps", () => {
    expect(
      hasReportTotals({ net: "12.00" }, [{ key: "net", header: "Net" }]),
    ).toBe(true);
    expect(hasReportTotals({ net: "  " }, [{ key: "net", header: "Net" }])).toBe(
      false,
    );
    expect(columnFlex({ key: "a", header: "A", weight: 2 })).toBe(2);
    expect(formatReportGeneratedAt("2026-12-06 10:00:00 UTC")).toBe(
      "2026-12-06 10:00:00 UTC",
    );
    expect(formatReportGeneratedAt()).toMatch(/UTC$/);
  });
});

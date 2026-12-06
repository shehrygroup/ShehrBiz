import { describe, expect, it } from "vitest";
import {
  A4_LABEL_COUNT,
  A4_LABEL_H_MM,
  A4_LABEL_W_MM,
  A4_PAGE_H_MM,
  A4_PAGE_W_MM,
  a4SheetMetrics,
} from "./label-types";

describe("a4SheetMetrics", () => {
  it("centers the default 3×11 sheet on A4", () => {
    const metrics = a4SheetMetrics(A4_LABEL_W_MM, A4_LABEL_H_MM);
    expect(metrics.sheetW).toBe(A4_PAGE_W_MM);
    expect(metrics.marginX).toBe(0);
    expect(metrics.sheetH).toBeCloseTo(A4_ROWS_HEIGHT(), 5);
    expect(metrics.marginY).toBeCloseTo((A4_PAGE_H_MM - metrics.sheetH) / 2, 5);
    expect(A4_LABEL_COUNT).toBe(33);
  });

  it("keeps custom cell sizes and adds side margins when needed", () => {
    const metrics = a4SheetMetrics(65, 25);
    expect(metrics.cellW).toBe(65);
    expect(metrics.cellH).toBe(25);
    expect(metrics.sheetW).toBe(195);
    expect(metrics.marginX).toBeCloseTo((A4_PAGE_W_MM - 195) / 2, 5);
    expect(metrics.sheetH).toBe(275);
    expect(metrics.marginY).toBeCloseTo((A4_PAGE_H_MM - 275) / 2, 5);
  });
});

function A4_ROWS_HEIGHT() {
  return 11 * A4_LABEL_H_MM;
}

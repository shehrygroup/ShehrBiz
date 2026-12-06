"use client";

import {
  A4_COLS,
  A4_LABEL_COUNT,
  A4_LABEL_H_MM,
  A4_LABEL_W_MM,
  A4_PAGE_H_MM,
  A4_PAGE_W_MM,
  A4_ROWS,
  a4SheetMetrics,
  type LabelEmployee,
} from "./label-types";

function storeLine(row: LabelEmployee): string {
  const name = row.store_name_en ?? row.store_name_ar ?? "";
  if (row.store_code && name) return `${row.store_code} · ${name}`;
  return row.store_code || name || "";
}

export function LabelCell({
  employee,
  preferArabic,
}: {
  employee: LabelEmployee | null;
  preferArabic?: boolean;
}) {
  if (!employee) {
    return <div className="label-cell label-cell--empty" />;
  }
  const primaryName =
    preferArabic && employee.name_ar?.trim()
      ? employee.name_ar.trim()
      : employee.name_en;
  const secondaryName =
    preferArabic && employee.name_ar?.trim()
      ? employee.name_en !== primaryName
        ? employee.name_en
        : null
      : employee.name_ar?.trim() || null;
  const shop = storeLine(employee);

  return (
    <div className="label-cell">
      <p className="label-name">{primaryName}</p>
      {secondaryName ? <p className="label-meta label-meta--secondary">{secondaryName}</p> : null}
      <p className="label-meta tabular-nums">{employee.employee_code ?? "—"}</p>
      {shop ? <p className="label-meta">{shop}</p> : null}
      {employee.job_position ? (
        <p className="label-meta">{employee.job_position}</p>
      ) : null}
    </div>
  );
}

/** A4 sheet: 3×11 cells. `startIndex` is 1-based (1–33). */
export function A4LabelSheet({
  employees,
  startIndex,
  widthMm = A4_LABEL_W_MM,
  heightMm = A4_LABEL_H_MM,
  preferArabic = false,
}: {
  employees: LabelEmployee[];
  startIndex: number;
  widthMm?: number;
  heightMm?: number;
  preferArabic?: boolean;
}) {
  const { cellW, cellH, sheetW, sheetH, marginX, marginY } = a4SheetMetrics(
    widthMm,
    heightMm,
  );
  const start = Math.min(A4_LABEL_COUNT, Math.max(1, startIndex)) - 1;
  const cells: Array<LabelEmployee | null> = Array.from(
    { length: A4_LABEL_COUNT },
    () => null,
  );
  employees.forEach((employee, index) => {
    const slot = start + index;
    if (slot < A4_LABEL_COUNT) cells[slot] = employee;
  });

  return (
    <div
      className="label-page-a4"
      style={{
        width: `${A4_PAGE_W_MM}mm`,
        height: `${A4_PAGE_H_MM}mm`,
        padding: `${marginY}mm ${marginX}mm`,
      }}
    >
      <div
        className="label-sheet-a4"
        style={{
          width: `${sheetW}mm`,
          height: `${sheetH}mm`,
          gridTemplateColumns: `repeat(${A4_COLS}, ${cellW}mm)`,
          gridTemplateRows: `repeat(${A4_ROWS}, ${cellH}mm)`,
        }}
      >
        {cells.map((employee, index) => (
          <LabelCell key={index} employee={employee} preferArabic={preferArabic} />
        ))}
      </div>
    </div>
  );
}

/** Thermal strip: one label per employee at configured mm size. */
export function ThermalLabelStrip({
  employees,
  widthMm,
  heightMm,
  preferArabic = false,
}: {
  employees: LabelEmployee[];
  widthMm: number;
  heightMm: number;
  preferArabic?: boolean;
}) {
  return (
    <div className="label-strip-thermal">
      {employees.map((employee) => (
        <div
          key={employee.id}
          className="label-thermal-frame"
          style={{ width: `${widthMm}mm`, height: `${heightMm}mm` }}
        >
          <LabelCell employee={employee} preferArabic={preferArabic} />
        </div>
      ))}
    </div>
  );
}

export const LABEL_PRINT_STYLES = `
  @page { size: A4; margin: 0; }
  * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  html, body { margin: 0; padding: 0; font-family: Arial, Helvetica, sans-serif; color: #141820; }
  .label-page-a4 {
    page-break-after: always;
    overflow: hidden;
  }
  .label-sheet-a4 {
    display: grid;
    margin: 0;
  }
  .label-strip-thermal {
    display: flex;
    flex-direction: column;
    gap: 0;
  }
  .label-thermal-frame {
    page-break-after: always;
    overflow: hidden;
  }
  .label-cell {
    overflow: hidden;
    padding: 1.1mm 1.6mm;
    border: 0.15mm solid #cbd5e1;
    display: flex;
    flex-direction: column;
    justify-content: center;
    gap: 0.15mm;
    height: 100%;
    width: 100%;
  }
  .label-cell--empty { border-color: transparent; }
  .label-name {
    margin: 0;
    font-size: 8.5pt;
    font-weight: 700;
    line-height: 1.1;
    color: #152C5B;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .label-meta {
    margin: 0;
    font-size: 6.5pt;
    line-height: 1.15;
    color: #334155;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .label-meta--secondary {
    font-size: 6pt;
    color: #64748b;
  }
`;

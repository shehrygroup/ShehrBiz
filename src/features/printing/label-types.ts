export type LabelEmployee = {
  id: string;
  employee_code: string | null;
  name_en: string;
  name_ar: string | null;
  job_position: string | null;
  store_code: string | null;
  store_name_en: string | null;
  store_name_ar: string | null;
};

/** Default European 33-up sheet cell (3×11). */
export const A4_LABEL_W_MM = 70;
export const A4_LABEL_H_MM = 25.4;
export const A4_COLS = 3;
export const A4_ROWS = 11;
export const A4_LABEL_COUNT = A4_COLS * A4_ROWS;
/** Center the 3×11 grid on A4 (210×297) when using default 70×25.4 cells. */
export const A4_PAGE_W_MM = 210;
export const A4_PAGE_H_MM = 297;

export function a4SheetMetrics(widthMm = A4_LABEL_W_MM, heightMm = A4_LABEL_H_MM) {
  const cellW = widthMm > 0 ? widthMm : A4_LABEL_W_MM;
  const cellH = heightMm > 0 ? heightMm : A4_LABEL_H_MM;
  const sheetW = A4_COLS * cellW;
  const sheetH = A4_ROWS * cellH;
  const marginX = Math.max(0, (A4_PAGE_W_MM - sheetW) / 2);
  const marginY = Math.max(0, (A4_PAGE_H_MM - sheetH) / 2);
  return { cellW, cellH, sheetW, sheetH, marginX, marginY };
}

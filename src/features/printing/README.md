# printing

Admin universal toolbar (Print / PDF / Excel / CSV).

- `PageExportProvider` wraps the admin shell
- Pages call `useRegisterPageExport(() => ExportTable | null)` to supply rows
- **All tabular PDFs** use the shared standard in `report-chrome.tsx` / `pdf.tsx`:
  - Institutional letterhead (logo, EN/AR name, address, phone, email, VAT, CR)
  - Accent bar + centered low-opacity watermark
  - Optional subtitle, KPI summary strip, totals row, compliance notes
  - Page footer with generated timestamp + page numbers
  - Auto landscape when a table has 8+ columns
- Excel uses `xlsx`; CSV is client-built; Print uses `window.print()` (sidebar hidden)

## Address labels

- `LabelsDialog` from Employees → Print labels
- A4 33-label sheet (default `70 × 25.4 mm`, 3×11) with start cell, or thermal strip
- Cell size comes from Settings → Address labels (`label_print_settings` width/height)
- A4 sheet is centered on 210×297 mm so stock alignment matches physical labels
- Typography fits the cell (ellipsis) and shows EN/AR name details
- Print via `react-to-print`

## CR80 ID cards

- Employee card → ID Card dialog + `id-card-pdf.tsx`
- Remains CR80-only (`54 × 85.6 mm`); not an A4 report

## Salary slips / salary report

- Slips and the monthly salary report reuse the same letterhead/watermark chrome
- Salary report also exposes Mudad CSV + Excel from Payroll

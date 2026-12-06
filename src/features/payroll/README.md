# payroll

Admin monthly payroll at `/employees/payroll` (linked from Employees).

- Period defaults to previous Riyadh calendar month
- Pre-calc warning, then draft from `employee_salaries` + period `employee_advances`
- First-month pro-rata from `date_of_joining`
- Upsert `monthly_payrolls` (admin RLS only)
- **Salary report PDF** (letterhead + watermark, landscape A4, KPI strip, row table, totals)
- Mudad/WPS **CSV + Excel** download (Bank Code + IBAN; warns when missing)
- Formula: `Net = Basic + Bonus − Advances − Deductions`
- Single-pass totals via `buildSalaryReport` (memoized on screen)

Store salary advances live under `src/features/advances/`.

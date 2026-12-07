# Phase 2 Implementation Plan — SehryBiz ERP

**Status:** **Approved** by Anas ("do it", Asia/Riyadh Mon Dec 7, 2026). Implementation present on repo `main`; see `docs/phase-2-build-status.md` for reconcile verification. No further greenfield rewrite under this phase.

**Project root:** `F:\new project\SehryBiz`

**Sources:** `docs/BLUEPRINT.md` (§3 role matrix, §4 pages, §5 schema, §6 folder map), `.cursor/rules/erp-rules.mdc`, Agent Store `docs/phase-1-plan.md`, `docs/phase-1-build-status.md`, live `src/` tree after Phase 1.

---

## Blueprint Phase 2 quote / how Phase 2 was chosen

Blueprint **§6** is titled:

> **## 6. Modular Folder Structure & 8-Phase Cursor Build Sequence**

The document then lists the modular `src/features/*` tree but **does not enumerate Phase 1…Phase 8**. There is no explicit "Phase 2 = …" section anywhere in `BLUEPRINT.md` (file ends at the folder map, ~205 lines).

**Assumption (stated clearly):** Phase 1 already delivered foundation (schema `001`, libs, i18n, login, Admin 11-shell placeholders, Store 8-icon home + stub routes). **Phase 2 is the natural next slice: first real Admin/Store CRUD modules that unlock daily operations** — stand up shops and people, then wire the Store 8-icon money/people entry paths and their Admin counterparts. Later Blueprint pages (full Dashboard analytics, Master Expiry Alerts, Stakeholders, Payroll/Mudad, print designers, full Settings/automation) are deferred to later phases of the implied 8-phase sequence.

---

## A. Phase 2 Scope and Out-of-Scope

### In scope (Phase 2) — cite Blueprint §3 role matrix, §4 Pages 2–7 + 10 (Approvals), §6 feature folders

| Area | Blueprint anchor | Deliverable |
| :--- | :--- | :--- |
| **Shops** | §4 Page 3 | Admin card CRUD: photo, name, `SHP-###`, category, Maps, edit, full details, soft-delete |
| **Vehicles** | §4 Page 4 | Admin CRUD + doc uploads (Istimara/Insurance/Fahas/Operating Card) + Hijri/Gregorian expiry + in-module expiry indicators |
| **Employees** | §4 Page 2 (minus full payroll) | Admin card view (6 icon actions), universal search, add/edit, full details; Store: Add Employee (no salary → `pending`), Update Cards, Transfer/Status, Salary Advance |
| **Approvals** | §4 Page 10 | Admin queue Pending / Approved / Rejected; set Base Salary on approve; mandatory reject reason |
| **Sales** | §4 Page 5 | Store Daily Sales (server date, lock after submit, payment-method breakdown + commission/VAT); Admin all-stores view/edit |
| **Cash Handover** | §4 Page 5 | Store handover form; Admin expected-cash vs variance recon (basic) |
| **Billing** | §4 Page 6 (core) | Store Add Bill (ZATCA QR client scan, company ID/Name RPC search + quick-add, 4 payment options, credit status); Admin tax-company directory + bills + credit payables |
| **Expenses** | §4 Page 7 | Store + Admin expense entry (categories, receipt R2, payment method) |
| **Settings (subset)** | §4 Page 11 (partial) | **Users** (create/assign/deactivate store users) + **Sales Payment Methods & Commission** — prerequisites for ops |
| **i18n / media** | §2, rules | Extend EN/AR strings for Phase 2 forms; reuse WebP + R2 + `useAutoDraft` + Hijri |

### Explicitly out of scope (later phases)

- **Comprehensive Dashboard** full KPIs/charts/WhatsApp digest (§4 Page 1)
- **Master Expiry Alert** unified page (§4 Page 9) — vehicles may show local expiry badges only
- **Stakeholders / Partners** ledger (§4 Page 8)
- **Monthly Automatic Payroll**, Mudad/WPS export, 5th-of-month salary emails (§4 Page 2 payroll block)
- **ZATCA Quarterly VAT Return** PDF/Excel pack (§4 Page 6 VAT subsection) — basic bill VAT fields stay in Phase 2; quarterly return UI later
- **Printing suite:** Universal Output Toolbar live engines, letterhead/watermark designer, CR80 background designer, A4-33 / thermal label designers (§4 Page 11 designers + §6 `printing/`)
- Full **Settings**: institution letterhead designer, ID-card designer, label designer, Storage Health, Audit viewer UI polish, Trash recovery UI, Automation/cron panels
- `pg_cron` jobs, Google Workspace SMTP / Drive backup wiring, PWA/Tauri packaging
- Any new package installs or SQL **until this plan is approved**

### Current tree note (observation, not scope change)

Phase 1 status said Admin placeholders + Store stubs (`PlaceholderPage` / `StoreStubPage`). The **live** tree under `F:\new project\SehryBiz\src\app` already wires Admin/Store feature routes to real `features/*` screens (those stub components remain in `src/components/layout/` but are unused by current `page.tsx` files). Migrations beyond `001` also exist on disk, including `003_quick_add_tax_company.sql` and `005_transfer_employee.sql` (plus other `002`–`015` files). That is **post–Phase-1 drift**. This plan remains the Phase 2 **contract**. After Anas approves, work is: implement any gaps and/or **reconcile/verify** existing screens and SQL against Blueprint §3–§6 — not silent scope expansion into out-of-scope modules.

---

## B. Exact Folder / File Structure to Create or Replace

Convention: **(stub→real)** = replace Phase 1 placeholder/stub page body with feature screen. **(new)** = create. **(exist/extend)** = already present from Phase 1; extend as needed. Paths relative to `F:\new project\SehryBiz\`.

```text
supabase/migrations/
├── 001_initial_schema.sql                          # (exist — Phase 1; dependency)
├── 002_phase2_payment_methods_seed.sql             # NEW (or equivalent) — seed Cash/Mada/Visa/Mastercard/Amex/Transfer
├── 003_quick_add_tax_company.sql                   # EXISTS on disk — RPC quick_add_tax_company (slim return); include in Phase 2 SQL set
├── 005_transfer_employee.sql                       # EXISTS on disk — RPC transfer_employee + audit; include in Phase 2 SQL set
└── (optional) soft-delete patches for expenses/advances if not already in 001 / sibling 003_expenses_deleted_at / 004_advances_deleted_at

src/app/(admin)/
├── layout.tsx                                      # (exist) — keep shell; toolbar still placeholder
├── shops/page.tsx                                  # (stub→real) → ShopsScreen
├── shops/[id]/page.tsx                             # NEW — shop full details
├── vehicles/page.tsx                               # (stub→real) → VehiclesScreen
├── employees/page.tsx                              # (stub→real) → EmployeesScreen
├── employees/[id]/page.tsx                         # NEW — full details profile
├── approvals/page.tsx                              # (stub→real) → ApprovalsScreen
├── sales/page.tsx                                  # (stub→real) → AdminSales
├── billing/page.tsx                                # (stub→real) → AdminBilling
├── expenses/page.tsx                               # (stub→real) → AdminExpenses
├── settings/page.tsx                               # (stub→real) → SettingsScreen (Users + Commissions only)
├── dashboard/page.tsx                              # (exist) — remain placeholder / later phase
├── alerts/page.tsx                                 # (exist) — remain placeholder
└── stakeholders/page.tsx                           # (exist) — remain placeholder

src/app/(store)/home/
├── page.tsx                                        # (exist) — 8-icon grid
├── daily-sales/page.tsx                            # (stub→real) → StoreDailySales
├── add-bill/page.tsx                               # (stub→real) → StoreAddBill
├── expenses/page.tsx                               # (stub→real) → StoreExpenses
├── cash-handover/page.tsx                          # (stub→real) → StoreCashHandover
├── add-employee/page.tsx                           # (stub→real) → StoreAddEmployeeForm
├── update-cards/page.tsx                           # (stub→real) → StoreUpdateCards
├── salary-advance/page.tsx                         # (stub→real) → StoreSalaryAdvance
└── transfer-status/page.tsx                        # (stub→real) → StoreTransferStatus

src/app/api/
├── r2/{upload,view,delete}/route.ts                # (exist) — reuse
└── admin/users/route.ts                            # NEW — Admin user create/reset/deactivate (service role)

src/features/
├── shops/                # types, api, shops-screen, shop-card, shop-dialogs, shop-details
├── vehicles/             # types, api, expiry, vehicles-screen, vehicle-card, vehicle-dialogs
├── employees/            # Admin screens + store-add-employee + store-update-cards
├── advances/             # store-salary-advance
├── transfers/            # store-transfer-status
├── alerts-approvals/     # approvals-screen only in Phase 2
├── sales/                # calc, store-daily-sales, admin-sales
├── cash-handover/        # store-cash-handover, admin-recon-panel
├── billing/              # zatca/qr-scan, store-add-bill, admin-billing, company-dialogs
├── expenses/             # store-expenses, admin-expenses, expense-form-dialog
└── settings-system/      # settings-screen (Users + Commissions), users-*, commissions-panel

src/components/media/     # photo-field, photo-camera, photo-cropper, private-r2-image
src/i18n/{en,ar}.ts       # extend all Phase 2 strings
```

**Do not create in Phase 2:** `features/payroll/*` implementation, `features/printing/*` engines, `features/stakeholders/*`, dashboard analytics, expiry-alerts screen, ops/cron lib, SMTP/Drive.

---

## C. Features / Modules — Routes, Roles, Key Forms & Tables

| Module | Routes | Role | Key UI | Tables / RPCs |
| :--- | :--- | :--- | :--- | :--- |
| Shops | `/shops`, `/shops/[id]` | Admin | Card grid, search, add/edit, soft-delete, details | `stores` |
| Vehicles | `/vehicles` | Admin | Docs+expiry, assign store/driver | `vehicles`, `stores`, `employees` |
| Employees | `/employees`, `/employees/[id]` | Admin | Universal search, 6-icon cards, soft-delete | `employees`; salaries via Approvals only |
| Approvals | `/approvals` | Admin | Pending/Approved/Rejected; salary on approve | `employees`, `employee_salaries` |
| Add Employee | `/home/add-employee` | Store | Non-salary form + photo; `pending` | `employees` |
| Update Cards | `/home/update-cards` | Store | Iqama/Baladiya renew + old R2 delete | `employees` |
| Salary Advance | `/home/salary-advance` | Store | Amount, date, method, notes | `employee_advances` |
| Transfer / Status | `/home/transfer-status` | Store | Transfer store; Active/Inactive | `employee_transfers`; RPC `transfer_employee` |
| Daily Sales | `/home/daily-sales` | Store | Auto date, method rows, lock | `daily_sales`, `daily_sale_breakdowns`, `sales_payment_methods` |
| Sales (Admin) | `/sales` | Admin | All stores, unlock/edit, recon | same + `cash_handovers` |
| Cash Handover | `/home/cash-handover` | Store | bank_deposit / admin_handover + slip | `cash_handovers` |
| Add Bill | `/home/add-bill` | Store | ZATCA QR, company search/quick-add, 4 pay methods | `bills`; RPC `search_tax_companies`, `quick_add_tax_company` |
| Billing (Admin) | `/billing` | Admin | Tax company CRUD, bills, credit payables | `tax_companies`, `bills` |
| Expenses | `/home/expenses`, `/expenses` | Store / Admin | Category, receipt, method | `expenses` |
| Settings Users | `/settings` (Users) | Admin | Create/assign/reset/deactivate | `user_profiles` + Auth admin API |
| Settings Commissions | `/settings` (Commissions) | Admin | Rates + VAT-on-commission | `sales_payment_methods` |

**Still placeholder after Phase 2:** `/dashboard`, `/alerts`, `/stakeholders` (and Settings tabs beyond Users/Commissions).

---

## D. New Migrations / RPCs Beyond `001`

| Migration / change | Purpose | On-disk note |
| :--- | :--- | :--- |
| Seed `sales_payment_methods` | Cash, Mada, Visa, Mastercard, American Express, Bank Transfer | May need new file if not seeded in `001`/`002` |
| RPC `quick_add_tax_company(...)` | Store-safe insert; slim return shape only | **Present:** `supabase/migrations/003_quick_add_tax_company.sql` |
| RPC `transfer_employee(employee_id, to_store_id, notes)` | Atomic transfer + update `employees.store_id` | **Present:** `supabase/migrations/005_transfer_employee.sql` |
| Soft-delete on ops tables | `expenses` / `employee_advances` `deleted_at` if missing from `001` | Sibling files `003_expenses_deleted_at.sql`, `004_advances_deleted_at.sql` exist (duplicate `003_` prefix — re-baseline on apply) |
| Grants | `EXECUTE` on new RPCs to `authenticated`; full `tax_companies` remains Admin-only | — |

**No** Phase 2 requirement for: `pg_cron`, Drive backup, payroll notification automation.

Treat on-disk `002`–`015` as **unapproved drift** until Anas accepts this plan; then apply the Phase-2-needed subset (at minimum seed + `003_quick_add_tax_company` + `005_transfer_employee`) or re-baseline names.

---

## E. Dependencies on Phase 1 Manual Steps

Phase 2 planning is **not blocked**, but runtime/dev verification depends on Anas completing:

1. Fill `F:\new project\SehryBiz\.env.local` from `.env.local.example` (Supabase + R2; service role for Users API).
2. Apply `supabase/migrations/001_initial_schema.sql` to the target Supabase project.
3. Create first Admin in Supabase Auth + `user_profiles` (`role=admin`, `is_active=true`).
4. Confirm private R2 bucket works with `/api/r2/*`.

Until those exist, Phase 2 code can be authored against the schema contract, but end-to-end smoke tests will fail.

---

## F. Numbered Implementation Order

1. **Anas approves this Phase 2 plan** — no feature code under this phase until then.
2. Confirm Phase 1 manual deps (env, `001` applied, Admin user) or proceed code-only with noted blocker.
3. Author/apply Phase 2 SQL: payment-method seed + confirm/apply `003_quick_add_tax_company` + `005_transfer_employee` (+ soft-delete patches if needed).
4. Shared media primitives: photo capture/crop/field + `PrivateR2Image` (if not already solid).
5. **Settings subset:** Users API + UI, then Commissions panel (unblocks store logins + sales calc).
6. **Shops** Admin CRUD + details route.
7. **Vehicles** Admin CRUD + doc/expiry fields.
8. **Employees** Admin screens (card/search/dialogs/details/soft-delete).
9. **Approvals** queue + salary write to `employee_salaries`.
10. Store **Add Employee** → **Update Cards** → **Salary Advance** → **Transfer/Status**.
11. **Sales calc** helper + Store Daily Sales (lock) + Admin Sales.
12. **Cash Handover** Store form + Admin variance panel (recommend embed on `/sales`).
13. **Expenses** Store + Admin.
14. **Billing:** ZATCA client decode, Store Add Bill, Admin companies + bills/credit.
15. Extend `en.ts` / `ar.ts`; RTL pass on all new forms (44px targets, `useAutoDraft` on long mobile forms).
16. Smoke: Admin vs Store RLS, sales lock, tax RPC strip, R2 renew-delete, approval salary path.
17. Stop — await Phase 3 plan (Dashboard / Alerts / Stakeholders / Payroll / Printing / full Settings / automation).

---

## G. Open Questions / Assumptions

1. **Phase numbering:** Blueprint §6 names an 8-phase sequence but does not define Phase 2. **Assumption:** Phase 2 = master data + daily Store/Admin ops CRUD as in §A.
2. **VAT Return UI:** Deferred; bill-level tax fields remain in Phase 2.
3. **Employee ID Card / PRO PDF pack:** Blueprint Page 2 includes them; **assumption:** Phase 2 ships Full Details page; CR80 print/PRO pack wait for printing phase unless Anas wants a minimal path now.
4. **Cash recon placement:** Embed Admin variance on `/sales` vs separate panel — **recommend `/sales`**.
5. **Service role for Users API:** Required so Admin is not logged out; `SUPABASE_SERVICE_ROLE_KEY` server-only.
6. **Existing advanced code/migrations on disk:** Out of band relative to Phase 1 status; after approval, prefer Blueprint-aligned verify/fix over duplicate rewrite. Already-present `003_quick_add_tax_company.sql` and `005_transfer_employee.sql` should be reused, not rewritten.
7. **Dashboard/Alerts/Stakeholders placeholders:** Remain "coming soon" through Phase 2 (even if live tree already has screens — those stay out of Phase 2 *approval scope* until a later phase plan).
8. **Duplicate bill / duplicate daily_sales warnings:** In scope for Phase 2 (Blueprint §2 anti-fraud).
9. **Duplicate migration prefix `003_`:** Two files share `003_` (`expenses_deleted_at` and `quick_add_tax_company`) — resolve ordering before apply.

---

## H. Explicit — No Code Until Anas Approves

**No Phase 2 application code, SQL migration contents, or package installs are authorized by this planning task.**

This document defines Phase 2 scope, folder structure, routes, and SQL needs only. **Implementation waits for Anas approval.**

---

### Traceability checklist

- [x] Scope cites Blueprint §3 / §4 / §6 (phases inferred — §G.1)
- [x] Stub→real map for Admin shops/vehicles/employees/approvals/sales/billing/expenses/settings-subset + all 8 Store home routes
- [x] Roles Admin vs Store called out per module
- [x] Migrations/RPCs beyond `001` listed (incl. existing `003_quick_add_tax_company`, `005_transfer_employee`)
- [x] Phase 1 manual deps (env, migration, Admin) noted non-blocking for the plan
- [x] Numbered implementation order
- [x] Open questions / assumptions
- [x] Explicit no-code-until-approval gate

# settings-system

Admin Settings tabs:

1. **Users** — create/edit/archive via `/api/admin/users` (service role)
2. **Institution** — `institution_settings` letterhead, logo (R2 `templates/`), WhatsApp digest number
3. **Commissions** — edit `sales_payment_methods` rates, VAT-on-commission, active flag
4. **Address labels** — `label_print_settings` defaults (A4 33 / thermal mm)
5. **ID cards** — `id_card_templates` CR80 field layout toggles
6. **Audit** — read-only `audit_logs` with filters, detail drawer, export
7. **Trash** — soft-deleted rows restore (`deleted_at = null`)
8. **Health** — trash + 7-day audit counts + last `keep_alive`; the hourly `schedule` dispatcher is triggered by an external scheduler
9. **Automation** — `salary_slip_email` / `monthly_drive_backup` / `nightly_digest` (manual)

Unattended: `GET/POST /api/admin/automation/cron` (also `/api/cron/ops`) with `AUTOMATION_CRON_SECRET` or `CRON_SECRET` in a request header — see `src/lib/ops/README.md` for the external hourly dispatcher and Vercel Hobby-safe schedule.

**Go-live:** set SMTP / Drive / cron env, institution email, then smoke Automation + Health — full checklist in `src/lib/ops/README.md` → Production ops.

Related: `governance-api.ts`, `audit-panel.tsx`, `trash-panel.tsx`, `health-panel.tsx`,
migrations `007_governance_audit_expand.sql`, `009_keep_alive_cron.sql`.

# Ops automation

## Production setup

1. Configure host environment variables (see the repository [`.env.example`](../../../.env.example)):
   - Supabase: `NEXT_PUBLIC_SUPABASE_URL`; public key `NEXT_PUBLIC_SUPABASE_ANON_KEY` or fallback `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`; server admin key `SUPABASE_SERVICE_ROLE_KEY` or fallback `SUPABASE_SECRET_KEY`
   - R2: `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME`; optionally `R2_ENDPOINT`
   - Gmail SMTP: `GMAIL_SMTP_USER`, `GMAIL_SMTP_APP_PASSWORD`; optionally `GMAIL_SMTP_FROM`
   - Google Drive: `GOOGLE_DRIVE_FOLDER_ID`, `GOOGLE_SERVICE_ACCOUNT_EMAIL`, `GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY`
   - Cron: `AUTOMATION_CRON_SECRET` (preferred) or `CRON_SECRET`
2. Set `institution_settings.email` so the nightly digest has a recipient.
3. Test manual automation from Settings → Automation. Missing SMTP or Drive configuration returns a clear `skipped` result.
4. After the keep-alive cron runs, verify Settings → Health and Automation logs.
5. Migration `009_keep_alive_cron` also schedules a twice-weekly `pg_cron` ping as a database anti-pause measure.

## Manual admin jobs

Jobs can be started from Settings → Automation or `POST /api/admin/automation/run` with an admin session:

| Job | Delivery |
|---|---|
| `salary_slip_email` | Gmail SMTP — previous-month salary slip PDFs to employees with email |
| `monthly_drive_backup` | Google Drive JSON snapshot |
| `nightly_digest` | Gmail SMTP — daily admin summary |

## Unattended cron

Both endpoints use the same handler:

- `GET` / `POST` `/api/admin/automation/cron`
- `GET` / `POST` `/api/cron/ops`

Set `AUTOMATION_CRON_SECRET` (preferred) or `CRON_SECRET`. Requests must provide that secret in one of these headers:

- `Authorization: Bearer <secret>`
- `x-cron-secret: <secret>`

Secrets in query strings are not accepted. The `job` query parameter selects a job and is not a credential.

### Vercel Hobby-compatible schedule

Vercel Hobby does not allow sub-daily cron schedules. This repository's [`vercel.json`](../../../vercel.json) therefore contains only the twice-weekly `keep_alive` request (`0 4 * * 0,3` UTC). Do not add the hourly dispatcher to Vercel Cron.

Configure an external scheduler such as cron-job.org to send a GET request every hour to:

```text
https://YOUR_DEPLOYMENT_HOST/api/cron/ops?job=schedule
```

Add a custom request header (do not include the secret in the URL):

```text
Authorization: Bearer YOUR_AUTOMATION_CRON_SECRET
```

Alternatively, send `x-cron-secret: YOUR_AUTOMATION_CRON_SECRET`. The secret must match the deployment's `AUTOMATION_CRON_SECRET` (or `CRON_SECRET` if the preferred variable is unset). Every-hour requests can run in UTC; the dispatcher evaluates each request against `Asia/Riyadh`.

The dispatcher runs these child jobs in their Riyadh time windows:

| Window | Job |
|---|---|
| Hour `23` daily | `nightly_digest` |
| Day `1`, hour `2` | `monthly_drive_backup` |
| Day `5`, hour `9` | `salary_slip_email` |

Same-day idempotency: a logged `ok` or `partial` run prevents that child from running again on the same Riyadh date. `skipped` does not count as a completed run, so a later dispatcher invocation can retry. Hours without due jobs return `ok` without writing a parent log.

Use the endpoint's HTTP status to detect failures: `503` means no cron secret is configured, `401` means the header is missing or incorrect, `400` means an invalid job or request body, and `500` means job execution failed.

Manual/external job selection is supported with `?job=nightly_digest`, `?job=monthly_drive_backup`, `?job=salary_slip_email`, or `?job=keep_alive`. To run the dispatcher directly:

```bash
curl -sS -H "Authorization: Bearer $AUTOMATION_CRON_SECRET" \
  "https://YOUR_DEPLOYMENT_HOST/api/cron/ops?job=schedule"
```

## Salary slip email

Set `GMAIL_SMTP_USER` and `GMAIL_SMTP_APP_PASSWORD`; optionally set `GMAIL_SMTP_FROM`. Save payroll for the previous Riyadh calendar month under Employees → Payroll, then run **Send salary slips** or let the external hourly dispatcher run on day 5 at 09:00 KSA.

## Nightly admin digest

Set the Gmail SMTP variables above. The recipient is `institution_settings.email`, falling back to `GMAIL_SMTP_FROM` or `GMAIL_SMTP_USER`. Run **Send nightly digest** or let the external hourly dispatcher run at 23:00 KSA.

## Google Drive backup

Create a Google Cloud service account, enable the Drive API, and share the destination folder with that service account as an Editor. Set `GOOGLE_DRIVE_FOLDER_ID`, `GOOGLE_SERVICE_ACCOUNT_EMAIL`, and `GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY`. Keep the PEM private key in one line with `\\n` escapes. Run **Run monthly backup** or let the external hourly dispatcher run on day 1 at 02:00 KSA.

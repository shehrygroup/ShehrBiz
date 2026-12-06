# ShehrBiz

ShehrBiz is a bilingual (English/Arabic) business operations app built with Next.js, Supabase, Cloudflare R2, and optional Gmail SMTP / Google Drive integrations.

## Requirements

- Node.js 20.9 or newer and npm
- A Supabase project
- Optional: Cloudflare R2 credentials for file storage, Gmail app credentials for email, and a Google service account for Drive backups

## Local setup

1. Install dependencies:

   ```bash
   npm install
   ```

2. Create the local environment file and fill in the values you need:

   ```powershell
   Copy-Item .env.example .env.local
   ```

   `.env.local` is ignored by Git. Never commit service-role, R2, SMTP, Drive, or cron secrets. See [`.env.example`](./.env.example) for the complete variable list.

3. For an isolated staging environment, follow the [safe staging and role-based test setup](./docs/STAGING.md). Use `.env.staging.example` rather than production values.

4. Configure Supabase as described below, then start the app:

   ```bash
   npm run dev
   ```

   Open [http://localhost:3000](http://localhost:3000).

## Supabase migrations

Apply each migration that has not already been applied, in numeric order, to the Supabase project. Do not rerun migrations already applied to a live database. Migration numbers `003` are historically duplicated (`003_expenses_deleted_at.sql` and `003_quick_add_tax_company.sql`); keep both filenames unchanged because they are part of existing database history. New migrations use unique sequential numbers.

For an existing deployment, after migrations through `013` have been applied, run **[`supabase/migrations/014_security_trigger_and_rls_hardening.sql`](./supabase/migrations/014_security_trigger_and_rls_hardening.sql)** once in the Supabase SQL Editor. Do not edit or rename migrations `001`–`013`.

## Environment variables

| Variable | Required | Purpose |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Yes | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` / `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Yes | Supabase public key; the classic anon key takes precedence, with the Vercel publishable key as fallback |
| `SUPABASE_SERVICE_ROLE_KEY` / `SUPABASE_SECRET_KEY` | Server-side | Admin key; the classic service-role key takes precedence, with the Supabase secret key as fallback. Never expose to the browser |
| `DATABASE_URL` | No | Optional direct PostgreSQL connection for database tools. Replace `YOUR_DATABASE_PASSWORD` with the database password and percent-encode any special characters in it. Keep this value private; application requests use the Supabase URL and API keys above |
| `NEXT_PUBLIC_ADMIN_WHATSAPP` | No | WhatsApp destination shown by the admin digest |
| `R2_ACCOUNT_ID` | For R2 | Cloudflare account ID |
| `R2_ACCESS_KEY_ID` | For R2 | R2 access key |
| `R2_SECRET_ACCESS_KEY` | For R2 | R2 secret key |
| `R2_BUCKET_NAME` | For R2 | Bucket name |
| `R2_ENDPOINT` | No | Custom R2 endpoint; defaults from the account ID |
| `GMAIL_SMTP_USER` | For email | Gmail/Workspace SMTP account |
| `GMAIL_SMTP_APP_PASSWORD` | For email | Gmail app password |
| `GMAIL_SMTP_FROM` | No | Optional sender override |
| `GOOGLE_DRIVE_FOLDER_ID` | For Drive backup | Destination folder ID |
| `GOOGLE_SERVICE_ACCOUNT_EMAIL` | For Drive backup | Service account email |
| `GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY` | For Drive backup | PEM private key; preserve `\\n` escapes in one line |
| `AUTOMATION_CRON_SECRET` | For external cron | Preferred shared secret for cron endpoints |
| `CRON_SECRET` | For Vercel Cron | Vercel-compatible secret; used when `AUTOMATION_CRON_SECRET` is unset |

Email and Drive features report a clear skipped status when their optional integrations are not configured.

### Optional Supabase Agent Skills

To install Supabase instructions and resources for supported AI coding agents, run:

```bash
npx skills add supabase/agent-skills
```

## Test, lint, type-check, and build

```bash
npm test
npx tsc --noEmit
npm run lint
npm run build
```

## Deploying to Vercel

1. Import the repository into Vercel and add the environment variables from `.env.example` to the appropriate deployment environments.
2. Set `CRON_SECRET` (or `AUTOMATION_CRON_SECRET`) in Vercel so its configured keep-alive cron can authenticate.
3. Deploy. [`vercel.json`](./vercel.json) intentionally contains only the twice-weekly keep-alive cron, which is compatible with Vercel Hobby's no-sub-daily scheduling limit.
4. Configure the hourly `schedule` dispatcher using an external scheduler as described below. Do not add an hourly cron to `vercel.json`.

### Hourly Riyadh-window dispatcher

The dispatcher checks the current Asia/Riyadh hour and runs due jobs once per Riyadh day:

| Riyadh window | Job |
|---|---|
| Every day at 23:00 | `nightly_digest` |
| Day 1 at 02:00 | `monthly_drive_backup` |
| Day 5 at 09:00 | `salary_slip_email` |

Set up an external scheduler such as cron-job.org to send a **GET request every hour** to:

```text
https://YOUR_DEPLOYMENT_HOST/api/cron/ops?job=schedule
```

Configure an HTTP header on that scheduled request, either:

```text
Authorization: Bearer YOUR_AUTOMATION_CRON_SECRET
```

or:

```text
x-cron-secret: YOUR_AUTOMATION_CRON_SECRET
```

Set the same value as `AUTOMATION_CRON_SECRET` in the deployment environment. Authentication is header-only; never put the secret in the request URL. The URL's `job=schedule` parameter selects the job and is not a credential.

Cron endpoint errors use HTTP `503` when no secret is configured, `401` for invalid/missing auth, `400` for an invalid job or request body, and `500` when a job fails.

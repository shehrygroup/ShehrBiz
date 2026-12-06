# Safe staging setup

Use a separate Supabase project, Cloudflare R2 bucket, Vercel Preview environment, and test-only credentials for staging. Never point staging at production by changing only the deployment host.

## 1. Create isolated services

1. Create a dedicated Supabase project for staging. Do not link the production project to a local or CI command that writes data.
2. Apply `supabase/migrations/001_initial_schema.sql` through `017_core_crud_workflow_guards.sql` to staging in numeric order. The duplicated `003` filenames are both part of the schema history. Migration `017` adds stricter uniqueness and CHECK constraints; reconcile any pre-existing staging duplicates or invalid negative payroll rows before applying it.
3. Create a separate **private** Cloudflare R2 bucket, for example `shehrbiz-staging`. Its access key should have access only to that bucket.
4. Configure the Vercel staging branch or staging project with **Preview-only** values. Do not copy Production environment variables into Preview.

The app expects `public.user_profiles.role` to be `admin` or `store_user`. A standard `store_user` must have an `assigned_store_id`; an `admin` should have a null store assignment.

## 2. Environment variables

Copy `.env.staging.example` to `.env.staging.local` for local staging work:

```powershell
Copy-Item .env.staging.example .env.staging.local
```

Fill every placeholder before running the app or tests.

| Group | Variables | Staging requirement |
|---|---|---|
| App | `APP_ENV` | Must be `staging` for the safety check |
| Supabase public | `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` or `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Use only the staging project's URL and publishable/anon key |
| Supabase server | `SUPABASE_SERVICE_ROLE_KEY` or `SUPABASE_SECRET_KEY` | Server-only staging admin key; never add a `NEXT_PUBLIC_` prefix |
| Database tools | `DATABASE_URL` | Staging database only; percent-encode password characters |
| R2 | `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME`, optional `R2_ENDPOINT` | Use a private staging-only bucket and scoped credentials |
| Safety check | `STAGING_EXPECTED_SUPABASE_PROJECT_REF`, `STAGING_EXPECTED_R2_BUCKET_NAME`, optional `PRODUCTION_SUPABASE_PROJECT_REF`, optional `PRODUCTION_R2_BUCKET_NAME` | Expected staging identifiers and optional production blocklist values |
| Role fixtures | `STAGING_TEST_ADMIN_EMAIL`, `STAGING_TEST_ADMIN_PASSWORD`, `STAGING_TEST_USER_EMAIL`, `STAGING_TEST_USER_PASSWORD` | Unique staging accounts; passwords stay uncommitted |

Keep `NEXT_PUBLIC_ADMIN_WHATSAPP`, Gmail, Google Drive, and cron secrets blank unless a staging-specific account and endpoint have been created. In particular, do not point staging cron jobs, salary emails, or Drive backups at production recipients or destinations.

Before staging work, run:

```powershell
node --env-file=.env.staging.local scripts/check-staging-config.mjs
```

The check compares the actual Supabase project ref and R2 bucket with the expected staging values and fails if the optional production identifiers are matched. It does not connect to either service.

## 3. Supabase database and auth settings

In the staging Supabase project:

- Keep Row Level Security enabled on application tables; use the repository migrations rather than recreating policies.
- Verify `is_admin()`, `current_store_id()`, and the table policies/triggers from migrations `011` through `016` are present.
- Disable public sign-up. Users are created by a verified admin through Settings > Users.
- Set **Site URL** to the staging Vercel Preview URL (or a dedicated staging URL).
- Add only the staging application URL and local `http://localhost:3000` to allowed redirect URLs.
- Use a non-production SMTP provider or leave email delivery disabled for password-based fixtures.
- Never add `role` to client-writable auth metadata. Application authorization comes from `public.user_profiles` plus RLS.

## 4. Cloudflare R2 settings

- Use a private bucket that is different from the production bucket.
- Create an R2 API token scoped to the staging bucket, not account-wide.
- Do not enable public bucket access or use a production `r2.dev` hostname.
- Keep `R2_ENDPOINT` blank to derive the account endpoint, or set a staging-only endpoint.
- If direct browser uploads require CORS, allow only the staging web origins, `PUT` for uploads, and the `Content-Type` request header. Do not use `*` as the origin.
- Allow uploads only through the existing presigned server routes. Role checks are enforced before object URLs are issued.

## 5. Test users

One-time bootstrap in the **staging Supabase Dashboard**:

1. In Authentication > Users, add `STAGING_TEST_ADMIN_EMAIL` with auto-confirm enabled and the staging password.
2. Copy that Auth user's UUID and insert its `public.user_profiles` row with:
   - `role = 'admin'`
   - `assigned_store_id = null`
   - `is_active = true`
   - `preferred_lang = 'en'`
   - `full_name = 'Staging Admin'`
3. Sign in to staging as that admin and create one staging store.
4. In Settings > Users, create `STAGING_TEST_USER_EMAIL` as `store_user` and assign the staging store. The API creates both the Auth user and profile consistently.

Verify the two fixtures:

```sql
select
  u.email,
  p.role,
  p.assigned_store_id,
  p.is_active,
  p.deleted_at
from auth.users u
join public.user_profiles p on p.id = u.id
where u.email in ('admin.staging@example.test', 'user.staging@example.test');
```

Replace the example emails in the query with the values from the staging environment.

## 6. Role test matrix

| Scenario | Admin | Standard user |
|---|---|---|
| Sign in and land on role home | `/dashboard` | `/home` |
| Visit the other role's page directly | Redirected to `/dashboard` | Redirected to `/home` |
| Create/archive users | Allowed | Admin API returns `403` |
| Read/write another store's records | Allowed where app permits | Blocked by RLS |
| Read/write assigned-store records | Allowed | Allowed by each table policy |
| Upload/view R2 objects | Allowed for known object prefixes | Limited to assigned-store-owned records; denied prefixes remain blocked |
| Access admin-only settings/storage APIs | Allowed | `403` |

For employee creation, the standard user submits all non-salary identity, contact,
bank, employment, and card-expiry details. The client payload explicitly
excludes salary and overrides store/approval values; the database additionally
requires `store_id = current_store_id()` and `approval_status = 'pending'`.
The first passport photo is attached in a follow-up update limited to a pending
employee. Salary exists only in the admin-only `employee_salaries` table and is
written by the admin-only approval function.

Run repository checks independently of live Supabase data:

```powershell
npm test
npx next typegen
npx tsc --noEmit
npm run lint
```

## 7. Playwright staging E2E

After `npm run check:staging` passes and migrations `001`–`017` are applied:

1. Build the app with staging env values available to Next (for local runs, use a gitignored staging `.env.local`, or set `PLAYWRIGHT_BASE_URL` to a Vercel Preview deployment that already has Preview-only staging secrets).
2. Install browsers once: `npx playwright install chromium`
3. Run:

```powershell
npm run build
npm run test:e2e
```

Specs:

- `e2e/login-validation.spec.ts` — native blank/malformed email checks (no auth request)
- `e2e/store-user-employee-and-crud.spec.ts` — staging-gated `store_user` pending employee create + passport WebP attach + expense create/read/update/soft-delete cleanup
- `e2e/role-matrix.spec.ts` — staging-gated admin and store-user homes, cross-role redirects, admin API `403`, and salary-table RLS denial

The staging-gated suite **skips** (does not pass) when `.env.staging.local` is missing or fails the isolation check. Never point Playwright at production to make the suite green.

Refresh evidence counts with:

```powershell
npm run test:evidence
```

For manual role smoke tests, always sign in to the staging host. Do not run destructive database cleanup, migrations, test provisioning, or R2 tests until the staging configuration check passes.

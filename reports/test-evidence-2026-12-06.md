# ShehryBiz test evidence — 2026-12-06

- Branch: `agents/staging-setup-role-based-testing`
- Baseline / main tip checked: `a90c62e`
- Staging worktree Vitest commit tip: `3585aac` + local uncommitted staging/E2E/login work
- Generated: 2026-12-06T01:21:00Z (approx)

## Staging isolation check

- Command: `npm run check:staging`
- Exit code: **1**
- Result: `.env.staging.local` is missing. Isolation tooling correctly refused to treat the environment as staging.
- Action required: create an isolated Supabase project, private R2 bucket, Preview-only Vercel env, and role fixtures per `docs/STAGING.md`, then fill `.env.staging.local` from `.env.staging.example`.

## Vitest — production `main` (`a90c62e` + login `noValidate` fix)

- Exit code: **0**
- Test files passed: **19**
- Tests passed: **70**
- Failed: **0**

## Vitest — staging worktree (`agents/staging-setup-role-based-testing`)

- Exit code: **0**
- Test files passed: **23**
- Tests passed: **88**
- Failed: **0**

## Playwright

- Browser: system Chrome channel (`channel: "chrome"`)
- Login validation (`e2e/login-validation.spec.ts`):
  - Passed: **2**
  - Failed: **0**
  - Confirmed blank + malformed email blocked with native validation and **zero** `/auth/v1/token` requests
- Staging store_user employee + expense CRUD (`e2e/store-user-employee-and-crud.spec.ts`):
  - Skipped: **1** (staging config not ready)
  - Do **not** treat this skip as a pass

## Login fix

- Removed `noValidate` from `src/components/auth/login-form.tsx` on:
  - `F:\new project\SehryBiz` (`main`)
  - staging worktree
- Added `data-testid` hooks for login, employee create, photo crop, and expense dialogs

## Still unverified

- Live staging Supabase / private R2 / Vercel Preview provisioning (blocked on credentials)
- Live `store_user` employee create + passport R2 attach E2E
- Live expense create/read/update/soft-delete against staging RLS
- Physical mobile camera / gallery
- Real-world print / PDF visual layout
- Credential rotation for any previously disclosed passwords
- Production writes (intentionally out of scope)

## How to finish the staging gate

```powershell
cd "F:\new project\SehryBiz.worktrees\staging-setup-role-based-testing"
Copy-Item .env.staging.example .env.staging.local
# fill isolated staging values only
npm run check:staging
npm run build
npm run test:e2e
```

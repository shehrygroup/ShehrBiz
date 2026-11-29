import "server-only";

import { NextResponse } from "next/server";
import {
  authorizeCronRequest,
  cronSecret,
  CRON_JOBS,
  resolveCronJob,
  runCronJob,
  type CronJobName,
} from "@/lib/ops/run-job";

/**
 * Shared handler for unattended ops:
 * - POST/GET `/api/admin/automation/cron`
 * - POST/GET `/api/cron/ops` (Vercel Cron path)
 *
 * Auth: Authorization Bearer / x-cron-secret
 * Secret: AUTOMATION_CRON_SECRET or CRON_SECRET
 * Job: keep_alive | schedule | monthly_drive_backup | salary_slip_email | nightly_digest
 */
export async function handleCronOpsRequest(request: Request): Promise<NextResponse> {
  if (!cronSecret()) {
    return NextResponse.json(
      {
        error:
          "Cron secret is not configured. Set AUTOMATION_CRON_SECRET (or CRON_SECRET for Vercel).",
      },
      { status: 503 },
    );
  }

  if (!authorizeCronRequest(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let bodyJob: string | null = null;
  if (request.method === "POST") {
    try {
      const body: unknown = await request.json();
      if (!body || typeof body !== "object" || Array.isArray(body)) {
        return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
      }
      const job = (body as { job?: unknown }).job;
      if (job !== undefined && typeof job !== "string") {
        return NextResponse.json({ error: "Invalid job value" }, { status: 400 });
      }
      bodyJob = job ?? null;
    } catch {
      return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
    }
  }

  const queryJob = new URL(request.url).searchParams.get("job")?.trim() ?? null;
  if (queryJob !== null && !CRON_JOBS.includes(queryJob as CronJobName)) {
    return NextResponse.json(
      { error: `Unknown job. Use one of: ${CRON_JOBS.join(", ")}` },
      { status: 400 },
    );
  }
  if (bodyJob !== null && !CRON_JOBS.includes(bodyJob as CronJobName)) {
    return NextResponse.json(
      { error: `Unknown job. Use one of: ${CRON_JOBS.join(", ")}` },
      { status: 400 },
    );
  }
  if (queryJob !== null && bodyJob !== null && queryJob !== bodyJob) {
    return NextResponse.json(
      { error: "Conflicting job selection in query and request body." },
      { status: 400 },
    );
  }

  const requested = resolveCronJob(request, bodyJob);
  try {
    const result = await runCronJob(requested);
    const statusCode = result.status === "error" || result.status === "failed" ? 500 : 200;

    return NextResponse.json(
      {
        ok: result.status === "ok" || result.status === "partial" || result.status === "skipped",
        job: result.job,
        status: result.status,
        detail: result.logged
          ? result.detail
          : `${result.detail} The run was not saved to the log${result.logError ? `: ${result.logError}` : "."}`,
        ...result.extra,
      },
      { status: statusCode },
    );
  } catch (error) {
    console.error("Cron job execution failed.", { job: requested, error });
    return NextResponse.json(
      { error: "Cron job failed." },
      { status: 500 },
    );
  }
}

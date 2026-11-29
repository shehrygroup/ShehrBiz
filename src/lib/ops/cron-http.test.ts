import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

vi.mock("@/lib/ops/run-job", () => ({
  authorizeCronRequest: () => true,
  cronSecret: () => "test-secret",
  CRON_JOBS: [
    "keep_alive",
    "schedule",
    "monthly_drive_backup",
    "salary_slip_email",
    "nightly_digest",
  ],
  resolveCronJob: (_request: Request, bodyJob?: string | null) =>
    bodyJob ?? "keep_alive",
  runCronJob: vi.fn(),
}));

import { runCronJob } from "@/lib/ops/run-job";
import { handleCronOpsRequest } from "./cron-http";

const mockedRunCronJob = vi.mocked(runCronJob);

afterEach(() => {
  mockedRunCronJob.mockReset();
  vi.restoreAllMocks();
});

describe("handleCronOpsRequest", () => {
  it("rejects unknown body jobs independently of a valid query job", async () => {
    const response = await handleCronOpsRequest(
      new Request("https://example.test/api/cron/ops?job=schedule", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ job: "unknown_job" }),
      }),
    );

    expect(response.status).toBe(400);
    expect(mockedRunCronJob).not.toHaveBeenCalled();
  });

  it("rejects unknown query jobs independently of a valid body job", async () => {
    const response = await handleCronOpsRequest(
      new Request("https://example.test/api/cron/ops?job=unknown_job", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ job: "schedule" }),
      }),
    );

    expect(response.status).toBe(400);
    expect(mockedRunCronJob).not.toHaveBeenCalled();
  });

  it("rejects an explicitly empty job value", async () => {
    const response = await handleCronOpsRequest(
      new Request("https://example.test/api/cron/ops?job=", {
        headers: { authorization: "Bearer test-secret" },
      }),
    );

    expect(response.status).toBe(400);
    expect(mockedRunCronJob).not.toHaveBeenCalled();
  });

  it("rejects conflicting query and body jobs", async () => {
    const response = await handleCronOpsRequest(
      new Request("https://example.test/api/cron/ops?job=schedule", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ job: "keep_alive" }),
      }),
    );

    expect(response.status).toBe(400);
    expect(mockedRunCronJob).not.toHaveBeenCalled();
  });

  it("does not expose execution exception details", async () => {
    const error = new Error("internal database host");
    mockedRunCronJob.mockRejectedValue(error);
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => undefined);

    const response = await handleCronOpsRequest(
      new Request("https://example.test/api/cron/ops?job=keep_alive", {
        headers: { authorization: "Bearer test-secret" },
      }),
    );
    const body = await response.json();

    expect(response.status).toBe(500);
    expect(body).toEqual({ error: "Cron job failed." });
    expect(JSON.stringify(body)).not.toContain("internal database host");
    expect(consoleError).toHaveBeenCalledWith("Cron job execution failed.", {
      job: "keep_alive",
      error,
    });
  });
});

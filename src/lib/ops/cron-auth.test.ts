import { afterEach, describe, expect, it } from "vitest";
import { authorizeCronRequest } from "./cron-auth";

const originalAutomationSecret = process.env.AUTOMATION_CRON_SECRET;
const originalCronSecret = process.env.CRON_SECRET;

afterEach(() => {
  if (originalAutomationSecret === undefined) {
    delete process.env.AUTOMATION_CRON_SECRET;
  } else {
    process.env.AUTOMATION_CRON_SECRET = originalAutomationSecret;
  }

  if (originalCronSecret === undefined) {
    delete process.env.CRON_SECRET;
  } else {
    process.env.CRON_SECRET = originalCronSecret;
  }
});

describe("authorizeCronRequest", () => {
  it("accepts the configured secret in supported headers", () => {
    process.env.AUTOMATION_CRON_SECRET = "test-secret";
    delete process.env.CRON_SECRET;

    expect(
      authorizeCronRequest(
        new Request("https://example.test/api/cron/ops", {
          headers: { authorization: "Bearer test-secret" },
        }),
      ),
    ).toBe(true);
    expect(
      authorizeCronRequest(
        new Request("https://example.test/api/cron/ops", {
          headers: { "x-cron-secret": "test-secret" },
        }),
      ),
    ).toBe(true);
  });

  it("rejects secrets passed in the query string", () => {
    process.env.AUTOMATION_CRON_SECRET = "test-secret";
    delete process.env.CRON_SECRET;

    expect(
      authorizeCronRequest(
        new Request("https://example.test/api/cron/ops?secret=test-secret"),
      ),
    ).toBe(false);
  });

  it("rejects requests when no secret is configured or a header is wrong", () => {
    delete process.env.AUTOMATION_CRON_SECRET;
    delete process.env.CRON_SECRET;
    expect(
      authorizeCronRequest(
        new Request("https://example.test/api/cron/ops", {
          headers: { authorization: "Bearer test-secret" },
        }),
      ),
    ).toBe(false);

    process.env.CRON_SECRET = "configured-secret";
    expect(
      authorizeCronRequest(
        new Request("https://example.test/api/cron/ops", {
          headers: { "x-cron-secret": "wrong-secret" },
        }),
      ),
    ).toBe(false);
  });
});

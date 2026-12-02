import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  createClient: vi.fn(),
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: mocks.createClient,
}));
vi.mock("server-only", () => ({}));

import { GET } from "./route";

const requiredR2EnvironmentVariables = [
  "R2_ACCOUNT_ID",
  "R2_ACCESS_KEY_ID",
  "R2_SECRET_ACCESS_KEY",
  "R2_BUCKET_NAME",
] as const;

const originalEnvironment = new Map<string, string | undefined>();

beforeEach(() => {
  vi.clearAllMocks();
  originalEnvironment.clear();
  for (const name of requiredR2EnvironmentVariables) {
    originalEnvironment.set(name, process.env[name]);
    delete process.env[name];
  }

  const profileQuery = {
    select: vi.fn().mockReturnThis(),
    eq: vi.fn().mockReturnThis(),
    maybeSingle: vi.fn().mockResolvedValue({
      data: { role: "admin", is_active: true, deleted_at: null },
      error: null,
    }),
  };
  mocks.createClient.mockResolvedValue({
    auth: {
      getUser: vi.fn().mockResolvedValue({
        data: { user: { id: "admin-id" } },
      }),
    },
    from: vi.fn().mockReturnValue(profileQuery),
    rpc: vi.fn().mockResolvedValue({ data: 123, error: null }),
  });
});

afterEach(() => {
  for (const name of requiredR2EnvironmentVariables) {
    const value = originalEnvironment.get(name);
    if (value === undefined) {
      delete process.env[name];
    } else {
      process.env[name] = value;
    }
  }
  vi.restoreAllMocks();
});

describe("GET /api/admin/storage", () => {
  it("reports missing R2 settings while retaining available database usage", async () => {
    const response = await GET();

    expect(response).toBeDefined();
    if (!response) throw new Error("Storage health route returned no response");

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      databaseBytes: 123,
      filesBytes: null,
      filesStatus: "not_configured",
      filesMissingConfig: requiredR2EnvironmentVariables,
    });
  });
});

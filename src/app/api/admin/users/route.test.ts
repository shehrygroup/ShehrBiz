import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  createAdminClient: vi.fn(),
  createClient: vi.fn(),
}));

vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: mocks.createAdminClient,
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: mocks.createClient,
}));

import { GET, POST } from "./route";

function configureAdminAuthorization() {
  mocks.createClient.mockResolvedValue({
    auth: {
      getUser: vi.fn().mockResolvedValue({
        data: { user: { id: "admin-id" } },
      }),
    },
    from: vi.fn(() => ({
      select: vi.fn(() => ({
        eq: vi.fn(() => ({
          maybeSingle: vi.fn().mockResolvedValue({
            data: { role: "admin", is_active: true, deleted_at: null },
            error: null,
          }),
        })),
      })),
    })),
  });
}

function configureClients(authCreateResult: unknown) {
  const profile = {
    id: "new-user-id",
    role: "admin",
    assigned_store_id: null,
    is_active: true,
    preferred_lang: "en",
    full_name: "New User",
    deleted_at: null,
    store: null,
  };
  const profileQuery = {
    upsert: vi.fn().mockReturnThis(),
    select: vi.fn().mockReturnThis(),
    single: vi.fn().mockResolvedValue({ data: profile, error: null }),
  };
  const adminClient = {
    auth: {
      admin: {
        createUser: vi.fn().mockResolvedValue(authCreateResult),
        deleteUser: vi.fn(),
      },
    },
    from: vi.fn(() => profileQuery),
  };

  mocks.createClient.mockResolvedValue({
    auth: {
      getUser: vi.fn().mockResolvedValue({
        data: { user: { id: "admin-id" } },
      }),
    },
    from: vi.fn(() => ({
      select: vi.fn(() => ({
        eq: vi.fn(() => ({
          maybeSingle: vi.fn().mockResolvedValue({
            data: { role: "admin", is_active: true, deleted_at: null },
            error: null,
          }),
        })),
      })),
    })),
  });
  mocks.createAdminClient.mockReturnValue(adminClient);

  return { adminClient, profileQuery };
}

function createRequest() {
  return new Request("http://localhost/api/admin/users", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      email: " NEW.USER@example.com ",
      password: "password123",
      full_name: " New User ",
      role: "admin",
      assigned_store_id: null,
      preferred_lang: "en",
      is_active: true,
    }),
  });
}

describe("POST /api/admin/users", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("creates an Auth user and profile for an admin", async () => {
    const { adminClient, profileQuery } = configureClients({
      data: { user: { id: "new-user-id" } },
      error: null,
    });

    const response = await POST(createRequest());

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      user: {
        id: "new-user-id",
        email: "new.user@example.com",
        full_name: "New User",
        role: "admin",
      },
    });
    expect(adminClient.auth.admin.createUser).toHaveBeenCalledWith({
      email: "new.user@example.com",
      password: "password123",
      email_confirm: true,
      user_metadata: { full_name: "New User" },
    });
    expect(profileQuery.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        id: "new-user-id",
        role: "admin",
        full_name: "New User",
      }),
    );
  });

  it("returns Auth creation errors to the caller", async () => {
    const { adminClient } = configureClients({
      data: { user: null },
      error: { message: "User already registered" },
    });

    const response = await POST(createRequest());

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: "User already registered" });
    expect(adminClient.from).not.toHaveBeenCalled();
  });
});

describe("GET /api/admin/users", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns Supabase object errors instead of masking them", async () => {
    const profileQuery = {
      select: vi.fn().mockReturnThis(),
      is: vi.fn().mockReturnThis(),
      order: vi.fn().mockReturnThis(),
      range: vi.fn().mockResolvedValue({
        data: null,
        error: { code: "PGRST200", message: "Relationship not found" },
      }),
    };
    configureAdminAuthorization();
    mocks.createAdminClient.mockReturnValue({
      from: vi.fn(() => profileQuery),
    });

    const response = await GET();

    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ error: "Relationship not found" });
  });
});

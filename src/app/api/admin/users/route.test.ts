import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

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

import { GET, PATCH, POST } from "./route";

afterEach(() => {
  vi.restoreAllMocks();
});

function authorizationProfileQuery(role: "admin" | "store_user" = "admin") {
  return {
    select: vi.fn(() => ({
      eq: vi.fn(() => ({
        maybeSingle: vi.fn().mockResolvedValue({
          data: { role, is_active: true, deleted_at: null },
          error: null,
        }),
      })),
    })),
  };
}

function configureAdminAuthorization(
  profileListQuery: object,
  role: "admin" | "store_user" = "admin",
) {
  const supabaseClient = {
    auth: {
      getUser: vi.fn().mockResolvedValue({
        data: { user: { id: "admin-id" } },
      }),
    },
    from: vi
      .fn()
      .mockImplementationOnce(() => authorizationProfileQuery(role))
      .mockImplementation(() => profileListQuery),
  };
  mocks.createClient.mockResolvedValue(supabaseClient);
  return supabaseClient;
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
  };

  const supabaseClient = {
    auth: {
      getUser: vi.fn().mockResolvedValue({
        data: { user: { id: "admin-id" } },
      }),
    },
    from: vi
      .fn()
      .mockImplementationOnce(() => authorizationProfileQuery())
      .mockImplementation(() => profileQuery),
  };
  mocks.createClient.mockResolvedValue(supabaseClient);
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

function createPatchRequest(body: object) {
  return new Request("http://localhost/api/admin/users", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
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
    expect(adminClient.auth.admin.deleteUser).not.toHaveBeenCalled();
  });
});

describe("GET /api/admin/users", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns Supabase object errors instead of masking them", async () => {
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
    const profileQuery = {
      select: vi.fn().mockReturnThis(),
      is: vi.fn().mockReturnThis(),
      order: vi.fn().mockReturnThis(),
      range: vi.fn().mockResolvedValue({
        data: null,
        error: { code: "PGRST200", message: "Relationship not found" },
      }),
    };
    const supabaseClient = configureAdminAuthorization(profileQuery);

    const response = await GET();

    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ error: "Relationship not found" });
    expect(supabaseClient.from).toHaveBeenCalledTimes(2);
    expect(mocks.createAdminClient).not.toHaveBeenCalled();
    expect(consoleError).toHaveBeenCalledWith("[admin/users] GET failed", {
      code: "PGRST200",
      message: "Relationship not found",
    });
  });

  it("rejects a standard user before reading admin data", async () => {
    const profileQuery = {
      select: vi.fn().mockReturnThis(),
    };
    const supabaseClient = configureAdminAuthorization(
      profileQuery,
      "store_user",
    );

    const response = await GET();

    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({ error: "Forbidden" });
    expect(supabaseClient.from).toHaveBeenCalledTimes(1);
    expect(mocks.createAdminClient).not.toHaveBeenCalled();
  });

  describe("PATCH /api/admin/users", () => {
    beforeEach(() => {
      vi.clearAllMocks();
    });

    it("uses the verified admin session to archive a profile", async () => {
      const archiveQuery = {
        update: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        is: vi.fn().mockReturnThis(),
        select: vi.fn().mockReturnThis(),
        maybeSingle: vi.fn().mockResolvedValue({
          data: { id: "store-user-id" },
          error: null,
        }),
      };
      const supabaseClient = configureAdminAuthorization(archiveQuery);

      const response = await PATCH(
        createPatchRequest({ id: "store-user-id", archive: true }),
      );

      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({ ok: true });
      expect(supabaseClient.from).toHaveBeenCalledTimes(2);
      expect(mocks.createAdminClient).not.toHaveBeenCalled();
    });

    it("uses the verified admin session to update profile data", async () => {
      const previousProfileQuery = {
        select: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        is: vi.fn().mockReturnThis(),
        maybeSingle: vi.fn().mockResolvedValue({
          data: {
            id: "store-user-id",
            role: "store_user",
            assigned_store_id: "store-1",
            is_active: true,
            preferred_lang: "en",
            full_name: "Original User",
            deleted_at: null,
          },
          error: null,
        }),
      };
      const profileQuery = {
        update: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        is: vi.fn().mockReturnThis(),
        select: vi.fn().mockReturnThis(),
        single: vi.fn().mockResolvedValue({
          data: {
            id: "store-user-id",
            role: "admin",
            assigned_store_id: null,
            is_active: true,
            preferred_lang: "en",
            full_name: "Updated User",
            deleted_at: null,
            store: null,
          },
          error: null,
        }),
      };
      const supabaseClient = configureAdminAuthorization(profileQuery);
      supabaseClient.from
        .mockReset()
        .mockImplementationOnce(() => authorizationProfileQuery())
        .mockImplementationOnce(() => previousProfileQuery)
        .mockImplementation(() => profileQuery);
      const getUserById = vi.fn().mockResolvedValue({
        data: { user: { email: "user@example.com" } },
        error: null,
      });
      mocks.createAdminClient.mockReturnValue({
        auth: { admin: { getUserById } },
      });

      const response = await PATCH(
        createPatchRequest({
          id: "store-user-id",
          full_name: "Updated User",
          role: "admin",
          assigned_store_id: null,
          preferred_lang: "en",
          is_active: true,
        }),
      );

      expect(response.status).toBe(200);
      expect(await response.json()).toMatchObject({
        user: {
          id: "store-user-id",
          email: "user@example.com",
          full_name: "Updated User",
          role: "admin",
        },
      });
      expect(profileQuery.update).toHaveBeenCalledWith(
        expect.objectContaining({ full_name: "Updated User", role: "admin" }),
      );
      expect(supabaseClient.from).toHaveBeenCalledTimes(3);
      expect(getUserById).toHaveBeenCalledWith("store-user-id");
    });

    it("rolls the profile back when password update fails", async () => {
      const previous = {
        id: "store-user-id",
        role: "store_user",
        assigned_store_id: "store-1",
        is_active: true,
        preferred_lang: "en",
        full_name: "Original User",
        deleted_at: null,
      };
      const previousProfileQuery = {
        select: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        is: vi.fn().mockReturnThis(),
        maybeSingle: vi.fn().mockResolvedValue({ data: previous, error: null }),
      };
      const updateQuery = {
        update: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        is: vi.fn().mockReturnThis(),
        select: vi.fn().mockReturnThis(),
        single: vi.fn().mockResolvedValue({
          data: { ...previous, role: "admin", full_name: "Changed", store: null },
          error: null,
        }),
      };
      const rollbackQuery = {
        update: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        is: vi.fn().mockResolvedValue({ error: null }),
      };
      const supabaseClient = configureAdminAuthorization(updateQuery);
      supabaseClient.from
        .mockReset()
        .mockImplementationOnce(() => authorizationProfileQuery())
        .mockImplementationOnce(() => previousProfileQuery)
        .mockImplementationOnce(() => updateQuery)
        .mockImplementation(() => rollbackQuery);
      mocks.createAdminClient.mockReturnValue({
        auth: {
          admin: {
            getUserById: vi.fn().mockResolvedValue({
              data: { user: { email: "user@example.com" } },
              error: null,
            }),
            updateUserById: vi.fn().mockResolvedValue({
              error: { message: "password rejected" },
            }),
          },
        },
      });

      const response = await PATCH(
        createPatchRequest({
          id: "store-user-id",
          full_name: "Changed",
          role: "admin",
          assigned_store_id: null,
          preferred_lang: "en",
          is_active: true,
          password: "new-password",
        }),
      );

      expect(response.status).toBe(400);
      expect(rollbackQuery.update).toHaveBeenCalledWith({
        full_name: "Original User",
        role: "store_user",
        assigned_store_id: "store-1",
        preferred_lang: "en",
        is_active: true,
      });
      expect(await response.json()).toMatchObject({
        profileUpdated: true,
        passwordUpdated: false,
      });
    });
  });

  it("uses the verified admin session for profile reads", async () => {
    const profileQuery = {
      select: vi.fn().mockReturnThis(),
      is: vi.fn().mockReturnThis(),
      order: vi.fn().mockReturnThis(),
      range: vi.fn().mockResolvedValue({
        data: [
          {
            id: "admin-id",
            role: "admin",
            assigned_store_id: null,
            is_active: true,
            preferred_lang: "en",
            full_name: "Admin",
            deleted_at: null,
            store: null,
          },
        ],
        error: null,
      }),
    };
    const supabaseClient = configureAdminAuthorization(profileQuery);
    const listUsers = vi.fn().mockResolvedValue({
      data: { users: [{ id: "admin-id", email: "admin@example.com" }] },
      error: null,
    });
    mocks.createAdminClient.mockReturnValue({
      auth: { admin: { listUsers } },
    });

    const response = await GET();

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      users: [{ id: "admin-id", email: "admin@example.com", full_name: "Admin" }],
    });
    expect(supabaseClient.from).toHaveBeenCalledTimes(2);
    expect(listUsers).toHaveBeenCalledWith({ perPage: 1000, page: 1 });
  });
});

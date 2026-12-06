import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { authorizeR2ObjectKey, type R2CallerProfile } from "./authorize";

const storeUser: R2CallerProfile = {
  id: "store-user-id",
  role: "store_user",
  is_active: true,
  assigned_store_id: "assigned-store",
  deleted_at: null,
};
const employeeId = "123e4567-e89b-42d3-a456-426614174000";

function employeeClient(
  storeId: string,
  keys: { photoKey?: string | null; saudiKey?: string | null } = {},
) {
  return {
    from: vi.fn(() => ({
      select: vi.fn(() => ({
        eq: vi.fn(() => ({
          is: vi.fn(() => ({
            maybeSingle: vi.fn().mockResolvedValue({
              data: {
                id: employeeId,
                store_id: storeId,
                saudi_id_key: keys.saudiKey ?? null,
                baladiya_key: null,
                photo_key: keys.photoKey ?? null,
              },
              error: null,
            }),
          })),
        })),
      })),
    })),
  };
}

describe("authorizeR2ObjectKey employee photos", () => {
  it("lets a standard user upload a photo for an employee in their assigned store", async () => {
    const result = await authorizeR2ObjectKey(
      employeeClient("assigned-store") as never,
      storeUser,
      `employees/${employeeId}/passport-123.webp`,
      "upload",
    );

    expect(result).toEqual({ ok: true });
  });

  it("rejects a standard-user photo upload for another store's employee", async () => {
    const result = await authorizeR2ObjectKey(
      employeeClient("other-store") as never,
      storeUser,
      `employees/${employeeId}/passport-123.webp`,
      "upload",
    );

    expect(result).toEqual({ ok: false, status: 403, error: "Forbidden" });
  });

  it("rejects overwriting an employee attachment that is already referenced", async () => {
    const currentKey = `employees/${employeeId}/passport-123.webp`;
    const result = await authorizeR2ObjectKey(
      employeeClient("assigned-store", { photoKey: currentKey }) as never,
      storeUser,
      currentKey,
      "upload",
    );

    expect(result).toEqual({
      ok: false,
      status: 403,
      error: "Object already exists",
    });
  });
});

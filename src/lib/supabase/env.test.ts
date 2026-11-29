import { afterEach, describe, expect, it, vi } from "vitest";
import {
  requireSupabaseAdminKey,
  resolveSupabaseAdminKey,
} from "./env";
import { getSupabasePublicKey, hasSupabaseEnv } from "./public-env";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("Supabase public key configuration", () => {
  it("uses the classic anon key when configured", () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "classic-anon-key");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "");

    expect(getSupabasePublicKey()).toBe("classic-anon-key");
  });

  it("falls back to the publishable key", () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "publishable-key");

    expect(getSupabasePublicKey()).toBe("publishable-key");
  });

  it("prefers the classic anon key when both keys are configured", () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "classic-anon-key");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "publishable-key");

    expect(getSupabasePublicKey()).toBe("classic-anon-key");
  });

  it("reports missing public keys and accepts the fallback in the env guard", () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "publishable-key");
    expect(hasSupabaseEnv()).toBe(true);

    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "");
    expect(hasSupabaseEnv()).toBe(false);
    expect(() => getSupabasePublicKey()).toThrow(
      "Missing NEXT_PUBLIC_SUPABASE_ANON_KEY or NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY.",
    );
  });
});

describe("Supabase admin key configuration", () => {
  it("uses the classic service-role key when configured", () => {
    expect(resolveSupabaseAdminKey("service-role-key", "secret-key")).toBe(
      "service-role-key",
    );
  });

  it("falls back to the Supabase secret key", () => {
    expect(resolveSupabaseAdminKey(undefined, "secret-key")).toBe("secret-key");
  });

  it("reports missing admin keys", () => {
    expect(() => requireSupabaseAdminKey(undefined, "")).toThrow(
      "Missing SUPABASE_SERVICE_ROLE_KEY or SUPABASE_SECRET_KEY.",
    );
  });
});

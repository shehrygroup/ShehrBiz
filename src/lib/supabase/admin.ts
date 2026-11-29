import "server-only";
import { createClient } from "@supabase/supabase-js";
import { requireSupabaseAdminKey } from "./env";

/** Service-role client for admin-only Auth operations (never expose to the browser). */
export function createAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!url?.trim()) {
    throw new Error("Missing NEXT_PUBLIC_SUPABASE_URL.");
  }
  const key = requireSupabaseAdminKey(
    process.env.SUPABASE_SERVICE_ROLE_KEY,
    process.env.SUPABASE_SECRET_KEY,
  );
  return createClient(url, key, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

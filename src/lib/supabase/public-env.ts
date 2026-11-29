import { requireSupabasePublicKey, resolveSupabasePublicKey } from "./env";

function getSupabasePublicKeyIfAvailable(): string | undefined {
  return resolveSupabasePublicKey(
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  );
}

export function getSupabasePublicKey(): string {
  return requireSupabasePublicKey(
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  );
}

export function hasSupabaseEnv(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() &&
      getSupabasePublicKeyIfAvailable()?.trim(),
  );
}

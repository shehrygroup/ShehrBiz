export function resolveSupabasePublicKey(
  anonKey: string | undefined,
  publishableKey: string | undefined,
): string | undefined {
  return anonKey || publishableKey;
}

export function resolveSupabaseAdminKey(
  serviceRoleKey: string | undefined,
  secretKey: string | undefined,
): string | undefined {
  return serviceRoleKey || secretKey;
}

export function requireSupabasePublicKey(
  anonKey: string | undefined,
  publishableKey: string | undefined,
): string {
  const key = resolveSupabasePublicKey(anonKey, publishableKey);
  if (!key?.trim()) {
    throw new Error(
      "Missing NEXT_PUBLIC_SUPABASE_ANON_KEY or NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY.",
    );
  }
  return key;
}

export function requireSupabaseAdminKey(
  serviceRoleKey: string | undefined,
  secretKey: string | undefined,
): string {
  const key = resolveSupabaseAdminKey(serviceRoleKey, secretKey);
  if (!key?.trim()) {
    throw new Error(
      "Missing SUPABASE_SERVICE_ROLE_KEY or SUPABASE_SECRET_KEY.",
    );
  }
  return key;
}

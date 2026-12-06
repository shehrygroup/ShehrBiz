import { createClient } from "@supabase/supabase-js";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const envPath = path.join(root, ".env.staging.local");

function loadEnv() {
  if (!existsSync(envPath)) throw new Error(`Missing ${envPath}`);
  for (const line of readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq <= 0) continue;
    const key = trimmed.slice(0, eq).trim();
    let value = trimmed.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (!process.env[key]) process.env[key] = value;
  }
}

loadEnv();

const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
const key =
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() ||
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();

if (!url || !key) {
  console.error("Missing Supabase URL/public key in .env.staging.local");
  process.exit(1);
}

async function checkUser(label, email, password, expectRole) {
  const client = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await client.auth.signInWithPassword({ email, password });
  if (error || !data.user) {
    console.error(`${label}: sign-in FAILED — ${error?.message || "no user"}`);
    return false;
  }
  const { data: profile, error: profileError } = await client
    .from("user_profiles")
    .select("role, assigned_store_id, is_active, deleted_at")
    .eq("id", data.user.id)
    .maybeSingle();
  if (profileError) {
    console.error(`${label}: profile lookup FAILED — ${profileError.message}`);
    return false;
  }
  if (!profile) {
    console.error(`${label}: no user_profiles row`);
    return false;
  }
  if (expectRole && profile.role !== expectRole) {
    console.error(`${label}: expected role=${expectRole}, got ${profile.role}`);
    return false;
  }
  if (!profile.is_active || profile.deleted_at) {
    console.error(`${label}: account inactive or deleted`);
    return false;
  }
  if (expectRole === "store_user" && !profile.assigned_store_id) {
    console.error(`${label}: store_user missing assigned_store_id`);
    return false;
  }

  // Table access via authenticated role (used by E2E assertions/cleanup).
  const table = expectRole === "admin" ? "employees" : "expenses";
  const { error: tableError } = await client.from(table).select("id").limit(1);
  if (tableError) {
    console.error(`${label}: ${table} read FAILED — ${tableError.message}`);
    return false;
  }

  console.log(
    `${label}: OK role=${profile.role} active=${profile.is_active} store=${profile.assigned_store_id ? "set" : "null"} ${table}=readable`,
  );
  await client.auth.signOut();
  return true;
}

const okAdmin = await checkUser(
  "admin",
  process.env.STAGING_TEST_ADMIN_EMAIL,
  process.env.STAGING_TEST_ADMIN_PASSWORD,
  "admin",
);
const okUser = await checkUser(
  "store_user",
  process.env.STAGING_TEST_USER_EMAIL,
  process.env.STAGING_TEST_USER_PASSWORD,
  "store_user",
);

process.exitCode = okAdmin && okUser ? 0 : 1;

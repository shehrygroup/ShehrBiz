import { createClient } from "@supabase/supabase-js";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const envPath = path.join(root, ".env.staging.local");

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

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const now = new Date().toISOString();

const admin = createClient(url, key, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const user = createClient(url, key, {
  auth: { persistSession: false, autoRefreshToken: false },
});

await admin.auth.signInWithPassword({
  email: process.env.STAGING_TEST_ADMIN_EMAIL,
  password: process.env.STAGING_TEST_ADMIN_PASSWORD,
});
await user.auth.signInWithPassword({
  email: process.env.STAGING_TEST_USER_EMAIL,
  password: process.env.STAGING_TEST_USER_PASSWORD,
});

const { data: employees } = await admin
  .from("employees")
  .select("id, name_en")
  .ilike("name_en", "E2E Employee%")
  .is("deleted_at", null);
if (employees?.length) {
  const ids = employees.map((row) => row.id);
  const { error } = await admin
    .from("employees")
    .update({ deleted_at: now })
    .in("id", ids);
  console.log(`soft-deleted employees: ${ids.length}`, error?.message ?? "ok");
} else {
  console.log("soft-deleted employees: 0");
}

const { data: expenses } = await user
  .from("expenses")
  .select("id, notes")
  .ilike("notes", "E2E expense%")
  .is("deleted_at", null);
if (expenses?.length) {
  const ids = expenses.map((row) => row.id);
  const { error } = await user
    .from("expenses")
    .update({ deleted_at: now })
    .in("id", ids);
  console.log(`soft-deleted expenses: ${ids.length}`, error?.message ?? "ok");
} else {
  console.log("soft-deleted expenses: 0");
}

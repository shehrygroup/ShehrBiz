import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const root = path.resolve(process.cwd());
const stagingEnvPath = path.join(root, ".env.staging.local");

export type StagingConfig = {
  appEnv: string;
  baseUrl: string;
  supabaseUrl: string;
  anonKey: string;
  serviceRoleKey: string;
  expectedRef: string;
  bucket: string;
  expectedBucket: string;
  hasR2: boolean;
  adminEmail: string;
  adminPassword: string;
  userEmail: string;
  userPassword: string;
};

function readEnv(name: string): string {
  return process.env[name]?.trim() ?? "";
}

export function stagingEnvFilePath(): string {
  return stagingEnvPath;
}

export function hasStagingEnvFile(): boolean {
  return existsSync(stagingEnvPath);
}

export function loadStagingEnvFromFile(): void {
  if (!hasStagingEnvFile()) return;
  const text = readFileSync(stagingEnvPath, "utf8");
  for (const line of text.split(/\r?\n/)) {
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
    if (!(key in process.env) || !process.env[key]) {
      process.env[key] = value;
    }
  }
}

export function runStagingConfigCheck(): { ok: boolean; output: string } {
  loadStagingEnvFromFile();
  const result = spawnSync(process.execPath, ["scripts/check-staging-config.mjs"], {
    cwd: root,
    encoding: "utf8",
    env: process.env,
  });
  const output = `${result.stdout ?? ""}${result.stderr ?? ""}`.trim();
  return { ok: result.status === 0, output };
}

export function getStagingConfig(): StagingConfig | null {
  loadStagingEnvFromFile();
  const check = runStagingConfigCheck();
  if (!check.ok) return null;

  const anonKey =
    readEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY") ||
    readEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY");
  const serviceRoleKey =
    readEnv("SUPABASE_SERVICE_ROLE_KEY") || readEnv("SUPABASE_SECRET_KEY");
  const bucket = readEnv("R2_BUCKET_NAME");
  const expectedBucket = readEnv("STAGING_EXPECTED_R2_BUCKET_NAME");
  const hasR2 = Boolean(
    readEnv("R2_ACCOUNT_ID") &&
      readEnv("R2_ACCESS_KEY_ID") &&
      readEnv("R2_SECRET_ACCESS_KEY") &&
      bucket &&
      expectedBucket,
  );

  return {
    appEnv: readEnv("APP_ENV"),
    baseUrl: readEnv("PLAYWRIGHT_BASE_URL") || "http://127.0.0.1:3000",
    supabaseUrl: readEnv("NEXT_PUBLIC_SUPABASE_URL"),
    anonKey,
    serviceRoleKey,
    expectedRef: readEnv("STAGING_EXPECTED_SUPABASE_PROJECT_REF"),
    bucket,
    expectedBucket,
    hasR2,
    adminEmail: readEnv("STAGING_TEST_ADMIN_EMAIL"),
    adminPassword: readEnv("STAGING_TEST_ADMIN_PASSWORD"),
    userEmail: readEnv("STAGING_TEST_USER_EMAIL"),
    userPassword: readEnv("STAGING_TEST_USER_PASSWORD"),
  };
}

function createAnonClient(config: StagingConfig): SupabaseClient {
  return createClient(config.supabaseUrl, config.anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

/** Prefer signed-in admin over sb_secret for table reads — new secret keys may lack table GRANTs. */
export async function signInAdmin(config: StagingConfig): Promise<SupabaseClient> {
  const client = createAnonClient(config);
  const { error } = await client.auth.signInWithPassword({
    email: config.adminEmail,
    password: config.adminPassword,
  });
  if (error) throw error;
  return client;
}

export async function signInStoreUser(config: StagingConfig): Promise<SupabaseClient> {
  const client = createAnonClient(config);
  const { error } = await client.auth.signInWithPassword({
    email: config.userEmail,
    password: config.userPassword,
  });
  if (error) throw error;
  return client;
}

export async function softDeleteEmployee(
  client: SupabaseClient,
  employeeId: string,
): Promise<void> {
  const { error } = await client
    .from("employees")
    .update({ deleted_at: new Date().toISOString() })
    .eq("id", employeeId)
    .is("deleted_at", null);
  if (error) throw error;
}

export async function softDeleteExpense(
  client: SupabaseClient,
  expenseId: string,
): Promise<void> {
  const { error } = await client
    .from("expenses")
    .update({ deleted_at: new Date().toISOString() })
    .eq("id", expenseId)
    .is("deleted_at", null);
  if (error) throw error;
}

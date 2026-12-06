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
  const result = spawnSync(
    process.execPath,
    ["--env-file=.env.staging.local", "scripts/check-staging-config.mjs"],
    {
      cwd: root,
      encoding: "utf8",
      env: process.env,
    },
  );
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

  return {
    appEnv: readEnv("APP_ENV"),
    baseUrl: readEnv("PLAYWRIGHT_BASE_URL") || "http://127.0.0.1:3000",
    supabaseUrl: readEnv("NEXT_PUBLIC_SUPABASE_URL"),
    anonKey,
    serviceRoleKey,
    expectedRef: readEnv("STAGING_EXPECTED_SUPABASE_PROJECT_REF"),
    bucket: readEnv("R2_BUCKET_NAME"),
    expectedBucket: readEnv("STAGING_EXPECTED_R2_BUCKET_NAME"),
    adminEmail: readEnv("STAGING_TEST_ADMIN_EMAIL"),
    adminPassword: readEnv("STAGING_TEST_ADMIN_PASSWORD"),
    userEmail: readEnv("STAGING_TEST_USER_EMAIL"),
    userPassword: readEnv("STAGING_TEST_USER_PASSWORD"),
  };
}

export function createStagingAdminClient(config: StagingConfig): SupabaseClient {
  return createClient(config.supabaseUrl, config.serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export function createStagingAnonClient(config: StagingConfig): SupabaseClient {
  return createClient(config.supabaseUrl, config.anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export async function signInStoreUser(config: StagingConfig): Promise<SupabaseClient> {
  const client = createStagingAnonClient(config);
  const { error } = await client.auth.signInWithPassword({
    email: config.userEmail,
    password: config.userPassword,
  });
  if (error) throw error;
  return client;
}

export async function softDeleteEmployee(
  admin: SupabaseClient,
  employeeId: string,
): Promise<void> {
  const { error } = await admin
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

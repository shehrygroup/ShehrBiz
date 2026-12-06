import { createClient } from "@supabase/supabase-js";
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const envPath = path.join(root, ".env.staging.local");

function loadEnvFile() {
  if (!existsSync(envPath)) throw new Error(`Missing ${envPath}`);
  const text = readFileSync(envPath, "utf8");
  const env = {};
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
    env[key] = value;
  }
  return { text, env };
}

function strongPassword() {
  // 24 chars from URL-safe alphabet — meets app 8+ rule and is rotation-grade.
  return randomBytes(18).toString("base64url");
}

function replaceEnvValue(text, key, value) {
  const line = `${key}=${value}`;
  const re = new RegExp(`^${key}=.*$`, "m");
  if (!re.test(text)) {
    throw new Error(`Missing ${key} in ${envPath}`);
  }
  return text.replace(re, line);
}

async function rotateAccount(label, url, publicKey, email, oldPassword, newPassword) {
  const client = createClient(url, publicKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await client.auth.signInWithPassword({
    email,
    password: oldPassword,
  });
  if (error || !data.user) {
    throw new Error(`${label}: sign-in with current password failed — ${error?.message || "no user"}`);
  }
  const { error: updateError } = await client.auth.updateUser({ password: newPassword });
  if (updateError) {
    throw new Error(`${label}: password update failed — ${updateError.message}`);
  }
  await client.auth.signOut();

  const verify = createClient(url, publicKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { error: verifyError } = await verify.auth.signInWithPassword({
    email,
    password: newPassword,
  });
  if (verifyError) {
    throw new Error(`${label}: verify with new password failed — ${verifyError.message}`);
  }
  await verify.auth.signOut();
  console.log(`${label}: rotated and verified (${email})`);
}

const { text, env } = loadEnvFile();
const url = env.NEXT_PUBLIC_SUPABASE_URL?.trim();
const publicKey =
  env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() ||
  env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();
const adminEmail = env.STAGING_TEST_ADMIN_EMAIL?.trim();
const userEmail = env.STAGING_TEST_USER_EMAIL?.trim();
const adminOld = env.STAGING_TEST_ADMIN_PASSWORD ?? "";
const userOld = env.STAGING_TEST_USER_PASSWORD ?? "";

if (!url || !publicKey || !adminEmail || !userEmail || !adminOld || !userOld) {
  console.error("Staging env incomplete for password rotation.");
  process.exit(1);
}

const adminNew = strongPassword();
const userNew = strongPassword();

await rotateAccount("admin", url, publicKey, adminEmail, adminOld, adminNew);
await rotateAccount("store_user", url, publicKey, userEmail, userOld, userNew);

let next = text;
next = replaceEnvValue(next, "STAGING_TEST_ADMIN_PASSWORD", adminNew);
next = replaceEnvValue(next, "STAGING_TEST_USER_PASSWORD", userNew);
writeFileSync(envPath, next, "utf8");
console.log(`Updated ${envPath} (gitignored).`);

// Print once for the operator — do not commit these values.
console.log("");
console.log("NEW_CREDENTIALS_START");
console.log(`ADMIN_EMAIL=${adminEmail}`);
console.log(`ADMIN_PASSWORD=${adminNew}`);
console.log(`STORE_USER_EMAIL=${userEmail}`);
console.log(`STORE_USER_PASSWORD=${userNew}`);
console.log("NEW_CREDENTIALS_END");

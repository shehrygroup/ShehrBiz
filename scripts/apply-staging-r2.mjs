import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const envPath = path.join(root, ".env.staging.local");

function usage() {
  console.error(`Usage:
  node scripts/apply-staging-r2.mjs --account-id <id> --access-key <key> --secret-key <secret> --bucket <staging-bucket-name> [--endpoint <url>] [--production-bucket <prod-bucket-to-blocklist>]

Writes R2 values into gitignored .env.staging.local and sets STAGING_EXPECTED_R2_BUCKET_NAME.`);
}

function argValue(flag) {
  const index = process.argv.indexOf(flag);
  if (index < 0) return "";
  return process.argv[index + 1]?.trim() ?? "";
}

function replaceEnvValue(text, key, value) {
  const line = `${key}=${value}`;
  const re = new RegExp(`^${key}=.*$`, "m");
  if (re.test(text)) return text.replace(re, line);
  return `${text.trimEnd()}\n${line}\n`;
}

const accountId = argValue("--account-id");
const accessKey = argValue("--access-key");
const secretKey = argValue("--secret-key");
const bucket = argValue("--bucket");
const endpoint = argValue("--endpoint");
const productionBucket = argValue("--production-bucket");

if (!accountId || !accessKey || !secretKey || !bucket) {
  usage();
  process.exit(1);
}

if (bucket.includes("YOUR_") || bucket.toLowerCase().includes("prod")) {
  console.warn(
    "Warning: bucket name looks like a placeholder or production-ish name. Prefer a dedicated staging bucket.",
  );
}

if (!existsSync(envPath)) {
  console.error(`Missing ${envPath}`);
  process.exit(1);
}

let text = readFileSync(envPath, "utf8");
text = replaceEnvValue(text, "R2_ACCOUNT_ID", accountId);
text = replaceEnvValue(text, "R2_ACCESS_KEY_ID", accessKey);
text = replaceEnvValue(text, "R2_SECRET_ACCESS_KEY", secretKey);
text = replaceEnvValue(text, "R2_BUCKET_NAME", bucket);
text = replaceEnvValue(text, "STAGING_EXPECTED_R2_BUCKET_NAME", bucket);
text = replaceEnvValue(text, "R2_ENDPOINT", endpoint);
if (productionBucket) {
  text = replaceEnvValue(text, "PRODUCTION_R2_BUCKET_NAME", productionBucket);
}

writeFileSync(envPath, text, "utf8");
console.log(`Updated ${envPath}`);
console.log(`R2_BUCKET_NAME=${bucket}`);
console.log(`STAGING_EXPECTED_R2_BUCKET_NAME=${bucket}`);
console.log(`R2_ACCOUNT_ID set (len=${accountId.length})`);
console.log(`R2_ACCESS_KEY_ID set (len=${accessKey.length})`);
console.log(`R2_SECRET_ACCESS_KEY set (len=${secretKey.length})`);
console.log(`R2_ENDPOINT=${endpoint || "(blank — derived from account id)"}`);
console.log("Run: npm run check:staging");

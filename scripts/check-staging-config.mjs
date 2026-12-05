const required = [
  "NEXT_PUBLIC_SUPABASE_URL",
  "STAGING_EXPECTED_SUPABASE_PROJECT_REF",
  "R2_ACCOUNT_ID",
  "R2_ACCESS_KEY_ID",
  "R2_SECRET_ACCESS_KEY",
  "R2_BUCKET_NAME",
  "STAGING_EXPECTED_R2_BUCKET_NAME",
  "STAGING_TEST_ADMIN_EMAIL",
  "STAGING_TEST_ADMIN_PASSWORD",
  "STAGING_TEST_USER_EMAIL",
  "STAGING_TEST_USER_PASSWORD",
];

const errors = [];

if (process.env.APP_ENV !== "staging") {
  errors.push("APP_ENV must be exactly 'staging'.");
}

for (const name of required) {
  if (!process.env[name]?.trim()) {
    errors.push(`Missing required staging variable: ${name}`);
  }
}

const publicKey =
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() ||
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();
if (!publicKey) {
  errors.push(
    "Missing NEXT_PUBLIC_SUPABASE_ANON_KEY or NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY.",
  );
}

const adminKey =
  process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ||
  process.env.SUPABASE_SECRET_KEY?.trim();
if (!adminKey) {
  errors.push("Missing SUPABASE_SERVICE_ROLE_KEY or SUPABASE_SECRET_KEY.");
}

const expectedRef = process.env.STAGING_EXPECTED_SUPABASE_PROJECT_REF?.trim();
const productionRef = process.env.PRODUCTION_SUPABASE_PROJECT_REF?.trim();
let actualRef;

try {
  const url = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL);
  if (url.protocol !== "https:" || !url.hostname.endsWith(".supabase.co")) {
    throw new Error("Unexpected Supabase host");
  }
  actualRef = url.hostname.slice(0, -".supabase.co".length);
} catch {
  errors.push("NEXT_PUBLIC_SUPABASE_URL must be an HTTPS *.supabase.co URL.");
}

if (expectedRef?.includes("YOUR_")) {
  errors.push("Replace the staging Supabase project-ref placeholder.");
}
if (actualRef && expectedRef && actualRef !== expectedRef) {
  errors.push(
    "NEXT_PUBLIC_SUPABASE_URL does not match STAGING_EXPECTED_SUPABASE_PROJECT_REF.",
  );
}
if (productionRef && actualRef === productionRef) {
  errors.push("The configured Supabase project is the production project ref.");
}

const expectedBucket = process.env.STAGING_EXPECTED_R2_BUCKET_NAME?.trim();
const actualBucket = process.env.R2_BUCKET_NAME?.trim();
const productionBucket = process.env.PRODUCTION_R2_BUCKET_NAME?.trim();
if (actualBucket && expectedBucket && actualBucket !== expectedBucket) {
  errors.push("R2_BUCKET_NAME does not match STAGING_EXPECTED_R2_BUCKET_NAME.");
}
if (expectedBucket?.includes("YOUR_")) {
  errors.push("Replace the staging R2 bucket placeholder.");
}
if (productionBucket && actualBucket === productionBucket) {
  errors.push("The configured R2 bucket is the production bucket.");
}

for (const [role, emailName, passwordName] of [
  ["admin", "STAGING_TEST_ADMIN_EMAIL", "STAGING_TEST_ADMIN_PASSWORD"],
  ["user", "STAGING_TEST_USER_EMAIL", "STAGING_TEST_USER_PASSWORD"],
]) {
  const email = process.env[emailName]?.trim();
  const password = process.env[passwordName] ?? "";
  if (email && !email.includes("@")) {
    errors.push(`${emailName} is not a valid staging ${role} email.`);
  }
  if (password && password.length < 8) {
    errors.push(`${passwordName} must contain at least 8 characters.`);
  }
}

if (errors.length > 0) {
  console.error("Staging configuration is unsafe or incomplete:");
  for (const error of errors) console.error(`- ${error}`);
  process.exitCode = 1;
} else {
  console.log(
    "Staging configuration passed: isolated project ref, isolated bucket, and both role fixtures are configured.",
  );
}

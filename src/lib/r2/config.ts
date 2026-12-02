export const R2_REQUIRED_ENVIRONMENT_VARIABLES = [
  "R2_ACCOUNT_ID",
  "R2_ACCESS_KEY_ID",
  "R2_SECRET_ACCESS_KEY",
  "R2_BUCKET_NAME",
] as const;

export type R2RequiredEnvironmentVariable =
  (typeof R2_REQUIRED_ENVIRONMENT_VARIABLES)[number];

export function getMissingR2EnvironmentVariables(
  env: Readonly<Record<string, string | undefined>> = process.env,
): R2RequiredEnvironmentVariable[] {
  return R2_REQUIRED_ENVIRONMENT_VARIABLES.filter((name) => !env[name]?.trim());
}

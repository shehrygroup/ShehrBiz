import { defineConfig, devices } from "@playwright/test";
import {
  getStagingConfig,
  hasStagingEnvFile,
  loadStagingEnvFromFile,
} from "./e2e/helpers/staging";

loadStagingEnvFromFile();

const baseURL = process.env.PLAYWRIGHT_BASE_URL?.trim() || "http://127.0.0.1:3000";
const useExistingServer = process.env.PLAYWRIGHT_REUSE_SERVER === "1";
const staging = getStagingConfig();

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  workers: 1,
  reporter: [["list"], ["html", { open: "never", outputFolder: "playwright-report" }]],
  timeout: 120_000,
  expect: { timeout: 20_000 },
  use: {
    ...devices["Desktop Chrome"],
    channel: "chrome",
    baseURL,
    trace: "off",
    screenshot: "only-on-failure",
    video: "off",
  },
  webServer: {
    command: "npx next start -H 127.0.0.1 -p 3000",
    url: baseURL,
    reuseExistingServer: !process.env.CI || useExistingServer,
    timeout: 180_000,
    env: {
      ...process.env,
      APP_ENV: "staging",
      ...(staging
        ? {
            NEXT_PUBLIC_SUPABASE_URL: staging.supabaseUrl,
            NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: staging.anonKey,
            NEXT_PUBLIC_SUPABASE_ANON_KEY: staging.anonKey,
            SUPABASE_SECRET_KEY: staging.serviceRoleKey,
            SUPABASE_SERVICE_ROLE_KEY: staging.serviceRoleKey,
            ...(staging.hasR2
              ? {
                  R2_BUCKET_NAME: staging.bucket,
                  R2_ACCOUNT_ID: process.env.R2_ACCOUNT_ID,
                  R2_ACCESS_KEY_ID: process.env.R2_ACCESS_KEY_ID,
                  R2_SECRET_ACCESS_KEY: process.env.R2_SECRET_ACCESS_KEY,
                }
              : {}),
          }
        : {}),
      ...(hasStagingEnvFile() ? { APP_ENV: "staging" } : {}),
    },
  },
});

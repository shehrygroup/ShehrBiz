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
    // Use the locally installed Chrome channel to avoid downloading Playwright's Chromium bundle.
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
      ...(staging
        ? {
            APP_ENV: "staging",
            NEXT_PUBLIC_SUPABASE_URL: staging.supabaseUrl,
            NEXT_PUBLIC_SUPABASE_ANON_KEY: staging.anonKey,
            SUPABASE_SERVICE_ROLE_KEY: staging.serviceRoleKey,
            R2_BUCKET_NAME: staging.bucket,
          }
        : {}),
      // Prefer an explicit staging file when present; otherwise Next loads local .env.local.
      ...(hasStagingEnvFile() ? { APP_ENV: "staging" } : {}),
    },
  },
});

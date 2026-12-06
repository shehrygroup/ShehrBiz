import { expect, test, type Page } from "@playwright/test";
import {
  getStagingConfig,
  runStagingConfigCheck,
  signInAdmin,
  signInStoreUser,
  stagingEnvFilePath,
  type StagingConfig,
} from "./helpers/staging";

const stagingReady = Boolean(getStagingConfig());
const stagingGate = stagingReady
  ? null
  : `Staging not ready. Create ${stagingEnvFilePath()} and pass npm run check:staging. ${
      runStagingConfigCheck().output
    }`;

const STORE_TILES = [
  "/home/daily-sales",
  "/home/add-bill",
  "/home/expenses",
  "/home/cash-handover",
  "/home/add-employee",
  "/home/update-cards",
  "/home/salary-advance",
  "/home/transfer-status",
];

const STORE_BLOCKED_ADMIN_PATHS = [
  "/dashboard",
  "/vehicles",
  "/stakeholders",
  "/approvals",
  "/settings",
  "/employees/payroll",
];

async function login(page: Page, email: string, password: string, landing: RegExp) {
  await page.context().clearCookies();
  await page.goto("/login");
  await page.getByTestId("login-email").fill(email);
  await page.getByTestId("login-password").fill(password);
  await page.getByTestId("login-submit").click();
  await expect(page).toHaveURL(landing, { timeout: 30_000 });
}

function requireStaging(): StagingConfig {
  const config = getStagingConfig();
  if (!config?.adminEmail || !config.adminPassword || !config.userEmail || !config.userPassword) {
    throw new Error("Staging role accounts are missing from the staging environment.");
  }
  return config;
}

test.describe("Staging role matrix", () => {
  test.skip(!stagingReady, stagingGate ?? "Staging config missing");

  test("admin signs in on the dashboard and is kept out of the store home", async ({ page }) => {
    const staging = requireStaging();
    await login(page, staging.adminEmail, staging.adminPassword, /\/dashboard/);
    await expect(page.getByRole("button", { name: "Direct Print" })).toBeVisible();

    await page.goto("/settings");
    await expect(page).toHaveURL(/\/settings/);

    await page.goto("/home");
    await expect(page).toHaveURL(/\/dashboard/);

    const users = await page.request.get("/api/admin/users");
    expect(users.status()).toBe(200);
  });

  test("store user lands on the 8-tile home without admin chrome", async ({ page }) => {
    const staging = requireStaging();
    await login(page, staging.userEmail, staging.userPassword, /\/home$/);
    await expect(page.getByRole("heading", { name: "Store Home" })).toBeVisible();

    const tiles = page.locator("main a[href^='/home/']");
    await expect(tiles).toHaveCount(8);
    const hrefs = await tiles.evaluateAll((nodes) =>
      nodes.map((node) => node.getAttribute("href")),
    );
    expect(hrefs.sort()).toEqual([...STORE_TILES].sort());

    await expect(page.getByRole("button", { name: "Direct Print" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Export PDF" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Export Excel" })).toHaveCount(0);
    await expect(page.locator(".recharts-wrapper, [data-chart]")).toHaveCount(0);
  });

  test("store user is redirected away from admin routes", async ({ page }) => {
    const staging = requireStaging();
    await login(page, staging.userEmail, staging.userPassword, /\/home$/);

    for (const path of STORE_BLOCKED_ADMIN_PATHS) {
      await page.goto(path);
      await expect(page, path).toHaveURL(/\/home$/);
    }
  });

  test("store user cannot call admin APIs or read salary tables", async ({ page }) => {
    const staging = requireStaging();
    await login(page, staging.userEmail, staging.userPassword, /\/home$/);

    const users = await page.request.get("/api/admin/users");
    const storage = await page.request.get("/api/admin/storage");
    expect(users.status()).toBe(403);
    expect(storage.status()).toBe(403);

    const admin = await signInAdmin(staging);
    const store = await signInStoreUser(staging);
    const [adminSalaries, adminPayrolls, salaries, payrolls] = await Promise.all([
      admin.from("employee_salaries").select("id").limit(5),
      admin.from("monthly_payrolls").select("id").limit(5),
      store.from("employee_salaries").select("id").limit(5),
      store.from("monthly_payrolls").select("id").limit(5),
    ]);
    expect(adminSalaries.error).toBeNull();
    expect(adminPayrolls.error).toBeNull();
    expect(salaries.error !== null || (salaries.data ?? []).length === 0).toBe(true);
    expect(payrolls.error !== null || (payrolls.data ?? []).length === 0).toBe(true);

    const salaryIds = new Set((salaries.data ?? []).map((row) => row.id));
    const payrollIds = new Set((payrolls.data ?? []).map((row) => row.id));
    expect((adminSalaries.data ?? []).filter((row) => salaryIds.has(row.id))).toEqual([]);
    expect((adminPayrolls.data ?? []).filter((row) => payrollIds.has(row.id))).toEqual([]);

    if ((adminSalaries.data ?? []).length === 0 && (adminPayrolls.data ?? []).length === 0) {
      test.info().annotations.push({
        type: "note",
        description:
          "Admin also sees no employee_salaries or monthly_payrolls rows, so the store-user empty read matches an empty table as well as an RLS denial. The rejected insert is the write check.",
      });
    }

    const deniedWrite = await store
      .from("employee_salaries")
      .insert({
        employee_id: "00000000-0000-0000-0000-000000000000",
        base_salary: 1,
        effective_from: "2026-01-01",
      })
      .select("id");
    const written = deniedWrite.data ?? [];
    if (written.length > 0) {
      await admin.from("employee_salaries").delete().in(
        "id",
        written.map((row) => row.id),
      );
    }
    expect(deniedWrite.error).toBeTruthy();
    expect(written).toEqual([]);
  });
});

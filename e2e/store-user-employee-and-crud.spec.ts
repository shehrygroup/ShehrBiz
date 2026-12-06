import { expect, test, type Page } from "@playwright/test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { writeFixturePassportPng } from "./helpers/images";
import {
  getStagingConfig,
  runStagingConfigCheck,
  signInAdmin,
  signInStoreUser,
  softDeleteEmployee,
  softDeleteExpense,
  stagingEnvFilePath,
} from "./helpers/staging";

const stagingReady = Boolean(getStagingConfig());
const stagingGate = stagingReady
  ? null
  : `Staging not ready. Create ${stagingEnvFilePath()} and pass npm run check:staging. ${
      runStagingConfigCheck().output
    }`;

async function loginAsStoreUser(page: Page, email: string, password: string) {
  await page.goto("/login");
  await page.getByTestId("login-email").fill(email);
  await page.getByTestId("login-password").fill(password);
  await page.getByTestId("login-submit").click();
  await expect(page).toHaveURL(/\/home/, { timeout: 30_000 });
}

test.describe("Staging store_user employee + expense CRUD", () => {
  test.skip(!stagingReady, stagingGate ?? "Staging config missing");

  test("creates pending employee and exercises expense CRUD", async ({ page }) => {
    const config = getStagingConfig();
    if (!config) test.skip(true, "Staging config missing");
    const staging = config!;

    const stamp = Date.now();
    const employeeName = `E2E Employee ${stamp}`;
    const employeeEmail = `e2e.employee.${stamp}@staging.test`;
    const iqama = String(1_000_000_000 + (stamp % 8_999_999_999)).slice(0, 10);
    // National mobile must be exactly 10 digits when provided.
    const phone = `05${String(stamp).slice(-8)}`;

    const tempDir = mkdtempSync(path.join(tmpdir(), "sehrybiz-e2e-"));
    const passportPath = path.join(tempDir, "passport.png");
    if (staging.hasR2) writeFixturePassportPng(passportPath);

    let createdEmployeeId: string | null = null;
    let createdExpenseId: string | null = null;
    let adminClient: Awaited<ReturnType<typeof signInAdmin>> | null = null;

    try {
      adminClient = await signInAdmin(staging);
      await loginAsStoreUser(page, staging.userEmail, staging.userPassword);

      await page.goto("/home/add-employee");
      await expect(page.getByTestId("store-add-employee-form")).toBeVisible();
      await expect(
        page.locator('input[name="salary"], [data-testid="employee-salary"]'),
      ).toHaveCount(0);

      if (staging.hasR2) {
        await page.getByTestId("photo-gallery-input").setInputFiles(passportPath);
        await expect(page.getByTestId("photo-crop-apply")).toBeVisible({ timeout: 15_000 });
        await page.getByTestId("photo-crop-apply").click();
        await expect(page.getByText(/Compressed WebP/i)).toBeVisible({ timeout: 20_000 });
      }

      await page.getByTestId("employee-name-en").fill(employeeName);
      await page.getByTestId("employee-phone").fill(phone);
      await page.getByTestId("employee-iqama").fill(iqama);
      await page.getByTestId("employee-email").fill(employeeEmail);
      await page.getByTestId("employee-submit").click();

      await expect(page.getByRole("status")).toContainText(/Sent for approval|EMP-/i, {
        timeout: 60_000,
      });

      const { data: employeeRows, error: employeeError } = await adminClient
        .from("employees")
        .select("id, name_en, email, store_id, approval_status, photo_key, employee_code")
        .eq("name_en", employeeName)
        .is("deleted_at", null)
        .order("created_at", { ascending: false })
        .limit(1);
      expect(employeeError).toBeNull();
      expect(employeeRows?.length).toBe(1);
      const employee = employeeRows![0];
      createdEmployeeId = employee.id as string;

      expect(employee.approval_status).toBe("pending");
      expect(employee.email).toBe(employeeEmail);
      expect(employee.store_id).toBeTruthy();

      if (staging.hasR2) {
        const photoKey = employee.photo_key as string | null;
        expect(photoKey).toBeTruthy();
        expect(String(photoKey)).toMatch(/^employees\//);
      }

      const { data: salaryRows, error: salaryError } = await adminClient
        .from("employee_salaries")
        .select("id")
        .eq("employee_id", createdEmployeeId)
        .limit(1);
      expect(salaryError).toBeNull();
      expect(salaryRows ?? []).toHaveLength(0);

      const expenseNote = `E2E expense ${stamp}`;
      await page.goto("/home/expenses");
      await page.getByTestId("expense-add").click();
      await expect(page.getByTestId("expense-form-dialog")).toBeVisible();
      await page.getByTestId("expense-amount").fill("12.50");
      await expect(page.getByTestId("expense-amount")).toHaveValue("12.50");
      await page.getByTestId("expense-notes").fill(expenseNote);
      await expect(page.getByTestId("expense-notes")).toHaveValue(expenseNote);
      await page.getByTestId("expense-notes").blur();
      await page.getByTestId("expense-save").click();
      await expect(page.getByTestId("expense-form-dialog")).toHaveCount(0, {
        timeout: 30_000,
      });
      // Store list shows amount, not notes.
      await expect(page.getByText("12.50").first()).toBeVisible({ timeout: 15_000 });

      const userClient = await signInStoreUser(staging);
      const { data: expenseRows, error: expenseReadError } = await userClient
        .from("expenses")
        .select("id, amount, notes, store_id, deleted_at, created_at")
        .eq("notes", expenseNote)
        .is("deleted_at", null)
        .order("created_at", { ascending: false })
        .limit(3);
      expect(expenseReadError).toBeNull();
      expect(
        expenseRows?.length,
        `expense not found for notes=${expenseNote}; rows=${JSON.stringify(expenseRows)}`,
      ).toBeGreaterThan(0);
      createdExpenseId = expenseRows![0].id as string;
      expect(Number(expenseRows![0].amount)).toBeCloseTo(12.5, 2);

      const { data: updated, error: updateError } = await userClient
        .from("expenses")
        .update({ notes: `${expenseNote} updated`, amount: 15 })
        .eq("id", createdExpenseId)
        .select("id, notes, amount")
        .single();
      expect(updateError).toBeNull();
      expect(updated?.notes).toBe(`${expenseNote} updated`);
      expect(Number(updated?.amount)).toBeCloseTo(15, 2);

      await softDeleteExpense(userClient, createdExpenseId);
      const { data: deletedRows, error: deletedError } = await userClient
        .from("expenses")
        .select("id")
        .eq("id", createdExpenseId)
        .is("deleted_at", null);
      expect(deletedError).toBeNull();
      expect(deletedRows ?? []).toHaveLength(0);
      createdExpenseId = null;
    } finally {
      if (createdExpenseId) {
        try {
          const userClient = await signInStoreUser(staging);
          await softDeleteExpense(userClient, createdExpenseId);
        } catch {
          // best-effort cleanup
        }
      }
      if (createdEmployeeId) {
        try {
          const client = adminClient ?? (await signInAdmin(staging));
          await softDeleteEmployee(client, createdEmployeeId);
        } catch {
          // best-effort cleanup
        }
      }
      rmSync(tempDir, { recursive: true, force: true });
    }
  });
});

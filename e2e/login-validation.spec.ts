import { expect, test } from "@playwright/test";

test.describe("Login native validation", () => {
  test("blank email is blocked before any auth request", async ({ page }) => {
    const authCalls: string[] = [];
    page.on("request", (request) => {
      if (request.url().includes("/auth/v1/token")) {
        authCalls.push(request.url());
      }
    });

    await page.goto("/login");
    await expect(page.getByTestId("login-form")).toBeVisible();

    await page.getByTestId("login-password").fill("password123");
    await page.getByTestId("login-submit").click();

    const email = page.getByTestId("login-email");
    const invalid = await email.evaluate(
      (el) => (el as HTMLInputElement).validationMessage,
    );
    expect(invalid.length).toBeGreaterThan(0);
    expect(authCalls).toHaveLength(0);
    await expect(page).toHaveURL(/\/login/);
  });

  test("malformed email is blocked before any auth request", async ({ page }) => {
    const authCalls: string[] = [];
    page.on("request", (request) => {
      if (request.url().includes("/auth/v1/token")) {
        authCalls.push(request.url());
      }
    });

    await page.goto("/login");
    await page.getByTestId("login-email").fill("not-an-email");
    await page.getByTestId("login-password").fill("password123");
    await page.getByTestId("login-submit").click();

    const email = page.getByTestId("login-email");
    const invalid = await email.evaluate(
      (el) => (el as HTMLInputElement).validationMessage,
    );
    expect(invalid.length).toBeGreaterThan(0);
    expect(authCalls).toHaveLength(0);
    await expect(page).toHaveURL(/\/login/);
  });
});

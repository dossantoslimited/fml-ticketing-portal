import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const configured = !!process.env.NEXT_PUBLIC_SUPABASE_URL;

test.describe("Signed out", () => {
  test("staff screens are never shown without signing in", async ({ page }) => {
    for (const path of ["/", "/trips", "/no-access"]) {
      await page.goto(path);
      await expect(page).toHaveURL(/\/sign-in/);
      await expect(page.getByRole("heading", { level: 1, name: "Sign in" })).toBeVisible();
    }
    await expect(page.getByText(/Kofi Darko|Travel ready/)).toHaveCount(0);
  });

  test("without Supabase settings the sign-in page says so instead of failing", async ({ page }) => {
    test.skip(configured, "Supabase is configured in this run.");
    await page.goto("/");
    await expect(page.getByRole("alert").filter({ hasText: "not set up" })).toContainText("The system is not set up yet.");
  });

  test("with Supabase, sign-in remembers the page that was asked for", async ({ page }) => {
    test.skip(!configured, "Needs Supabase settings.");
    await page.goto("/trips?view=d3");
    await expect(page).toHaveURL(/\/sign-in\?next=%2Ftrips%3Fview%3Dd3/);
  });

  test("the reset-password page works and has no serious accessibility issues", async ({ page }) => {
    await page.goto("/sign-in/forgot");
    await expect(page.getByRole("heading", { level: 1, name: "Reset your password" })).toBeVisible();
    await expect(page.getByLabel("Email")).toBeVisible();
    const scan = await new AxeBuilder({ page }).analyze();
    expect(scan.violations.filter((v) => v.impact === "serious" || v.impact === "critical")).toEqual([]);
  });

  test("an expired reset link explains what to do", async ({ page }) => {
    await page.goto("/sign-in/forgot?expired=1");
    await expect(page.getByRole("alert").filter({ hasText: "link" })).toContainText("This link is no longer valid");
  });
});

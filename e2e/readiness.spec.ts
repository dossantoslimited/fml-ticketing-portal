import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { signedIn } from "./signed-in";

signedIn();

test.describe("Dashboard", () => {
  test("shows upcoming travel with a readiness status for every row", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1, name: "Dashboard overview" })).toBeVisible();
    const table = page.getByRole("region", { name: "Upcoming flights" });
    await expect(table.getByRole("row")).toHaveCount(7); // header + 6 trips
    for (const label of ["Travel ready", "Action required", "Not travel ready", "Pending assessment"]) {
      await expect(table.getByRole("button", { name: new RegExp(`: ${label}\\.`) }).first()).toBeVisible();
    }
    await expect(page.getByRole("status")).toContainText("2 passengers departing within the next 14 days are not travel ready.");
  });

  test("the readiness popover explains the status and closes with Escape", async ({ page }) => {
    await page.goto("/");
    const pill = page.getByRole("button", { name: /Travel readiness for Kofi Darko: Not travel ready/ });
    await pill.click();
    const dialog = page.getByRole("dialog", { name: "Travel readiness for Kofi Darko" });
    await expect(dialog).toBeVisible();
    await expect(dialog).toBeFocused();
    await expect(dialog.getByRole("list", { name: "Required checks" }).getByRole("listitem")).toHaveCount(3);
    await expect(dialog).toContainText("Failed");
    await expect(dialog).toContainText("Review");
    await expect(dialog).toContainText("To resolve");
    // No document numbers in the popover.
    await expect(dialog).not.toContainText(/[A-Z]\d{7}/);
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(pill).toBeFocused();
  });

  test("clicking outside closes the popover", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: /Travel readiness for Efua Mensah/ }).click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.getByRole("heading", { level: 1 }).click();
    await expect(page.getByRole("dialog")).toBeHidden();
  });

  test("has no serious accessibility problems, closed or open", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("region", { name: "Upcoming flights" })).toBeVisible();
    const closed = await new AxeBuilder({ page }).analyze();
    expect(closed.violations.filter((v) => v.impact === "serious" || v.impact === "critical")).toEqual([]);
    await page.getByRole("button", { name: /Travel readiness for Nana Ama Adjei/ }).click();
    const open = await new AxeBuilder({ page }).analyze();
    expect(open.violations.filter((v) => v.impact === "serious" || v.impact === "critical")).toEqual([]);
  });
});

test.describe("Trips", () => {
  test("filters by view and only shows readiness before departure", async ({ page }) => {
    await page.goto("/trips");
    await expect(page.getByRole("link", { name: "Within 14 days 6" })).toHaveAttribute("aria-current", "page");
    await page.getByRole("link", { name: "Upcoming 7" }).click();
    await expect(page).toHaveURL(/view=upcoming/);
    await expect(page.getByRole("button", { name: /Joseph Ankrah: Travel ready/ })).toBeVisible();
    await page.getByRole("link", { name: /^Past/ }).click();
    await expect(page.getByRole("region", { name: "Travel" })).toContainText("Not needed");
    await expect(page.getByRole("region", { name: "Travel" }).getByRole("button")).toHaveCount(0);
  });

  test("an unknown view falls back to the default", async ({ page }) => {
    await page.goto("/trips?view=everything");
    await expect(page.getByRole("link", { name: "Within 14 days 6" })).toHaveAttribute("aria-current", "page");
  });

  test("has no serious accessibility problems", async ({ page }) => {
    await page.goto("/trips");
    await expect(page.getByRole("region", { name: "Travel" })).toBeVisible();
    const res = await new AxeBuilder({ page }).analyze();
    expect(res.violations.filter((v) => v.impact === "serious" || v.impact === "critical")).toEqual([]);
  });
});

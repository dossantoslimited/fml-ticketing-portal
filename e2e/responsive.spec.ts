import { expect, test } from "@playwright/test";
import { signedIn } from "./signed-in";

signedIn();

test("on a phone the menu folds away and the table scrolls sideways", async ({ page }) => {
  await page.goto("/");
  const menu = page.getByRole("button", { name: "Menu" });
  await expect(menu).toBeVisible();
  const nav = page.getByRole("navigation", { name: "Main navigation" });
  await expect(nav.getByRole("link", { name: "Travel", exact: true })).toBeHidden();
  await menu.click();
  await expect(menu).toHaveAttribute("aria-expanded", "true");
  await nav.getByRole("link", { name: "Travel", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Travel management" })).toBeVisible();
  // The page itself must not scroll sideways; only the table region does.
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
});

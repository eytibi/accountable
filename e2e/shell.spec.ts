import { test, expect } from "./fixtures";

test("opens on the dashboard and every section has sample data", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1, name: "Dashboard" })).toBeVisible();
  const rail = page.getByRole("navigation", { name: "Sections" });
  await expect(rail.getByRole("link", { name: "Dashboard" })).toHaveClass(/active/);

  await rail.getByRole("link", { name: "Organizations" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Organizations" })).toBeVisible();
  await expect(page.getByRole("table", { name: "Organizations" }).getByRole("row")).not.toHaveCount(1);
  expect(await page.getByRole("table", { name: "Organizations" }).getByRole("row").count()).toBeGreaterThan(10);

  await rail.getByRole("link", { name: "Contacts" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Contacts" })).toBeVisible();
  expect(await page.getByRole("table", { name: "Contacts" }).getByRole("row").count()).toBeGreaterThan(30);

  await rail.getByRole("link", { name: "Deals" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Deals" })).toBeVisible();
  expect(await page.getByRole("table", { name: "Deals" }).getByRole("row").count()).toBeGreaterThan(20);

  await rail.getByRole("link", { name: "Pipeline" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Pipeline" })).toBeVisible();
  await expect(rail.getByRole("link", { name: "Pipeline" })).toHaveClass(/active/);

  await rail.getByRole("link", { name: "Dashboard" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Dashboard" })).toBeVisible();
});

test("an unknown address says so", async ({ page }) => {
  await page.goto("/nowhere");
  await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible();
});

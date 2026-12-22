import type { Locator, Page } from "@playwright/test";
import { test, expect, make } from "./fixtures";

/** Presses Tab until `target` has focus, as a keyboard user would. */
async function tabTo(page: Page, target: Locator, max = 150) {
  for (let i = 0; i < max; i++) {
    if (await target.evaluate((el) => el === document.activeElement).catch(() => false)) return;
    await page.keyboard.press("Tab");
  }
  throw new Error(`Tab never reached ${target}`);
}

/** Tabs `times` times and checks focus never leaves `container`. */
async function focusStaysIn(page: Page, container: Locator, times = 25) {
  for (let i = 0; i < times; i++) {
    await page.keyboard.press("Tab");
    expect(await container.evaluate((el) => el.contains(document.activeElement)), `focus left the dialog after ${i + 1} tabs`).toBe(true);
  }
  for (let i = 0; i < 5; i++) {
    await page.keyboard.press("Shift+Tab");
    expect(await container.evaluate((el) => el.contains(document.activeElement))).toBe(true);
  }
}

test("the rail, a row's actions, the side panel and the delete dialog work from the keyboard", async ({ page, request }) => {
  const org = await make.org(request, { name: "Aaa keyboard check" });
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1, name: "Dashboard" })).toBeVisible();

  // The rail.
  const orgsLink = page.getByRole("link", { name: "Organizations" });
  await tabTo(page, orgsLink);
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { level: 1, name: "Organizations" })).toBeVisible();

  // A row's Edit button opens the side panel, with focus held inside it.
  await tabTo(page, page.getByRole("button", { name: `Edit ${org.name}` }));
  await page.keyboard.press("Enter");
  const panel = page.getByRole("dialog", { name: "Edit organization" });
  await expect(panel).toBeVisible();
  await expect(panel.getByLabel("Name")).toHaveValue(org.name);
  await focusStaysIn(page, panel);
  await tabTo(page, panel.getByLabel("Industry"));
  await page.keyboard.press("Escape");
  await expect(panel).toHaveCount(0);
  // Focus goes back to where it was.
  await expect(page.getByRole("button", { name: `Edit ${org.name}` })).toBeFocused();

  // The delete dialog: focus held inside, Escape keeps the record.
  await tabTo(page, page.getByRole("button", { name: `Delete ${org.name}` }));
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("alertdialog", { name: `Delete ${org.name}?` });
  await expect(dialog).toBeVisible();
  await focusStaysIn(page, dialog);
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole("button", { name: `Delete ${org.name}` })).toBeFocused();
  await expect(page.locator(`tr[data-row-name="${org.name}"]`)).toBeVisible();
});

test("Late and Overdue are said in words, not only in color", async ({ page }) => {
  await page.goto("/pipeline");
  const late = page.locator(".card.late");
  expect(await late.count()).toBeGreaterThan(0);
  for (const c of await late.all()) await expect(c).toContainText("Late");

  await page.goto("/deals");
  const lateRows = page.locator("tr").filter({ has: page.locator(".tag", { hasText: "Late" }) });
  expect(await lateRows.count()).toBeGreaterThan(0);

  await page.goto("/");
  const overdue = page.getByRole("region", { name: /Overdue/ }).getByRole("listitem");
  expect(await overdue.count()).toBeGreaterThan(0);
  for (const item of await overdue.all()) await expect(item).toContainText("overdue");
});

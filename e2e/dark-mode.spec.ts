/** Light and dark mode (R-GEN-8, R-GEN-9). */
import type { Page } from "@playwright/test";
import { test, expect, make, tabTo, toast } from "./fixtures";

const LIGHT = { page: "rgb(240, 244, 245)", panel: "rgb(255, 255, 255)" };
const DARK = {
  page: "rgb(4, 35, 46)",
  panel: "rgb(0, 0, 0)",
  ink: "rgb(205, 216, 219)",
  inkMuted: "rgb(157, 178, 185)",
  band: "rgb(15, 93, 117)",
};

const toDark = (page: Page) => page.getByRole("button", { name: "Switch to dark mode" });
const toLight = (page: Page) => page.getByRole("button", { name: "Switch to light mode" });

async function expectColors(page: Page, colors: { page: string; panel: string }) {
  await expect(page.locator("body")).toHaveCSS("background-color", colors.page);
  await expect(page.locator(".table-panel")).toHaveCSS("background-color", colors.panel);
}

async function openInDarkMode(page: Page, path: string) {
  await page.goto(path);
  await toDark(page).click();
  await expect(toLight(page)).toBeVisible();
}

test("the toggle switches the mode, and the choice is remembered after a reload", async ({ page }) => {
  await page.goto("/deals");
  await expectColors(page, LIGHT);

  await toDark(page).click();
  await expectColors(page, DARK);
  await page.reload();
  await expect(toLight(page)).toBeVisible();
  await expectColors(page, DARK);

  await toLight(page).click();
  await expectColors(page, LIGHT);
  await page.reload();
  await expect(toDark(page)).toBeVisible();
  await expectColors(page, LIGHT);
});

test("the app opens in light mode even when the device is set to dark", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/deals");
  await expect(toDark(page)).toBeVisible();
  await expectColors(page, LIGHT);
});

test("dark mode stays on through every section, a record page and an unknown address", async ({ page, request }) => {
  const org = await make.org(request);
  await openInDarkMode(page, "/");
  const rail = page.getByRole("navigation", { name: "Sections" });
  for (const section of ["Organizations", "Contacts", "Deals", "Pipeline", "Dashboard"]) {
    await rail.getByRole("link", { name: section }).click();
    await expect(page.getByRole("heading", { level: 1, name: section })).toBeVisible();
    await expect(toLight(page)).toBeVisible();
    await expect(page.locator("body")).toHaveCSS("background-color", DARK.page);
  }
  for (const [path, heading] of [
    [`/organizations/${org.id}`, org.name],
    ["/nowhere", "Page not found"],
  ]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1, name: heading })).toBeVisible();
    await expect(toLight(page)).toBeVisible();
    await expect(page.locator("body")).toHaveCSS("background-color", DARK.page);
  }
});

test("a page opens dark, with no flash of light mode before the app has loaded", async ({ page }) => {
  await openInDarkMode(page, "/deals");
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route("**/src/main.tsx*", async (route) => {
    await held;
    await route.continue();
  });

  await page.reload({ waitUntil: "commit" });
  await expect(page.locator("body")).toHaveCSS("background-color", DARK.page);
  await expect(page.locator("#root")).toBeEmpty();

  release();
  await expect(toLight(page)).toBeVisible();
});

test("charts, side panels, dialogs and messages are dark too", async ({ page, request }) => {
  const org = await make.org(request);
  await openInDarkMode(page, "/");
  const chart = page.getByTestId("revenue-chart");
  await expect(chart.locator("text").filter({ hasText: /^\$0$/ })).toHaveCSS("fill", DARK.inkMuted);
  await expect(chart.locator("text").filter({ hasText: /^Today$/ })).toHaveCSS("fill", DARK.ink);

  await page.goto(`/organizations/${org.id}`);
  await page.getByRole("button", { name: "Edit", exact: true }).click();
  const panel = page.getByRole("dialog", { name: "Edit organization" });
  await expect(panel).toHaveCSS("background-color", DARK.panel);
  await expect(panel.getByLabel("Name")).toHaveCSS("color", DARK.ink);
  await panel.getByRole("button", { name: "Save" }).click();
  await toast(page, "Organization saved");
  await expect(page.locator(".toast").last()).toHaveCSS("background-color", DARK.band);

  await page.getByRole("button", { name: "Delete", exact: true }).click();
  const dialog = page.getByRole("alertdialog", { name: `Delete ${org.name}?` });
  await expect(dialog).toHaveCSS("background-color", DARK.panel);
  await expect(dialog).toHaveCSS("color", DARK.ink);
});

test("the toggle works from the keyboard", async ({ page }) => {
  await page.goto("/deals");
  await tabTo(page, toDark(page));
  await page.keyboard.press("Enter");
  await expect(toLight(page)).toBeFocused();
  await expectColors(page, DARK);
  await page.keyboard.press("Space");
  await expect(toDark(page)).toBeFocused();
  await expectColors(page, LIGHT);
});

test("with browser storage blocked, the toggle still switches both ways", async ({ page }) => {
  await page.addInitScript(() =>
    Object.defineProperty(window, "localStorage", {
      get() {
        throw new DOMException("Access is denied", "SecurityError");
      },
    }),
  );
  await page.goto("/deals");
  await expectColors(page, LIGHT);
  await toDark(page).click();
  await expectColors(page, DARK);
  await toLight(page).click();
  await expectColors(page, LIGHT);
  await expect(toDark(page)).toBeVisible();
});

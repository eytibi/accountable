import { test as base, expect, type APIRequestContext, type Locator, type Page } from "@playwright/test";

/** Console messages each test expects, by test id. */
const allowedPatterns = new Map<string, RegExp[]>();

/**
 * A `test` that fails on any console error or warning (R-GEN-2), and on any
 * uncaught page error. A test that makes the server refuse something on purpose
 * says which messages it expects with `allowConsole(/pattern/)`.
 */
export const test = base.extend<{ allowConsole: (pattern: RegExp) => void; consoleGuard: void }>({
  allowConsole: async ({}, use, testInfo) => {
    await use((pattern) => {
      const list = allowedPatterns.get(testInfo.testId) ?? [];
      list.push(pattern);
      allowedPatterns.set(testInfo.testId, list);
    });
  },
  consoleGuard: [
    async ({ page }, use, testInfo) => {
      const problems: string[] = [];
      page.on("console", (msg) => {
        if (msg.type() === "error" || msg.type() === "warning") problems.push(`[${msg.type()}] ${msg.text()}`);
      });
      page.on("pageerror", (err) => problems.push(`[pageerror] ${err.message}`));
      // Name the address behind a "Failed to load resource" message.
      page.on("response", (response) => {
        if (response.status() >= 400) problems.push(`[http ${response.status()}] ${response.request().method()} ${response.url()}`);
      });
      await use();
      const allowed = allowedPatterns.get(testInfo.testId) ?? [];
      allowedPatterns.delete(testInfo.testId);
      const unexpected = problems.filter((p) => !allowed.some((re) => re.test(p)));
      expect(unexpected, "console errors or warnings").toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };

let counter = 0;
/** A name no other test or seed record uses. */
export function uniqueName(prefix: string) {
  counter += 1;
  return `${prefix} ${Date.now().toString(36)}${counter}`;
}

/**
 * Drags with real pointer events, which dnd-kit listens to.
 * `locator.dragTo` sends HTML5 drag events, which dnd-kit ignores.
 */
export async function pointerDrag(
  page: Page,
  from: Locator,
  to: Locator,
  where: "top" | "center" | "bottom" = "center",
) {
  const a = await from.boundingBox();
  const b = await to.boundingBox();
  if (!a || !b) throw new Error("drag source or target not visible");
  const sx = a.x + a.width / 2;
  const sy = a.y + a.height / 2;
  const tx = b.x + b.width / 2;
  const ty = where === "top" ? b.y + 4 : where === "bottom" ? b.y + b.height - 4 : b.y + b.height / 2;
  await page.mouse.move(sx, sy);
  await page.mouse.down();
  await page.mouse.move(sx + 6, sy + 6, { steps: 3 });
  await page.mouse.move(tx, ty, { steps: 15 });
  await page.mouse.move(tx, ty + 1, { steps: 2 });
  await page.mouse.up();
}

/** Presses Tab until `target` has focus, as a keyboard user would. */
export async function tabTo(page: Page, target: Locator, max = 150) {
  for (let i = 0; i < max; i++) {
    if (await target.evaluate((el) => el === document.activeElement).catch(() => false)) return;
    await page.keyboard.press("Tab");
  }
  throw new Error(`Tab never reached ${target}`);
}

// ---------- Records made through the API, so each spec checks only its own ----------


export interface Ref {
  id: number;
  name: string;
}

async function send<T>(request: APIRequestContext, method: "post" | "patch", path: string, data: unknown): Promise<T> {
  const response = await request[method](`/api${path}`, { data });
  if (!response.ok()) throw new Error(`${method.toUpperCase()} ${path} failed: ${response.status()} ${await response.text()}`);
  return (await response.json()) as T;
}

export const make = {
  org: (request: APIRequestContext, data: Record<string, unknown> = {}) =>
    send<Ref>(request, "post", "/organizations", { name: uniqueName("Org"), ...data }),
  contact: (request: APIRequestContext, data: Record<string, unknown> = {}) =>
    send<Ref & { first_name: string; last_name: string }>(request, "post", "/contacts", {
      first_name: "Test",
      last_name: uniqueName("Person").replace(/\s/g, ""),
      ...data,
    }),
  deal: (request: APIRequestContext, data: Record<string, unknown>) =>
    send<Ref & { stage: string; value: number }>(request, "post", "/deals", {
      name: uniqueName("Deal"),
      stage: "new",
      value: 10_000,
      close_date: isoDay(30),
      ...data,
    }),
  activity: (request: APIRequestContext, data: Record<string, unknown>) =>
    send<{ id: number; description: string }>(request, "post", "/activities", { type: "note", description: uniqueName("Note"), ...data }),
};

/** A local date `offset` days from today, as YYYY-MM-DD. */
export function isoDay(offset = 0) {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** 18 Dec 2026, as the app shows dates. */
export function shownDate(iso: string) {
  const [y, m, d] = iso.split("-").map(Number);
  const month = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][m - 1];
  return `${d} ${month} ${y}`;
}

/** Mon 21 Dec, as the dashboard shows coming follow-ups. */
export function shownShortDay(iso: string) {
  const [y, m, d] = iso.split("-").map(Number);
  const weekday = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][new Date(y, m - 1, d).getDay()];
  return `${weekday} ${shownDate(iso).split(" ").slice(0, 2).join(" ")}`;
}

export function money(n: number) {
  return `$${Math.round(n).toLocaleString("en-US")}`;
}

/** The table row whose first cell is `name`. */
export function row(page: Page, name: string) {
  return page.locator(`tr[data-row-name="${name.replace(/"/g, '\\"')}"]`);
}

export async function search(page: Page, text: string) {
  const box = page.getByRole("searchbox");
  await box.fill(text);
}

export async function toast(page: Page, text: string) {
  await expect(page.locator(".toast", { hasText: text }).last()).toBeVisible();
}

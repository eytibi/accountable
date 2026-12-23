import type { Page } from "@playwright/test";
import { test, expect, isoDay, make, money, pointerDrag, row, search, toast, uniqueName } from "./fixtures";

const dollars = (text: string | null) => Number((text ?? "").replace(/[^0-9.-]/g, ""));

function column(page: Page, name: string) {
  return page.getByRole("region", { name: `${name} column` });
}

function card(page: Page, name: string) {
  return page.getByTestId("deal-card").filter({ has: page.getByRole("link", { name, exact: true }) });
}

async function cardNames(page: Page, columnName: string) {
  return column(page, columnName).getByTestId("deal-card").getByRole("link").allTextContents();
}

/** The summary band shows a dash until the deals have loaded; wait for a number. */
async function waitForBoard(page: Page) {
  await expect(page.getByTestId("board-count")).toHaveText(/^\d+$/);
}

async function figures(page: Page) {
  await waitForBoard(page);
  const read = async (id: string) => dollars(await page.getByTestId(id).textContent());
  const col = async (name: string) => ({
    count: Number(await column(page, name).locator(".head .n").textContent()),
    value: dollars(await column(page, name).getByTestId("column-value").textContent()),
    expected: dollars(await column(page, name).getByTestId("column-expected").textContent()),
  });
  return {
    count: await read("board-count"),
    value: await read("board-value"),
    expected: await read("board-expected"),
    proposal: await col("Proposal"),
    negotiation: await col("Negotiation"),
  };
}

test("drag a card to the next column: totals change before the server answers, and it sticks", async ({ page, request }) => {
  const org = await make.org(request);
  const deal = await make.deal(request, { organization_id: org.id, stage: "proposal", value: 40_000, close_date: isoDay(20) });
  await page.goto("/pipeline");
  await expect(card(page, deal.name)).toBeVisible();
  const before = await figures(page);

  // Hold the move request, to see the totals change before the server answers.
  let release!: () => void;
  const held = new Promise<void>((resolve) => (release = resolve));
  let moves = 0;
  await page.route("**/api/deals/*/move", async (route) => {
    moves += 1;
    await held;
    await route.continue();
  });

  await pointerDrag(page, card(page, deal.name), column(page, "Negotiation").getByTestId("deal-card").first(), "top");
  await expect(column(page, "Negotiation").getByRole("link", { name: deal.name, exact: true })).toBeVisible();
  await expect.poll(() => moves).toBe(1);
  const during = await figures(page);
  expect(during.count).toBe(before.count);
  expect(during.value).toBe(before.value);
  expect(during.expected).toBeCloseTo(before.expected + 40_000 * (0.7 - 0.45), -1);
  expect(during.proposal.count).toBe(before.proposal.count - 1);
  expect(during.proposal.value).toBe(before.proposal.value - 40_000);
  expect(during.negotiation.count).toBe(before.negotiation.count + 1);
  expect(during.negotiation.value).toBe(before.negotiation.value + 40_000);
  expect(await cardNames(page, "Negotiation")).toContain(deal.name);
  expect((await cardNames(page, "Negotiation"))[0]).toBe(deal.name);

  release();
  await page.waitForResponse("**/api/deals/*/move");
  await page.unroute("**/api/deals/*/move");

  // The deals list shows the new stage and probability.
  await page.goto("/deals");
  await search(page, deal.name);
  await expect(row(page, deal.name)).toContainText("Negotiation");
  await expect(row(page, deal.name)).toContainText("70%");

  // And after a refresh of the board it's still where it was dropped.
  await page.goto("/pipeline");
  await expect.poll(async () => (await cardNames(page, "Negotiation"))[0]).toBe(deal.name);
});

test("drag a card higher in its own column, and it stays there after a refresh", async ({ page, request }) => {
  const org = await make.org(request);
  // Each new deal goes on top, so the column reads c, b, a from the top.
  const a = await make.deal(request, { organization_id: org.id, stage: "new", name: uniqueName("Alpha") });
  const b = await make.deal(request, { organization_id: org.id, stage: "new", name: uniqueName("Bravo") });
  const c = await make.deal(request, { organization_id: org.id, stage: "new", name: uniqueName("Charlie") });
  await page.goto("/pipeline");
  await expect.poll(async () => (await cardNames(page, "New")).slice(0, 3)).toEqual([c.name, b.name, a.name]);

  await pointerDrag(page, card(page, a.name), card(page, b.name), "top");
  await expect.poll(async () => (await cardNames(page, "New")).slice(0, 3)).toEqual([c.name, a.name, b.name]);
  await page.waitForLoadState("networkidle");
  await page.reload();
  await expect.poll(async () => (await cardNames(page, "New")).slice(0, 3)).toEqual([c.name, a.name, b.name]);
  await expect(page.getByTestId("board-count")).toBeVisible();
});

test("move a card with the keyboard", async ({ page, request }) => {
  const org = await make.org(request);
  const deal = await make.deal(request, { organization_id: org.id, stage: "new", name: uniqueName("Keyboard") });
  await page.goto("/pipeline");
  const target = card(page, deal.name);
  await target.focus();
  await page.keyboard.press("Space");
  await expect(page.getByText(`${deal.name} is over New.`)).toBeAttached();
  await page.keyboard.press("ArrowRight");
  // dnd-kit announces each step for screen readers; wait for it, as a person would.
  await expect(page.getByText(`${deal.name} is over Qualified.`)).toBeAttached();
  await page.keyboard.press("Space");
  await expect(page.getByText(`${deal.name} dropped in Qualified.`)).toBeAttached();
  await expect(column(page, "Qualified").getByRole("link", { name: deal.name, exact: true })).toBeVisible();
  await page.waitForLoadState("networkidle");
  const saved = await (await request.get(`/api/deals/${deal.id}`)).json();
  expect(saved.stage).toBe("qualified");
  expect(saved.probability).toBe(20);
});

test("a refused move puts the card back and says so", async ({ page, request, allowConsole }) => {
  allowConsole(/status of 409|http 409/);
  const org = await make.org(request);
  const deal = await make.deal(request, { organization_id: org.id, stage: "proposal", value: 12_000 });
  await page.route("**/api/deals/*/move", (route) =>
    route.fulfill({ status: 409, contentType: "application/json", body: JSON.stringify({ detail: "That deal was changed elsewhere" }) }),
  );
  await page.goto("/pipeline");
  await expect(card(page, deal.name)).toBeVisible();
  const before = await figures(page);
  await pointerDrag(page, card(page, deal.name), column(page, "Negotiation").getByTestId("deal-card").first(), "top");
  await toast(page, "The move wasn't saved. That deal was changed elsewhere");
  await expect(column(page, "Proposal").getByRole("link", { name: deal.name, exact: true })).toBeVisible();
  await expect(column(page, "Negotiation").getByRole("link", { name: deal.name, exact: true })).toHaveCount(0);
  await expect.poll(async () => (await figures(page)).expected).toBe(before.expected);
  expect(await figures(page)).toEqual(before);
});

test("add a deal from a column's +, and it goes on top of that column", async ({ page, request }) => {
  const org = await make.org(request);
  const name = uniqueName("Column add");
  await page.goto("/pipeline");
  await page.getByRole("button", { name: "Add deal to Proposal" }).click();
  const panel = page.getByRole("dialog", { name: "Add deal" });
  await expect(panel.getByLabel("Stage")).toHaveValue("proposal");
  await expect(panel.getByLabel("Probability (%)")).toHaveValue("45");
  await panel.getByLabel("Name").fill(name);
  await panel.getByLabel("Organization").selectOption(String(org.id));
  await panel.getByLabel("Value (USD)").fill("9000");
  await panel.getByLabel("Close date").fill(isoDay(15));
  await panel.getByRole("button", { name: "Save" }).click();
  await toast(page, "Deal saved");
  await expect.poll(async () => (await cardNames(page, "Proposal"))[0]).toBe(name);
  await expect(card(page, name)).toContainText(money(9000));
});

test("late cards stand out with a label", async ({ page }) => {
  await page.goto("/pipeline");
  await waitForBoard(page);
  const late = Number(await page.getByTestId("board-late").textContent());
  expect(late).toBeGreaterThan(0);
  const lateCards = page.locator(".card.late");
  await expect(lateCards).toHaveCount(late);
  for (const c of await lateCards.all()) await expect(c).toContainText("Late");
});

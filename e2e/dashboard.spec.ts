import { test, expect, money } from "./fixtures";

test("the KPI figures match the API", async ({ page, request }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1, name: "Dashboard" })).toBeVisible();
  const d = await (await request.get("/api/dashboard")).json();
  const k = d.kpis;

  const open = page.getByTestId("kpi-open");
  await expect(open).toContainText(money(k.open_value));
  await expect(open).toContainText(`${k.open_count} deals, ${k.late_count} late`);
  await expect(page.getByTestId("kpi-expected")).toContainText(money(k.expected_revenue));
  const won = page.getByTestId("kpi-won");
  await expect(won).toContainText(money(k.won_this_month_value));
  await expect(won).toContainText(`${k.won_this_month_count} deal`);
  if (k.won_change_pct !== null) await expect(won).toContainText(`${k.won_change_pct >= 0 ? "+" : ""}${k.won_change_pct}%`);
  const rate = page.getByTestId("kpi-winrate");
  await expect(rate).toContainText(`${k.win_rate}%`);
  await expect(rate).toContainText(`${k.win_rate_won} won, ${k.win_rate_lost} lost`);
});

test("the charts and the funnel are there with their labels", async ({ page, request }) => {
  await page.goto("/");
  const d = await (await request.get("/api/dashboard")).json();

  const revenue = page.getByRole("region", { name: "Revenue won, and what's expected next" });
  await expect(revenue.getByTestId("revenue-chart").locator("svg.recharts-surface")).toBeVisible();
  await expect(revenue).toContainText("Expected, by close month");
  await expect(revenue.getByTestId("revenue-chart").locator("text").filter({ hasText: /^Today$/ })).toBeVisible();
  // Six past months and three ahead on the axis.
  await expect(revenue.locator(".recharts-xAxis .recharts-cartesian-axis-tick")).toHaveCount(9);
  await expect(revenue.locator(".recharts-line")).toHaveCount(2);
  await expect(revenue).toContainText(money(d.monthly.at(-1).won_value));

  const bars = page.getByRole("region", { name: "Deals won and lost" });
  await expect(bars.getByTestId("wonlost-chart").locator("svg.recharts-surface")).toBeVisible();
  const wonTotal = d.monthly.reduce((s: number, m: { won_count: number }) => s + m.won_count, 0);
  const lostTotal = d.monthly.reduce((s: number, m: { lost_count: number }) => s + m.lost_count, 0);
  await expect(bars).toContainText(`${wonTotal} won, ${lostTotal} lost`);

  const funnel = page.getByRole("list", { name: "Value that reached each stage" });
  const bands = funnel.getByRole("listitem");
  await expect(bands).toHaveCount(5);
  const names = ["New", "Qualified", "Proposal", "Negotiation", "Won"];
  for (const [i, f] of d.funnel.entries()) {
    await expect(bands.nth(i)).toContainText(names[i]);
    await expect(bands.nth(i)).toContainText(money(f.value));
    if (i > 0) await expect(bands.nth(i)).toContainText(`${f.pct_of_new}% of New`);
  }
});

test("the Today panel lists overdue and upcoming follow-ups", async ({ page, request }) => {
  await page.goto("/");
  const d = await (await request.get("/api/dashboard")).json();
  const today = page.getByRole("complementary", { name: "Today" });
  const overdue = today.getByRole("region", { name: /Overdue/ });
  const upcoming = today.getByRole("region", { name: /Next 7 days/ });
  await expect(overdue.getByRole("listitem")).toHaveCount(d.follow_ups.overdue.length);
  await expect(upcoming.getByRole("listitem")).toHaveCount(d.follow_ups.upcoming.length);
  expect(d.follow_ups.overdue.length).toBeGreaterThan(0);
  await expect(overdue.getByRole("listitem").first()).toContainText(d.follow_ups.overdue[0].description);
  await expect(overdue.getByRole("listitem").first()).toContainText("overdue");
  await expect(today.getByRole("region", { name: "Recent activity" }).getByRole("listitem")).toHaveCount(d.recent.length);
});

import { test, expect, isoDay, make, money, shownDate, toast } from "./fixtures";

const dollars = (text: string | null) => Number((text ?? "").replace(/[^0-9.-]/g, ""));

test("winning a deal: close date, customer, timeline, and the dashboard figure", async ({ page, request }) => {
  const org = await make.org(request);
  const person = await make.contact(request, { organization_id: org.id, status: "qualified" });
  const deal = await make.deal(request, {
    organization_id: org.id,
    main_contact_id: person.id,
    stage: "negotiation",
    value: 23_500,
    close_date: isoDay(30),
  });

  await page.goto("/");
  const wonFigure = page.getByTestId("kpi-won").locator(".v");
  await expect(wonFigure).toBeVisible();
  const before = dollars(await wonFigure.textContent());

  await page.goto(`/deals/${deal.id}`);
  await page.getByRole("group", { name: "Change stage" }).getByRole("button", { name: "Mark won" }).click();
  await toast(page, "Deal marked won");
  await expect(page.getByTestId("deal-close-date")).toHaveText(shownDate(isoDay(0)));
  await expect(page.getByTestId("deal-probability")).toHaveText("100%");

  await page.getByRole("link", { name: person.name }).first().click();
  await expect(page.getByRole("heading", { level: 1, name: person.name })).toBeVisible();
  await expect(page.locator(".page-head")).toContainText("Customer");
  await expect(page.getByRole("list", { name: "Timeline" })).toContainText(`Became a customer when ${deal.name} was won`);

  // Opening the dashboard fetches the figures again.
  await page.getByRole("link", { name: "Dashboard" }).click();
  await expect(wonFigure).toHaveText(money(before + 23_500));
});

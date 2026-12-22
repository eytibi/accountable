import { test, expect, isoDay, make, money, row, search, shownDate, toast, uniqueName } from "./fixtures";

test("add, find, sort, edit and keep a deal", async ({ page, request }) => {
  const org = await make.org(request);
  const person = await make.contact(request, { organization_id: org.id });
  const name = uniqueName("Warehouse scanners");
  const close = isoDay(40);

  await page.goto("/deals");
  await page.getByRole("button", { name: "Add deal" }).click();
  const panel = page.getByRole("dialog", { name: "Add deal" });
  await panel.getByRole("button", { name: "Save" }).click();
  await expect(panel.getByText("Enter a name")).toBeVisible();
  await panel.getByLabel("Name").fill(name);
  await panel.getByLabel("Organization").selectOption(String(org.id));
  await panel.getByLabel(/Main contact/).selectOption(String(person.id));
  await panel.getByLabel("Stage").selectOption("proposal");
  await expect(panel.getByLabel("Probability (%)")).toHaveValue("45");
  await panel.getByLabel("Value (USD)").fill("48,500");
  await panel.getByLabel("Close date").fill(close);
  await panel.getByRole("button", { name: "Save" }).click();
  await toast(page, "Deal saved");

  await search(page, name);
  const r = row(page, name);
  await expect(r).toContainText(org.name);
  await expect(r).toContainText(person.name);
  await expect(r).toContainText("Proposal");
  await expect(r).toContainText("$48,500");
  await expect(r).toContainText("45%");
  await expect(r).toContainText(money(48_500 * 0.45));
  await expect(r).toContainText(shownDate(close));
  await expect(r).not.toContainText("Late");

  // Sorting by value both ways.
  await search(page, "");
  const table = page.getByRole("table", { name: "Deals" });
  const valueHeading = table.getByRole("columnheader", { name: "Value" });
  const values = async () => (await table.locator("tbody tr td:nth-child(5)").allTextContents()).map((t) => Number(t.replace(/[$,]/g, "")));
  await valueHeading.getByRole("button").click();
  const up = await values();
  expect(up).toEqual([...up].sort((a, b) => a - b));
  await valueHeading.getByRole("button").click();
  const down = await values();
  expect(down).toEqual([...down].sort((a, b) => b - a));

  // Default order is by close date.
  await valueHeading.getByRole("button").click();
  const dates = await table.locator("tbody tr td:nth-child(8) .mono").allTextContents();
  const parsed = dates.map((d) => new Date(d).getTime());
  expect(parsed).toEqual([...parsed].sort((a, b) => a - b));

  // Edit and refresh.
  await search(page, name);
  await row(page, name).hover();
  await page.getByRole("button", { name: `Edit ${name}` }).click();
  const edit = page.getByRole("dialog", { name: "Edit deal" });
  await edit.getByLabel("Value (USD)").fill("52000");
  await edit.getByLabel("Probability (%)").fill("60");
  await edit.getByRole("button", { name: "Save" }).click();
  await toast(page, "Deal saved");
  await page.reload();
  await search(page, name);
  await expect(row(page, name)).toContainText("$52,000");
  await expect(row(page, name)).toContainText("60%");
});

test("a late deal shows the Late tag", async ({ page, request }) => {
  const org = await make.org(request);
  const late = await make.deal(request, { organization_id: org.id, stage: "qualified", close_date: isoDay(-3) });
  const today = await make.deal(request, { organization_id: org.id, stage: "qualified", close_date: isoDay(0) });
  await page.goto("/deals");
  await search(page, org.name);
  await expect(row(page, late.name)).toContainText("Late");
  await expect(row(page, today.name)).not.toContainText("Late");
});

test("deleting a deal keeps an activity it shares with a contact", async ({ page, request }) => {
  const org = await make.org(request);
  const person = await make.contact(request, { organization_id: org.id });
  const deal = await make.deal(request, { organization_id: org.id, main_contact_id: person.id });
  const shared = await make.activity(request, { contact_id: person.id, deal_id: deal.id, type: "call" });
  await make.activity(request, { deal_id: deal.id });

  await page.goto("/deals");
  await search(page, deal.name);
  await row(page, deal.name).hover();
  await page.getByRole("button", { name: `Delete ${deal.name}` }).click();
  const dialog = page.getByRole("alertdialog", { name: `Delete ${deal.name}?` });
  await expect(dialog).toContainText("1 activity linked only to this deal, stage changes included, will be deleted.");
  await expect(dialog).toContainText("1 activity also linked to a contact will stay on that contact.");
  await dialog.getByRole("button", { name: "Delete" }).click();
  await toast(page, "Deal deleted");

  await page.goto(`/contacts/${person.id}`);
  await expect(page.getByRole("list", { name: "Timeline" })).toContainText(shared.description);
});

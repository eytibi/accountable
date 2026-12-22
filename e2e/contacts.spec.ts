import { test, expect, make, row, search, toast, uniqueName } from "./fixtures";

async function chipCount(page: import("@playwright/test").Page, name: string) {
  const text = await page.getByRole("group", { name: "Filter by status" }).getByRole("button", { name: new RegExp(`^${name}`) }).locator(".count").textContent();
  return Number(text);
}

test("add a lead and a customer, filter by status, edit and keep", async ({ page }) => {
  const last = uniqueName("Lindgren").replace(/\s/g, "");
  await page.goto("/contacts");
  const leads = await chipCount(page, "Lead");
  const customers = await chipCount(page, "Customer");
  const all = await chipCount(page, "All");

  for (const [first, status] of [
    ["Lena", "lead"],
    ["Carl", "customer"],
  ] as const) {
    await page.getByRole("button", { name: "Add contact" }).click();
    const panel = page.getByRole("dialog", { name: "Add contact" });
    await panel.getByLabel("First name").fill(first);
    await panel.getByLabel("Last name").fill(last);
    await panel.getByLabel("Email").fill("lena@");
    await panel.getByLabel("Phone").focus();
    await expect(panel.getByText("Enter a valid email address")).toBeVisible();
    await panel.getByLabel("Email").fill(`${first.toLowerCase()}@example.com`);
    await panel.getByLabel("Status").selectOption(status);
    await panel.getByLabel("Organization").selectOption({ index: 1 });
    await panel.getByRole("button", { name: "Save" }).click();
    await toast(page, "Contact saved");
    await expect(panel).toBeHidden();
  }

  await expect.poll(() => chipCount(page, "All")).toBe(all + 2);
  expect(await chipCount(page, "Lead")).toBe(leads + 1);
  expect(await chipCount(page, "Customer")).toBe(customers + 1);

  await search(page, last);
  await expect(page.getByRole("table").getByRole("row")).toHaveCount(3);
  const filters = page.getByRole("group", { name: "Filter by status" });
  await filters.getByRole("button", { name: /^Customer/ }).click();
  await expect(page.getByRole("table").getByRole("row")).toHaveCount(2);
  await expect(row(page, `Carl ${last}`)).toBeVisible();
  await filters.getByRole("button", { name: /^Qualified/ }).click();
  await expect(page.getByText("Nothing matches")).toBeVisible();
  await page.getByRole("button", { name: "Clear search and filter" }).click();
  await expect(filters.getByRole("button", { name: /^All/ })).toHaveAttribute("aria-pressed", "true");

  // Each filter shows only its status, and the count matches its chip.
  for (const status of ["Lead", "Qualified", "Customer"]) {
    await filters.getByRole("button", { name: new RegExp(`^${status}`) }).click();
    const rows = page.getByRole("table").locator("tbody tr");
    await expect(rows).toHaveCount(await chipCount(page, status));
    await expect(rows.locator(".tag").filter({ hasNotText: status })).toHaveCount(0);
  }
  await filters.getByRole("button", { name: /^All/ }).click();

  // Edit and refresh.
  await search(page, `Lena ${last}`);
  await row(page, `Lena ${last}`).hover();
  await page.getByRole("button", { name: `Edit Lena ${last}` }).click();
  const edit = page.getByRole("dialog", { name: "Edit contact" });
  await edit.getByLabel("Status").selectOption("qualified");
  await edit.getByLabel("Job title").fill("Buyer");
  await edit.getByRole("button", { name: "Save" }).click();
  await toast(page, "Contact saved");
  await page.reload();
  await search(page, `Lena ${last}`);
  await expect(row(page, `Lena ${last}`)).toContainText("Qualified");
  await expect(row(page, `Lena ${last}`)).toContainText("Buyer");
});

test("deleting a deal's main contact keeps the deal", async ({ page, request }) => {
  const org = await make.org(request);
  const person = await make.contact(request, { organization_id: org.id });
  const deal = await make.deal(request, { organization_id: org.id, main_contact_id: person.id });
  await make.activity(request, { contact_id: person.id });

  await page.goto("/contacts");
  await search(page, person.name);
  await row(page, person.name).hover();
  await page.getByRole("button", { name: `Delete ${person.name}` }).click();
  const dialog = page.getByRole("alertdialog", { name: `Delete ${person.name}?` });
  await expect(dialog).toContainText("Their 1 deal will be kept, with no main contact.");
  await expect(dialog).toContainText("1 activity linked only to them will be deleted.");
  await dialog.getByRole("button", { name: "Delete" }).click();
  await toast(page, "Contact deleted");

  await page.goto(`/deals/${deal.id}`);
  await expect(page.getByRole("heading", { level: 1, name: deal.name })).toBeVisible();
  await expect(page.getByText("No main contact")).toBeVisible();
});

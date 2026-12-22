import { test, expect, make, row, search, toast, uniqueName } from "./fixtures";

test("add, find, sort, edit and keep an organization", async ({ page }) => {
  const name = uniqueName("Harbour Supplies");
  await page.goto("/organizations");
  await page.getByRole("button", { name: "Add organization" }).click();
  const panel = page.getByRole("dialog", { name: "Add organization" });
  await panel.getByLabel("Name").fill(name);
  await panel.getByLabel("Website").fill("not a site");
  await panel.getByLabel("Industry").focus();
  await expect(panel.getByText("Enter a website such as example.com")).toBeVisible();
  await panel.getByLabel("Website").fill("harbour.example.com");
  await panel.getByLabel("Industry").selectOption("Logistics");
  await panel.getByRole("button", { name: "Save" }).click();
  await toast(page, "Organization saved");
  await expect(panel).toBeHidden();

  await search(page, name.toUpperCase());
  await expect(page.getByRole("table").getByRole("row")).toHaveCount(2);
  await expect(row(page, name)).toContainText("harbour.example.com");
  await expect(row(page, name)).toContainText("Logistics");

  // Sort by a column both ways, then back to the default order.
  await search(page, "");
  const table = page.getByRole("table", { name: "Organizations" });
  const contactsHeading = table.getByRole("columnheader", { name: "Contacts" });
  await contactsHeading.getByRole("button").click();
  await expect(contactsHeading).toHaveAttribute("aria-sort", "ascending");
  const counts = async () => (await table.locator("tbody tr td:nth-child(4)").allTextContents()).map(Number);
  const up = await counts();
  expect(up).toEqual([...up].sort((a, b) => a - b));
  await contactsHeading.getByRole("button").click();
  await expect(contactsHeading).toHaveAttribute("aria-sort", "descending");
  const down = await counts();
  expect(down).toEqual([...down].sort((a, b) => b - a));
  await contactsHeading.getByRole("button").click();
  await expect(contactsHeading).not.toHaveAttribute("aria-sort");
  const names = await table.locator("tbody tr td:first-child").allTextContents();
  expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b, "en", { sensitivity: "base", numeric: true })));

  // Edit, refresh, and find the change.
  await search(page, name);
  await row(page, name).hover();
  await page.getByRole("button", { name: `Edit ${name}` }).click();
  const edit = page.getByRole("dialog", { name: "Edit organization" });
  await expect(edit.getByLabel("Name")).toHaveValue(name);
  await edit.getByLabel("Industry").selectOption("Retail");
  await edit.getByLabel("Notes").fill("Prefers email.");
  await edit.getByRole("button", { name: "Save" }).click();
  await toast(page, "Organization saved");
  await page.reload();
  await search(page, name);
  await expect(row(page, name)).toContainText("Retail");
});

test("deleting an organization keeps its contacts and deals, unlinked", async ({ page, request }) => {
  const org = await make.org(request);
  const people = [await make.contact(request, { organization_id: org.id }), await make.contact(request, { organization_id: org.id })];
  const deal = await make.deal(request, { organization_id: org.id });

  await page.goto("/organizations");
  await search(page, org.name);
  await row(page, org.name).hover();
  await page.getByRole("button", { name: `Delete ${org.name}` }).click();
  const dialog = page.getByRole("alertdialog", { name: `Delete ${org.name}?` });
  await expect(dialog).toContainText("Its 2 contacts and 1 deal will be kept, with no organization.");
  await dialog.getByRole("button", { name: "Delete" }).click();
  await toast(page, "Organization deleted");
  await expect(page.getByText(`Nothing matches “${org.name}”.`)).toBeVisible();

  await page.goto("/contacts");
  for (const person of people) {
    await search(page, person.name);
    await expect(row(page, person.name)).toBeVisible();
    await expect(row(page, person.name).locator("td").nth(2)).toHaveText("—");
  }
  await page.goto(`/deals/${deal.id}`);
  await expect(page.getByRole("heading", { level: 1, name: deal.name })).toBeVisible();
  await expect(page.getByText("No organization").first()).toBeVisible();
});

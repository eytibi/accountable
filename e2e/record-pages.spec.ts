import { test, expect, isoDay, make, money, row, search } from "./fixtures";

test("each record page shows the records it's linked to, and the links work", async ({ page, request }) => {
  const org = await make.org(request, { industry: "Finance", website: "ledger.example.com" });
  const person = await make.contact(request, { organization_id: org.id, job_title: "CFO", status: "qualified" });
  const deal = await make.deal(request, { organization_id: org.id, main_contact_id: person.id, stage: "negotiation", value: 64_000, close_date: isoDay(20) });

  // Organization page, opened from its table row.
  await page.goto("/organizations");
  await search(page, org.name);
  await row(page, org.name).click();
  await expect(page.getByRole("heading", { level: 1, name: org.name })).toBeVisible();
  const contacts = page.getByRole("region", { name: /Contacts/ });
  const deals = page.getByRole("region", { name: /Deals/ });
  await expect(contacts.getByRole("link", { name: person.name })).toBeVisible();
  await expect(deals.getByRole("link", { name: deal.name })).toBeVisible();
  await expect(page.getByRole("link", { name: "ledger.example.com" })).toBeVisible();

  // Contact page.
  await contacts.getByRole("link", { name: person.name }).click();
  await expect(page.getByRole("heading", { level: 1, name: person.name })).toBeVisible();
  await expect(page.getByRole("region", { name: "Details" }).getByRole("link", { name: org.name })).toBeVisible();
  await expect(page.getByRole("region", { name: /Deals/ }).getByRole("link", { name: deal.name })).toBeVisible();

  // Deal page.
  await page.getByRole("region", { name: /Deals/ }).getByRole("link", { name: deal.name }).click();
  await expect(page.getByRole("heading", { level: 1, name: deal.name })).toBeVisible();
  await expect(page.getByTestId("deal-value")).toHaveText("$64,000");
  await expect(page.getByTestId("deal-probability")).toHaveText("70%");
  await expect(page.getByTestId("deal-expected")).toHaveText(money(64_000 * 0.7));
  const details = page.getByRole("region", { name: "Details" });
  await details.getByRole("link", { name: person.name }).click();
  await expect(page.getByRole("heading", { level: 1, name: person.name })).toBeVisible();
  await page.goBack();
  await details.getByRole("link", { name: org.name }).click();
  await expect(page.getByRole("heading", { level: 1, name: org.name })).toBeVisible();

  // Back links.
  await page.getByRole("link", { name: "Organizations" }).first().click();
  await expect(page.getByRole("heading", { level: 1, name: "Organizations" })).toBeVisible();
});

test("adding from an organization page fills in the organization", async ({ page, request }) => {
  const org = await make.org(request);
  await page.goto(`/organizations/${org.id}`);
  await page.getByRole("button", { name: "Add contact" }).click();
  const panel = page.getByRole("dialog", { name: "Add contact" });
  await expect(panel.getByLabel("Organization")).toHaveValue(String(org.id));
  await panel.getByLabel("First name").fill("Nia");
  await panel.getByLabel("Last name").fill("Okoro");
  await panel.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("region", { name: /Contacts/ }).getByRole("link", { name: "Nia Okoro" })).toBeVisible();

  await page.getByRole("button", { name: "Add deal" }).click();
  const dealPanel = page.getByRole("dialog", { name: "Add deal" });
  await expect(dealPanel.getByLabel("Organization")).toHaveValue(String(org.id));
});

import { test, expect, isoDay, make, shownDate, shownShortDay, toast, uniqueName } from "./fixtures";

test("a call with a follow-up shows at the top of both timelines", async ({ page, request }) => {
  const org = await make.org(request);
  const person = await make.contact(request, { organization_id: org.id });
  const deal = await make.deal(request, { organization_id: org.id, main_contact_id: person.id });
  // An older activity, so "newest first" is visible.
  await make.activity(request, { contact_id: person.id, deal_id: deal.id, occurred_at: `${isoDay(-5)}T09:00:00` });
  const description = uniqueName("Call about fleet terms");

  await page.goto(`/contacts/${person.id}`);
  await page.getByRole("button", { name: "Log activity" }).click();
  const panel = page.getByRole("dialog", { name: "Log activity" });
  await panel.getByLabel("Call").check();
  await panel.getByLabel("Description").fill(description);
  await panel.getByLabel(/Follow-up date/).fill(isoDay(1));
  await panel.getByLabel(/Deal/).selectOption(String(deal.id));
  await panel.getByRole("button", { name: "Log activity" }).click();
  await toast(page, "Activity logged");

  const timeline = page.getByRole("list", { name: "Timeline" });
  const first = timeline.getByRole("listitem").first();
  await expect(first).toContainText(description);
  await expect(first).toContainText("tomorrow");
  await expect(first).toContainText(shownDate(isoDay(1)));
  await expect(first.getByRole("link", { name: deal.name })).toBeVisible();

  await first.getByRole("link", { name: deal.name }).click();
  await expect(page.getByRole("heading", { level: 1, name: deal.name })).toBeVisible();
  const dealFirst = page.getByRole("list", { name: "Timeline" }).getByRole("listitem").first();
  await expect(dealFirst).toContainText(description);
  await expect(dealFirst.getByRole("link", { name: person.name })).toBeVisible();

  // On the dashboard it's under "Next 7 days"; mark it done there and it goes.
  await page.getByRole("link", { name: "Dashboard" }).click();
  const upcoming = page.getByRole("region", { name: /Next 7 days/ });
  const task = upcoming.getByRole("listitem").filter({ hasText: description });
  await expect(task).toContainText(shownShortDay(isoDay(1)));
  await task.getByRole("checkbox", { name: `Mark done: ${description}` }).check();
  await expect(task).toHaveCount(0);
  await toast(page, "Follow-up marked done");
  await page.reload();
  await expect(page.getByRole("region", { name: /Next 7 days/ })).toBeVisible();
  await expect(page.getByRole("region", { name: /Next 7 days/ }).getByText(description)).toHaveCount(0);

  // And the deal's timeline shows it done.
  await page.goto(`/deals/${deal.id}`);
  await expect(page.getByRole("list", { name: "Timeline" }).getByRole("listitem").first()).toContainText("Done");
});

test("mark a follow-up done from a timeline", async ({ page, request }) => {
  const person = await make.contact(request);
  const description = uniqueName("Send the proposal");
  await make.activity(request, { contact_id: person.id, description, follow_up_date: isoDay(3) });
  await page.goto(`/contacts/${person.id}`);
  const entry = page.getByRole("list", { name: "Timeline" }).getByRole("listitem").filter({ hasText: description });
  await entry.getByLabel("Mark done").check();
  await toast(page, "Follow-up marked done");
  await expect(entry).toContainText("Done");
  await page.reload();
  await expect(page.getByRole("list", { name: "Timeline" }).getByRole("listitem").filter({ hasText: description })).toContainText("Done");
});

test("edit and delete a note; system entries can't be changed", async ({ page, request }) => {
  const org = await make.org(request);
  const deal = await make.deal(request, { organization_id: org.id, stage: "qualified" });
  const note = uniqueName("Budget confirmed");
  await page.goto(`/deals/${deal.id}`);

  await page.getByRole("button", { name: "Log activity" }).click();
  const panel = page.getByRole("dialog", { name: "Log activity" });
  await panel.getByLabel("Note").check();
  await panel.getByLabel("Description").fill(note);
  await panel.getByLabel(/Contact/).selectOption("");
  await panel.getByRole("button", { name: "Log activity" }).click();
  await toast(page, "Activity logged");

  const timeline = page.getByRole("list", { name: "Timeline" });
  await page.getByRole("button", { name: `Edit note: ${note}` }).click();
  const edit = page.getByRole("dialog", { name: "Edit activity" });
  await expect(edit.getByLabel("Description")).toHaveValue(note);
  await edit.getByLabel("Description").fill(`${note}, signed off`);
  await edit.getByRole("button", { name: "Save" }).click();
  await toast(page, "Activity saved");
  await expect(timeline).toContainText(`${note}, signed off`);

  await page.getByRole("button", { name: `Delete note: ${note}, signed off` }).click();
  const dialog = page.getByRole("alertdialog", { name: "Delete this note?" });
  await dialog.getByRole("button", { name: "Delete" }).click();
  await toast(page, "Activity deleted");
  await expect(timeline).toHaveCount(0);

  // A change of stage adds its own entry, which has no edit or delete.
  await page.getByRole("group", { name: "Change stage" }).getByRole("button", { name: "Proposal" }).click();
  await toast(page, "Moved to Proposal");
  const entry = page.getByRole("list", { name: "Timeline" }).getByRole("listitem").first();
  await expect(entry).toContainText("Moved from Qualified to Proposal");
  await expect(entry.getByRole("button")).toHaveCount(0);
  await expect(page.getByTestId("deal-probability")).toHaveText("45%");

  // The dashboard's recent activity has it too.
  await page.getByRole("link", { name: "Dashboard" }).click();
  const recent = page.getByRole("region", { name: "Recent activity" });
  const item = recent.getByRole("listitem").filter({ hasText: "Moved from Qualified to Proposal" }).first();
  await expect(item).toBeVisible();
  await expect(item.getByRole("link", { name: deal.name })).toBeVisible();
});

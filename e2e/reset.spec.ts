import { test, expect, make, search } from "./fixtures";
import { reseed } from "./global-setup";

test("running the seed brings the sample data back", async ({ page, request }) => {
  const org = await make.org(request);
  await page.goto("/organizations");
  await search(page, org.name);
  await expect(page.locator(`tr[data-row-name="${org.name}"]`)).toBeVisible();

  reseed();

  await page.reload();
  await search(page, org.name);
  await expect(page.getByText(`Nothing matches “${org.name}”.`)).toBeVisible();
  await page.getByRole("button", { name: "Clear search" }).click();
  await expect(page.locator('tr[data-row-name="Northwind Traders"]')).toBeVisible();
  await expect(page.locator("tbody tr")).toHaveCount(15);
});

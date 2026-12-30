import { screen, waitFor, within } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { makeContact, makeDeal, makeOrganization, renderApp, stubApi } from "../../test-utils";

afterEach(() => vi.unstubAllGlobals());

const acme = { id: 1, name: "Acme" };
const ada = { id: 10, name: "Ada Lovelace" };
const renewal = makeDeal({
  organization: acme,
  main_contact: ada,
  stage: "proposal",
  value: 48500,
  probability: 45,
  expected_revenue: 21825,
  close_date: "2099-01-20",
});
const audit = makeDeal({ id: 101, name: "Audit", stage: "new", value: 900, close_date: "2020-03-05", late: true });
const rollout = makeDeal({
  id: 102,
  name: "Rollout",
  stage: "won",
  value: 7000,
  close_date: "2099-06-01",
  open: false,
});

const lists = {
  "GET /deals": [renewal, audit, rollout],
  "GET /organizations": [makeOrganization()],
  "GET /contacts": [makeContact({ organization: acme })],
};

const rowNames = () =>
  screen
    .getAllByRole("row")
    .slice(1)
    .map((row) => within(row).getByRole("link").textContent);

test("lists the deals by close date, with their figures and a late tag", async () => {
  stubApi(lists);
  renderApp("/deals");
  await screen.findByRole("table", { name: "Deals" });
  expect(rowNames()).toEqual(["Audit", "Renewal", "Rollout"]);

  const cells = within(screen.getByRole("row", { name: /Renewal/ })).getAllByRole("cell");
  expect(cells.slice(0, 8).map((cell) => cell.textContent)).toEqual([
    "Renewal",
    "Acme",
    "Ada Lovelace",
    "Proposal",
    "$48,500",
    "45%",
    "$21,825",
    "20 Jan 2099",
  ]);
  expect(within(screen.getByRole("row", { name: /Audit/ })).getByText("Late")).toBeInTheDocument();
  expect(screen.getAllByText("Late")).toHaveLength(1);
});

test("search finds a stage by name, but not values or close dates", async () => {
  stubApi(lists);
  const { user } = renderApp("/deals");
  const search = await screen.findByRole("searchbox", { name: "Search deals" });
  await user.type(search, "propos");
  expect(rowNames()).toEqual(["Renewal"]);
  for (const unsearched of ["48500", "2099"]) {
    await user.clear(search);
    await user.type(search, unsearched);
    expect(screen.getByText(`Nothing matches “${unsearched}”.`)).toBeInTheDocument();
  }
});

test("stages sort in pipeline order", async () => {
  stubApi(lists);
  const { user } = renderApp("/deals");
  await user.click(await screen.findByRole("button", { name: "Stage" }));
  expect(rowNames()).toEqual(["Audit", "Renewal", "Rollout"]);
  await user.click(screen.getByRole("button", { name: "Stage" }));
  expect(rowNames()).toEqual(["Rollout", "Renewal", "Audit"]);
});

test("clicking anywhere on a row opens the deal", async () => {
  stubApi({ ...lists, "GET /deals/100": renewal, "GET /deals/100/timeline": [] });
  const { user, router } = renderApp("/deals");
  await user.click(await screen.findByRole("cell", { name: "$48,500" }));
  expect(await screen.findByRole("heading", { level: 1, name: "Renewal" })).toBeInTheDocument();
  expect(router.state.location.pathname).toBe("/deals/100");
});

test("adding a deal sends it, confirms and shows it in the table", async () => {
  const deals = [renewal];
  const requests = stubApi({
    ...lists,
    "GET /deals": () => Response.json(deals),
    "POST /deals": () => {
      deals.push(makeDeal({ id: 103, name: "Pilot" }));
      return Response.json(deals.at(-1), { status: 201 });
    },
  });
  const { user } = renderApp("/deals");
  await user.click(await screen.findByRole("button", { name: "Add deal" }));
  const form = screen.getByRole("dialog", { name: "Add deal" });
  await user.type(within(form).getByLabelText("Name"), " Pilot ");
  await user.selectOptions(within(form).getByLabelText("Organization"), "Acme");
  await user.selectOptions(within(form).getByLabelText(/Main contact/), "Ada Lovelace");
  await user.selectOptions(within(form).getByLabelText("Stage"), "Qualified");
  await user.type(within(form).getByLabelText("Value (USD)"), "$12,000");
  await user.type(within(form).getByLabelText("Close date"), "2099-02-01");
  await user.click(within(form).getByRole("button", { name: "Save" }));

  expect(await screen.findByText("Deal saved")).toBeInTheDocument();
  expect(requests.find((r) => r.method === "POST")?.body).toEqual({
    name: "Pilot",
    organization_id: 1,
    main_contact_id: 10,
    stage: "qualified",
    value: 12000,
    probability: 20,
    close_date: "2099-02-01",
  });
  await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  expect(screen.getByRole("link", { name: "Pilot" })).toBeInTheDocument();
});

test("Edit opens the form filled in, and Cancel returns to the button without saving", async () => {
  const requests = stubApi(lists);
  const { user } = renderApp("/deals");
  await user.click(await screen.findByRole("button", { name: "Edit Renewal" }));
  expect(screen.getByRole("dialog", { name: "Edit deal" })).toHaveAccessibleDescription(
    "Change the details of Renewal.",
  );
  expect(screen.getByLabelText("Name")).toHaveValue("Renewal");
  expect(screen.getByLabelText("Value (USD)")).toHaveValue("48500");
  expect(screen.getByLabelText("Close date")).toHaveValue("2099-01-20");
  await user.click(screen.getByRole("button", { name: "Cancel" }));
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Edit Renewal" })).toHaveFocus();
  expect(requests.every((r) => r.method === "GET")).toBe(true);
});

test("deleting a deal says what goes with it, then removes it", async () => {
  let deals = [renewal, audit];
  stubApi({
    ...lists,
    "GET /deals": () => Response.json(deals),
    "GET /deals/100/delete-impact": { name: "Renewal", activities_deleted: 3, activities_kept: 1 },
    "DELETE /deals/100": () => {
      deals = [audit];
      return new Response(null, { status: 204 });
    },
  });
  const { user } = renderApp("/deals");
  await user.click(await screen.findByRole("button", { name: "Delete Renewal" }));
  const dialog = screen.getByRole("alertdialog", { name: "Delete Renewal?" });
  expect(
    await within(dialog).findByText("3 activities linked only to this deal, stage changes included, will be deleted."),
  ).toBeInTheDocument();
  expect(
    within(dialog).getByText("1 activity also linked to a contact will stay on that contact."),
  ).toBeInTheDocument();
  await user.click(within(dialog).getByRole("button", { name: "Delete" }));
  expect(await screen.findByText("Deal deleted")).toBeInTheDocument();
  await waitFor(() => expect(rowNames()).toEqual(["Audit"]));
});

test("a failed delete says why and keeps the deal", async () => {
  stubApi({
    ...lists,
    "GET /deals/100/delete-impact": { name: "Renewal", activities_deleted: 0, activities_kept: 0 },
    "DELETE /deals/100": () => Response.json({ detail: "The database is busy" }, { status: 503 }),
  });
  const { user } = renderApp("/deals");
  await user.click(await screen.findByRole("button", { name: "Delete Renewal" }));
  expect(await screen.findByText("Nothing else is linked to it.")).toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "Delete" }));
  expect(await screen.findByText("The database is busy")).toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "Cancel" }));
  expect(rowNames()).toContain("Renewal");
});

test("a failed load says why, and Try again loads the deals", async () => {
  let down = true;
  stubApi({
    "GET /deals": () => (down ? Response.json({ detail: "The database is busy" }, { status: 503 }) : Response.json([])),
  });
  const { user } = renderApp("/deals");
  expect(screen.getByText("Loading…")).toBeInTheDocument();
  expect(await screen.findByRole("alert")).toHaveTextContent("The database is busy");
  down = false;
  await user.click(screen.getByRole("button", { name: "Try again" }));
  expect(await screen.findByText("No deals yet. Add the first one.")).toBeInTheDocument();
});

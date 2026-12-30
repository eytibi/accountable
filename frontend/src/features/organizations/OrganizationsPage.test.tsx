import { screen, waitFor, within } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { makeOrganization, renderApp, stubApi } from "../../test-utils";

afterEach(() => vi.unstubAllGlobals());

const acme = makeOrganization({
  website: "https://acme.com/",
  industry: "Retail",
  notes: "Key account",
  contact_count: 4,
  open_deal_count: 3,
  open_value: 48500,
});
const globex = makeOrganization({ id: 2, name: "Globex" });

const rowNames = () =>
  screen
    .getAllByRole("row")
    .slice(1)
    .map((row) => within(row).getAllByRole("link")[0].textContent);

test("lists the organizations by name, with their figures", async () => {
  stubApi({ "GET /organizations": [globex, acme] });
  renderApp("/organizations");
  await screen.findByRole("table", { name: "Organizations" });
  expect(rowNames()).toEqual(["Acme", "Globex"]);
  const cells = within(screen.getByRole("row", { name: /Acme/ })).getAllByRole("cell");
  expect(cells.slice(0, 6).map((cell) => cell.textContent)).toEqual([
    "Acme",
    "Retail",
    "acme.com",
    "4",
    "3",
    "$48,500",
  ]);
});

test("the website opens in a new tab, without leaving the table", async () => {
  stubApi({ "GET /organizations": [acme] });
  const { user, router } = renderApp("/organizations");
  const website = await screen.findByRole("link", { name: "acme.com" });
  expect(website).toHaveAttribute("href", "https://acme.com/");
  expect(website).toHaveAttribute("target", "_blank");
  await user.click(website);
  expect(router.state.location.pathname).toBe("/organizations");
});

test("clicking a row opens the organization", async () => {
  stubApi({ "GET /organizations": [acme], "GET /organizations/1": { ...acme, contacts: [], deals: [] } });
  const { user, router } = renderApp("/organizations");
  await user.click(await screen.findByRole("cell", { name: "Retail" }));
  expect(await screen.findByRole("heading", { level: 1, name: "Acme" })).toBeInTheDocument();
  expect(router.state.location.pathname).toBe("/organizations/1");
});

test("adding an organization sends it, confirms and shows it", async () => {
  const organizations = [acme];
  const requests = stubApi({
    "GET /organizations": () => Response.json(organizations),
    "POST /organizations": () => {
      organizations.push(makeOrganization({ id: 3, name: "Initech" }));
      return Response.json(organizations.at(-1), { status: 201 });
    },
  });
  const { user } = renderApp("/organizations");
  await user.click(await screen.findByRole("button", { name: "Add organization" }));
  await user.type(screen.getByLabelText("Name"), " Initech ");
  await user.type(screen.getByLabelText(/Website/), "initech.com");
  await user.selectOptions(screen.getByLabelText(/Industry/), "Software");
  await user.click(screen.getByRole("button", { name: "Save" }));
  expect(await screen.findByText("Organization saved")).toBeInTheDocument();
  expect(requests.find((r) => r.method === "POST")?.body).toEqual({
    name: "Initech",
    website: "initech.com",
    industry: "Software",
    notes: null,
  });
  await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  expect(rowNames()).toEqual(["Acme", "Initech"]);
});

test("bad input shows under its fields and isn't sent", async () => {
  const requests = stubApi({ "GET /organizations": [] });
  const { user } = renderApp("/organizations");
  await user.click(await screen.findByRole("button", { name: "Add organization" }));
  await user.type(screen.getByLabelText(/Website/), "not a site");
  await user.click(screen.getByRole("button", { name: "Save" }));
  expect(await screen.findByText("Enter a name")).toBeInTheDocument();
  expect(screen.getByLabelText(/Website/)).toHaveAccessibleDescription("Enter a website such as example.com");
  expect(requests.every((r) => r.method === "GET")).toBe(true);
});

test("editing keeps the form open on a server error, under its field or as a toast", async () => {
  const refusals = [
    Response.json({ detail: "Check the fields", errors: { name: "That name is too long" } }, { status: 422 }),
    Response.json({ detail: "The database is busy" }, { status: 503 }),
  ];
  const requests = stubApi({ "GET /organizations": [acme], "PATCH /organizations/1": () => refusals.shift()! });
  const { user } = renderApp("/organizations");
  await user.click(await screen.findByRole("button", { name: "Edit Acme" }));
  expect(screen.getByLabelText(/Industry/)).toHaveValue("Retail");
  expect(screen.getByLabelText(/Notes/)).toHaveValue("Key account");
  await user.click(screen.getByRole("button", { name: "Save" }));
  await waitFor(() => expect(screen.getByLabelText("Name")).toHaveAccessibleDescription("That name is too long"));

  await user.type(screen.getByLabelText("Name"), " Inc");
  await user.click(screen.getByRole("button", { name: "Save" }));
  expect(await screen.findByText("The database is busy")).toBeInTheDocument();
  expect(screen.getByLabelText("Name")).toHaveValue("Acme Inc");
  expect(requests.filter((r) => r.method === "PATCH").at(-1)?.body).toEqual({
    name: "Acme Inc",
    website: "https://acme.com/",
    industry: "Retail",
    notes: "Key account",
  });
});

test("deleting says what happens to the linked records; a refusal keeps the organization", async () => {
  let organizations = [acme, globex];
  let busy = true;
  stubApi({
    "GET /organizations": () => Response.json(organizations),
    "GET /organizations/1/delete-impact": { name: "Acme", contacts: 4, deals: 3 },
    "DELETE /organizations/1": () => {
      if (busy) return Response.json({ detail: "The database is busy" }, { status: 503 });
      organizations = [globex];
      return new Response(null, { status: 204 });
    },
  });
  const { user } = renderApp("/organizations");
  await user.click(await screen.findByRole("button", { name: "Delete Acme" }));
  const dialog = screen.getByRole("alertdialog", { name: "Delete Acme?" });
  await within(dialog).findByText("Its 4 contacts and 3 deals will be kept, with no organization.");
  await user.click(within(dialog).getByRole("button", { name: "Delete" }));
  expect(await screen.findByText("The database is busy")).toBeInTheDocument();
  expect(dialog).toBeInTheDocument();

  busy = false;
  await user.click(within(dialog).getByRole("button", { name: "Delete" }));
  expect(await screen.findByText("Organization deleted")).toBeInTheDocument();
  await waitFor(() => expect(rowNames()).toEqual(["Globex"]));
});

test("Cancel closes the delete dialog and returns to the button", async () => {
  const requests = stubApi({ "GET /organizations": [acme] });
  const { user } = renderApp("/organizations");
  await user.click(await screen.findByRole("button", { name: "Delete Acme" }));
  await user.click(screen.getByRole("button", { name: "Cancel" }));
  expect(screen.getByRole("button", { name: "Delete Acme" })).toHaveFocus();
  expect(requests.every((r) => r.method === "GET")).toBe(true);
});

test("a failed load says why, and Try again loads the organizations", async () => {
  let down = true;
  stubApi({
    "GET /organizations": () =>
      down ? Response.json({ detail: "The database is busy" }, { status: 503 }) : Response.json([]),
  });
  const { user } = renderApp("/organizations");
  expect(await screen.findByRole("alert")).toHaveTextContent("The database is busy");
  down = false;
  await user.click(screen.getByRole("button", { name: "Try again" }));
  expect(await screen.findByText("No organizations yet. Add the first one.")).toBeInTheDocument();
});

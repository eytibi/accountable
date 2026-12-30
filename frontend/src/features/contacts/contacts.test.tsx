import { screen, waitFor, within } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { NETWORK_MESSAGE } from "../../api/client";
import { makeContact, makeDeal, makeOrganization, renderApp, stubApi, type ApiReply } from "../../test-utils";

const acme = { id: 1, name: "Acme" };
const ada = makeContact({
  email: "ada@acme.com",
  phone: "555 0100",
  job_title: "Engineer",
  status: "customer",
  organization: acme,
});
const bob = makeContact({ id: 11, first_name: "Bob", last_name: "Stone", name: "Bob Stone" });
const cy = makeContact({ id: 12, first_name: "Cy", last_name: "Young", name: "Cy Young", status: "qualified" });

afterEach(() => vi.unstubAllGlobals());

const organizations = [makeOrganization({ id: 2, name: "Globex" }), makeOrganization()];
const serverError = () => Response.json({ detail: "The database is busy" }, { status: 500 });

function openList(replies: Record<string, ApiReply> = {}) {
  const requests = stubApi({ "GET /contacts": [cy, bob, ada], "GET /organizations": organizations, ...replies });
  return { requests, ...renderApp("/contacts") };
}

function openAda(replies: Record<string, ApiReply> = {}) {
  const requests = stubApi({
    "GET /contacts/10": { ...ada, deals: [] },
    "GET /contacts/10/timeline": [],
    "GET /contacts": [ada, bob],
    "GET /organizations": organizations,
    "GET /deals": [],
    ...replies,
  });
  return { requests, ...renderApp("/contacts/10") };
}

/** The names in the table, top to bottom. */
const names = () =>
  within(screen.getByRole("table", { name: "Contacts" }))
    .getAllByRole("link")
    .map((link) => link.textContent);

test("the list shows each contact's details, ordered by name", async () => {
  openList();
  const row = await screen.findByRole("row", { name: /Ada Lovelace/ });
  for (const text of ["Customer", "Acme", "Engineer", "ada@acme.com", "555 0100"]) {
    expect(within(row).getByText(text)).toBeInTheDocument();
  }
  expect(within(screen.getByRole("row", { name: /Bob Stone/ })).getAllByText("—")).toHaveLength(4);
  expect(names()).toEqual(["Ada Lovelace", "Bob Stone", "Cy Young"]);
});

test("status sorts from lead to customer", async () => {
  const { user } = openList();
  await user.click(await screen.findByRole("button", { name: "Status" }));
  expect(names()).toEqual(["Bob Stone", "Cy Young", "Ada Lovelace"]);
});

test("search finds contacts by status and organization", async () => {
  const { user } = openList();
  const search = await screen.findByRole("searchbox", { name: "Search contacts" });
  await user.type(search, "qualif");
  expect(names()).toEqual(["Cy Young"]);
  await user.clear(search);
  await user.type(search, "acme");
  expect(names()).toEqual(["Ada Lovelace"]);
});

test("status chips show their counts and filter the list", async () => {
  const { user } = openList({ "GET /contacts": [ada, bob] });
  const chips = within(await screen.findByRole("group", { name: "Filter by status" }));
  expect(chips.getAllByRole("button").map((chip) => chip.textContent)).toEqual([
    "All2",
    "Lead1",
    "Qualified0",
    "Customer1",
  ]);
  await user.click(chips.getByRole("button", { name: /Lead/ }));
  expect(chips.getByRole("button", { name: /Lead/ })).toHaveAttribute("aria-pressed", "true");
  expect(names()).toEqual(["Bob Stone"]);

  await user.click(chips.getByRole("button", { name: /Qualified/ }));
  expect(screen.getByText("Nothing matches this filter.")).toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "Clear filter" }));
  expect(names()).toEqual(["Ada Lovelace", "Bob Stone"]);
});

test("an empty list invites the first contact", async () => {
  openList({ "GET /contacts": [] });
  expect(await screen.findByText("No contacts yet. Add the first one.")).toBeInTheDocument();
});

test.each(["/contacts", "/contacts/10"])("%s says it's loading", async (path) => {
  vi.stubGlobal("fetch", () => new Promise(() => {}));
  renderApp(path);
  expect(await screen.findByText("Loading…")).toBeInTheDocument();
});

test("a list that fails to load says why and can be tried again", async () => {
  let offline = true;
  const { user } = openList({
    "GET /contacts": () => {
      if (offline) throw new TypeError("Failed to fetch");
      return Response.json([ada]);
    },
  });
  expect(await screen.findByText(NETWORK_MESSAGE)).toBeInTheDocument();
  offline = false;
  await user.click(screen.getByRole("button", { name: "Try again" }));
  expect(await screen.findByRole("link", { name: "Ada Lovelace" })).toBeInTheDocument();
});

test("adding a contact sends the form and shows the new contact", async () => {
  let contacts = [ada];
  const { user, requests } = openList({
    "GET /contacts": () => Response.json(contacts),
    "POST /contacts": () => {
      contacts = [ada, bob];
      return Response.json(bob, { status: 201 });
    },
  });
  await user.click(await screen.findByRole("button", { name: "Add contact" }));
  const panel = within(screen.getByRole("dialog", { name: "Add contact" }));
  expect(panel.getByLabelText("Status")).toHaveDisplayValue("Lead");
  await user.type(panel.getByLabelText("First name"), " Bob ");
  await user.type(panel.getByLabelText("Last name"), "Stone");
  await user.type(panel.getByLabelText(/^Email/), "bob@globex.com");
  await panel.findByRole("option", { name: "Globex" });
  await user.selectOptions(panel.getByLabelText(/^Organization/), "Globex");
  await user.click(panel.getByRole("button", { name: "Save" }));

  expect(await screen.findByText("Contact saved")).toBeInTheDocument();
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  expect(names()).toEqual(["Ada Lovelace", "Bob Stone"]);
  expect(requests.find((r) => r.method === "POST")).toEqual({
    method: "POST",
    path: "/contacts",
    body: {
      first_name: "Bob",
      last_name: "Stone",
      email: "bob@globex.com",
      phone: null,
      job_title: null,
      organization_id: 2,
      status: "lead",
    },
  });
});

test("missing and invalid details are shown under their fields and nothing is sent", async () => {
  const { user, requests } = openList();
  await user.click(await screen.findByRole("button", { name: "Add contact" }));
  await user.type(screen.getByLabelText(/^Email/), "bob@");
  await user.click(screen.getByRole("button", { name: "Save" }));
  await waitFor(() => expect(screen.getByLabelText("First name")).toHaveAccessibleDescription("Enter a first name"));
  expect(screen.getByLabelText("Last name")).toHaveAccessibleDescription("Enter a last name");
  expect(screen.getByLabelText(/^Email/)).toHaveAccessibleDescription("Enter a valid email address");
  expect(requests.some((r) => r.method === "POST")).toBe(false);
});

test("editing from the list opens the form filled in; Cancel changes nothing", async () => {
  const { user, requests } = openList();
  await user.click(await screen.findByRole("button", { name: "Edit Ada Lovelace" }));
  const panel = within(screen.getByRole("dialog", { name: "Edit contact" }));
  await waitFor(() => expect(panel.getByLabelText(/^Organization/)).toHaveDisplayValue("Acme"));
  expect(panel.getByLabelText("First name")).toHaveValue("Ada");
  expect(panel.getByLabelText("Status")).toHaveDisplayValue("Customer");
  expect(panel.getByLabelText(/^Job title/)).toHaveValue("Engineer");
  expect(panel.getByLabelText(/^Phone/)).toHaveValue("555 0100");
  await user.click(panel.getByRole("button", { name: "Cancel" }));
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  expect(requests.every((r) => r.method === "GET")).toBe(true);
});

test("deleting from the list says what happens to linked records, then removes the contact", async () => {
  let contacts = [ada, bob];
  const { user } = openList({
    "GET /contacts": () => Response.json(contacts),
    "GET /contacts/10/delete-impact": { name: "Ada Lovelace", deals: 2, activities_deleted: 3, activities_kept: 1 },
    "DELETE /contacts/10": () => {
      contacts = [bob];
      return new Response(null, { status: 204 });
    },
  });
  await user.click(await screen.findByRole("button", { name: "Delete Ada Lovelace" }));
  const dialog = screen.getByRole("alertdialog", { name: "Delete Ada Lovelace?" });
  expect(await within(dialog).findByText("Their 2 deals will be kept, with no main contact.")).toBeInTheDocument();
  expect(dialog).toHaveTextContent("3 activities linked only to them will be deleted.");
  await user.click(within(dialog).getByRole("button", { name: "Delete" }));
  expect(await screen.findByText("Contact deleted")).toBeInTheDocument();
  expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  expect(names()).toEqual(["Bob Stone"]);
});

test("a contact's page shows their details and their deals", async () => {
  openAda({
    "GET /contacts/10": {
      ...ada,
      deals: [makeDeal({ value: 12000, stage: "proposal", late: true, close_date: "2026-12-01" })],
    },
  });
  expect(await screen.findByRole("heading", { level: 1, name: "Ada Lovelace" })).toBeInTheDocument();
  expect(screen.getByText("Engineer at Acme")).toBeInTheDocument();
  const details = within(screen.getByRole("region", { name: "Details" }));
  expect(details.getByRole("link", { name: "Acme" })).toHaveAttribute("href", "/organizations/1");
  expect(details.getByRole("link", { name: "ada@acme.com" })).toHaveAttribute("href", "mailto:ada@acme.com");
  expect(details.getByText("555 0100")).toBeInTheDocument();
  const deals = within(screen.getByRole("region", { name: "Deals (1)" }));
  expect(deals.getByRole("link", { name: "Renewal" })).toHaveAttribute("href", "/deals/100");
  for (const text of ["$12,000", "Proposal", "1 Dec 2026", "Late"]) {
    expect(deals.getByText(text)).toBeInTheDocument();
  }
});

test("a contact with only a name says what's missing", async () => {
  openAda({ "GET /contacts/10": { ...makeContact(), deals: [] } });
  expect(await screen.findByText("No organization")).toBeInTheDocument();
  expect(within(screen.getByRole("region", { name: "Details" })).getAllByText("—")).toHaveLength(3);
  expect(screen.getByText("Not the main contact on any deal.")).toBeInTheDocument();
  expect(await screen.findByText("No activities yet. Log the first call.")).toBeInTheDocument();
});

test("a contact that doesn't exist says so", async () => {
  openAda({ "GET /contacts/10": () => Response.json({ detail: "Contact not found" }, { status: 404 }) });
  expect(await screen.findByRole("alert")).toHaveTextContent("Contact not found");
});

test("a contact that fails to load can be tried again", async () => {
  let failing = true;
  const { user } = openAda({
    "GET /contacts/10": () => (failing ? serverError() : Response.json({ ...ada, deals: [] })),
  });
  expect(await screen.findByRole("alert")).toHaveTextContent("The database is busy");
  failing = false;
  await user.click(screen.getByRole("button", { name: "Try again" }));
  expect(await screen.findByRole("heading", { level: 1, name: "Ada Lovelace" })).toBeInTheDocument();
});

test("a timeline that fails to load can be tried again without losing the page", async () => {
  let failing = true;
  const { user } = openAda({ "GET /contacts/10/timeline": () => (failing ? serverError() : Response.json([])) });
  expect(await screen.findByRole("alert")).toHaveTextContent("The database is busy");
  expect(screen.getByRole("heading", { level: 1, name: "Ada Lovelace" })).toBeInTheDocument();
  failing = false;
  await user.click(screen.getByRole("button", { name: "Try again" }));
  expect(await screen.findByText("No activities yet. Log the first call.")).toBeInTheDocument();
});

test("editing from the page saves the change and shows it", async () => {
  let contact = { ...ada, deals: [] };
  const { user, requests } = openAda({
    "GET /contacts/10": () => Response.json(contact),
    "PATCH /contacts/10": () => {
      contact = { ...contact, job_title: "Director", organization: null };
      return Response.json(contact);
    },
  });
  await user.click(await screen.findByRole("button", { name: "Edit" }));
  const panel = within(screen.getByRole("dialog", { name: "Edit contact" }));
  await waitFor(() => expect(panel.getByLabelText(/^Organization/)).toHaveDisplayValue("Acme"));
  await user.selectOptions(panel.getByLabelText(/^Organization/), "No organization");
  await user.clear(panel.getByLabelText(/^Job title/));
  await user.type(panel.getByLabelText(/^Job title/), "Director");
  await user.click(panel.getByRole("button", { name: "Save" }));
  expect(await screen.findByText("Contact saved")).toBeInTheDocument();
  expect(screen.getByText("No organization")).toBeInTheDocument();
  expect(requests.find((r) => r.method === "PATCH")?.body).toEqual({
    first_name: "Ada",
    last_name: "Lovelace",
    email: "ada@acme.com",
    phone: "555 0100",
    job_title: "Director",
    organization_id: null,
    status: "customer",
  });
});

test("the server's field errors appear under their fields and the form stays open", async () => {
  const errors = {
    status: "Not a status",
    organization_id: "That organization doesn't exist",
    job_title: "Too long",
    phone: "Not a phone number",
  };
  const { user } = openAda({ "PATCH /contacts/10": () => Response.json({ errors }, { status: 422 }) });
  await user.click(await screen.findByRole("button", { name: "Edit" }));
  const panel = within(screen.getByRole("dialog"));
  await user.click(panel.getByRole("button", { name: "Save" }));
  await waitFor(() => expect(panel.getByLabelText("Status")).toHaveAccessibleDescription("Not a status"));
  expect(panel.getByLabelText(/^Organization/)).toHaveAccessibleDescription("That organization doesn't exist");
  expect(panel.getByLabelText(/^Job title/)).toHaveAccessibleDescription("Too long");
  expect(panel.getByLabelText(/^Phone/)).toHaveAccessibleDescription("Not a phone number");
});

test("a failed save says why and keeps what was typed", async () => {
  const { user } = openAda({ "PATCH /contacts/10": serverError });
  await user.click(await screen.findByRole("button", { name: "Edit" }));
  await user.type(screen.getByLabelText("Last name"), " King");
  await user.click(screen.getByRole("button", { name: "Save" }));
  expect(await screen.findByText("The database is busy")).toBeInTheDocument();
  expect(screen.getByLabelText("Last name")).toHaveValue("Lovelace King");
});

const nothingLinked = { name: "Ada Lovelace", deals: 0, activities_deleted: 0, activities_kept: 0 };

test("deleting from the page goes back to the list", async () => {
  const { user, router } = openAda({
    "GET /contacts/10/delete-impact": nothingLinked,
    "DELETE /contacts/10": () => new Response(null, { status: 204 }),
  });
  await user.click(await screen.findByRole("button", { name: "Delete" }));
  const dialog = within(screen.getByRole("alertdialog", { name: "Delete Ada Lovelace?" }));
  expect(await dialog.findByText("Nothing else is linked to them.")).toBeInTheDocument();
  await user.click(dialog.getByRole("button", { name: "Delete" }));
  expect(await screen.findByRole("heading", { level: 1, name: "Contacts" })).toBeInTheDocument();
  expect(router.state.location.pathname).toBe("/contacts");
  expect(screen.getByText("Contact deleted")).toBeInTheDocument();
});

test("a failed delete says why and stays on the page; Cancel closes the dialog", async () => {
  const { user, router } = openAda({
    "GET /contacts/10/delete-impact": nothingLinked,
    "DELETE /contacts/10": serverError,
  });
  await user.click(await screen.findByRole("button", { name: "Delete" }));
  const dialog = within(screen.getByRole("alertdialog"));
  await dialog.findByText("Nothing else is linked to them.");
  await user.click(dialog.getByRole("button", { name: "Delete" }));
  expect(await screen.findByText("The database is busy")).toBeInTheDocument();
  await user.click(dialog.getByRole("button", { name: "Cancel" }));
  expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  expect(router.state.location.pathname).toBe("/contacts/10");
});

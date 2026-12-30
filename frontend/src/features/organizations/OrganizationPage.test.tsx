import { screen, waitFor, within } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { makeContact, makeDeal, makeOrganization, renderApp, stubApi } from "../../test-utils";

afterEach(() => vi.unstubAllGlobals());

const ref = { id: 1, name: "Acme" };
const ada = makeContact({ organization: ref, job_title: "Head of IT", status: "customer" });
const ben = makeContact({ id: 11, name: "Ben Ode", organization: ref, email: "ben@acme.com" });
const cy = makeContact({ id: 12, name: "Cy Poe", organization: ref });
const renewal = makeDeal({ organization: ref, stage: "proposal", value: 48500, close_date: "2020-01-20", late: true });
const acme = {
  ...makeOrganization({ website: "http://www.acme.com/", industry: "Retail", notes: "Key account" }),
  contacts: [ada, ben, cy],
  deals: [renewal],
};
const empty = { ...makeOrganization(), contacts: [], deals: [] };

const page = {
  "GET /organizations/1": acme,
  "GET /organizations": [makeOrganization()],
  "GET /contacts": [ada, ben, cy],
};

const panel = (name: string) => screen.findByRole("region", { name });

test("shows the details, contacts and deals, with links", async () => {
  stubApi(page);
  renderApp("/organizations/1");
  const details = await panel("Details");
  expect(within(details).getByRole("link", { name: "www.acme.com" })).toHaveAttribute("href", "http://www.acme.com/");
  for (const text of ["Retail", "Key account", "1 Dec 2026"]) {
    expect(within(details).getByText(text)).toBeInTheDocument();
  }
  const contacts = await panel("Contacts (3)");
  expect(within(contacts).getByRole("link", { name: "Ada Lovelace" })).toHaveAttribute("href", "/contacts/10");
  for (const text of ["Head of IT", "Customer", "ben@acme.com"]) {
    expect(within(contacts).getByText(text)).toBeInTheDocument();
  }
  const deals = await panel("Deals (1)");
  expect(within(deals).getByRole("link", { name: "Renewal" })).toHaveAttribute("href", "/deals/100");
  for (const text of ["$48,500", "Proposal", "20 Jan 2020", "Late"]) {
    expect(within(deals).getByText(text)).toBeInTheDocument();
  }
});

test("an organization with nothing filled in says so", async () => {
  stubApi({ ...page, "GET /organizations/1": empty });
  renderApp("/organizations/1");
  expect(await screen.findByText("No industry")).toBeInTheDocument();
  expect(within(await panel("Contacts (0)")).getByText("No contacts here yet.")).toBeInTheDocument();
  expect(within(await panel("Deals (0)")).getByText("No deals here yet.")).toBeInTheDocument();
  expect(within(await panel("Details")).queryByRole("link")).not.toBeInTheDocument();
});

test("Add contact fills in the organization", async () => {
  const requests = stubApi({ ...page, "POST /contacts": () => Response.json(cy, { status: 201 }) });
  const { user } = renderApp("/organizations/1");
  await user.click(await screen.findByRole("button", { name: "Add contact" }));
  await user.type(screen.getByLabelText("First name"), "Dee");
  await user.type(screen.getByLabelText("Last name"), "Fox");
  await user.click(screen.getByRole("button", { name: "Save" }));
  expect(await screen.findByText("Contact saved")).toBeInTheDocument();
  expect(requests.find((r) => r.method === "POST")?.body).toMatchObject({ first_name: "Dee", organization_id: 1 });
  await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
});

test("Add deal fills in the organization and offers only its contacts", async () => {
  const elsewhere = makeContact({ id: 13, name: "Eve Roe", organization: { id: 2, name: "Globex" } });
  const requests = stubApi({
    ...page,
    "GET /contacts": [ada, elsewhere],
    "POST /deals": () => Response.json(renewal, { status: 201 }),
  });
  const { user } = renderApp("/organizations/1");
  await user.click(await screen.findByRole("button", { name: "Add deal" }));
  expect(await screen.findByRole("option", { name: "Ada Lovelace" })).toBeInTheDocument();
  expect(screen.queryByRole("option", { name: "Eve Roe" })).not.toBeInTheDocument();
  await user.type(screen.getByLabelText("Name"), "Pilot");
  await user.type(screen.getByLabelText("Value (USD)"), "500");
  await user.type(screen.getByLabelText("Close date"), "2099-02-01");
  await user.click(screen.getByRole("button", { name: "Save" }));
  expect(await screen.findByText("Deal saved")).toBeInTheDocument();
  expect(requests.find((r) => r.method === "POST")?.body).toMatchObject({
    name: "Pilot",
    organization_id: 1,
    probability: 5,
  });
  await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
});

test("editing the organization shows the change", async () => {
  let saved = acme;
  stubApi({
    ...page,
    "GET /organizations/1": () => Response.json(saved),
    "PATCH /organizations/1": () => {
      saved = { ...acme, name: "Acme Group" };
      return Response.json(saved);
    },
  });
  const { user } = renderApp("/organizations/1");
  await user.click(await screen.findByRole("button", { name: "Edit" }));
  await user.type(screen.getByLabelText("Name"), " Group");
  await user.click(screen.getByRole("button", { name: "Save" }));
  expect(await screen.findByRole("heading", { level: 1, name: "Acme Group" })).toBeInTheDocument();
});

test("deleting the organization goes back to the list", async () => {
  stubApi({
    ...page,
    "GET /organizations": [],
    "GET /organizations/1/delete-impact": { name: "Acme", contacts: 0, deals: 0 },
    "DELETE /organizations/1": () => new Response(null, { status: 204 }),
  });
  const { user, router } = renderApp("/organizations/1");
  await user.click(await screen.findByRole("button", { name: "Delete" }));
  await screen.findByText("It has no contacts or deals.");
  await user.click(screen.getByRole("button", { name: "Delete" }));
  expect(await screen.findByRole("heading", { level: 1, name: "Organizations" })).toBeInTheDocument();
  expect(router.state.location.pathname).toBe("/organizations");
  expect(screen.getByText("Organization deleted")).toBeInTheDocument();
});

test("an organization that doesn't exist says so, and can be tried again", async () => {
  let found = false;
  stubApi({
    "GET /organizations/1": () =>
      found ? Response.json(empty) : Response.json({ detail: "Organization not found" }, { status: 404 }),
  });
  const { user } = renderApp("/organizations/1");
  expect(await screen.findByRole("alert")).toHaveTextContent("Organization not found");
  found = true;
  await user.click(screen.getByRole("button", { name: "Try again" }));
  expect(await screen.findByRole("heading", { level: 1, name: "Acme" })).toBeInTheDocument();
});

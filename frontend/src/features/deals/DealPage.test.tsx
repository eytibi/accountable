import { screen, waitFor, within } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { makeActivity, makeContact, makeDeal, makeOrganization, renderApp, stubApi } from "../../test-utils";

afterEach(() => vi.unstubAllGlobals());

const acme = { id: 1, name: "Acme" };
const ada = { id: 10, name: "Ada Lovelace" };
const deal = makeDeal({
  organization: acme,
  main_contact: ada,
  stage: "proposal",
  value: 48500,
  probability: 45,
  expected_revenue: 21825,
});
const call = makeActivity({ contact: ada, deal: { id: 100, name: "Renewal" } });

const page = {
  "GET /deals/100": deal,
  "GET /deals/100/timeline": [call],
  "GET /deals": [deal],
  "GET /organizations": [makeOrganization()],
  "GET /contacts": [makeContact({ organization: acme })],
};

const panel = (name: string) => screen.findByRole("region", { name });

test("shows the deal's figures and links to its records", async () => {
  stubApi({ ...page, "GET /deals/100": { ...deal, close_date: "2020-01-20", late: true } });
  renderApp("/deals/100");
  expect(await screen.findByRole("heading", { level: 1, name: "Renewal" })).toBeInTheDocument();
  const details = await panel("Details");
  for (const text of ["$48,500", "45%", "$21,825", "Proposal", "Close date", "20 Jan 2020", "Late"]) {
    expect(within(details).getByText(text)).toBeInTheDocument();
  }
  expect(within(details).getByRole("link", { name: "Acme" })).toHaveAttribute("href", "/organizations/1");
  expect(within(details).getByRole("link", { name: "Ada Lovelace" })).toHaveAttribute("href", "/contacts/10");
});

test("a closed deal with no links says when it closed and what is missing", async () => {
  stubApi({ ...page, "GET /deals/100": makeDeal({ stage: "lost", open: false }) });
  renderApp("/deals/100");
  const details = await panel("Details");
  for (const text of ["Closed on", "No organization", "No main contact"]) {
    expect(within(details).getByText(text)).toBeInTheDocument();
  }
});

test.each([
  { button: "Negotiation", stage: "negotiation", toast: "Moved to Negotiation" },
  { button: "Mark won", stage: "won", toast: "Deal marked won" },
  { button: "Mark lost", stage: "lost", toast: "Deal marked lost" },
] as const)("$button changes the stage in one click", async ({ button, stage, toast }) => {
  let saved = deal;
  const requests = stubApi({
    ...page,
    "GET /deals/100": () => Response.json(saved),
    "PATCH /deals/100": () => {
      saved = { ...deal, stage };
      return Response.json(saved);
    },
  });
  const { user } = renderApp("/deals/100");
  expect(await screen.findByRole("button", { name: "Proposal" })).toHaveAttribute("aria-pressed", "true");
  await user.click(screen.getByRole("button", { name: button }));
  expect(await screen.findByText(toast)).toBeInTheDocument();
  expect(requests.filter((r) => r.method === "PATCH").map((r) => r.body)).toEqual([{ stage }]);
  expect(screen.getByRole("button", { name: button })).toHaveAttribute("aria-pressed", "true");
  expect(screen.getByRole("button", { name: "Proposal" })).toHaveAttribute("aria-pressed", "false");
});

test("clicking the current stage saves nothing", async () => {
  const requests = stubApi(page);
  const { user } = renderApp("/deals/100");
  await user.click(await screen.findByRole("button", { name: "Proposal" }));
  expect(requests.every((r) => r.method === "GET")).toBe(true);
});

test("a refused stage change says why and keeps the stage", async () => {
  stubApi({ ...page, "PATCH /deals/100": () => Response.json({ detail: "The database is busy" }, { status: 503 }) });
  const { user } = renderApp("/deals/100");
  await user.click(await screen.findByRole("button", { name: "Mark won" }));
  expect(await screen.findByText("The database is busy")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Proposal" })).toHaveAttribute("aria-pressed", "true");
});

test("editing the deal saves it and shows the change", async () => {
  let saved = deal;
  const requests = stubApi({
    ...page,
    "GET /deals/100": () => Response.json(saved),
    "PATCH /deals/100": () => {
      saved = { ...deal, name: "Big renewal" };
      return Response.json(saved);
    },
  });
  const { user } = renderApp("/deals/100");
  await user.click(await screen.findByRole("button", { name: "Edit" }));
  const name = screen.getByLabelText("Name");
  await user.clear(name);
  await user.type(name, "Big renewal");
  await user.click(screen.getByRole("button", { name: "Save" }));
  expect(await screen.findByText("Deal saved")).toBeInTheDocument();
  expect(requests.find((r) => r.method === "PATCH")?.body).toMatchObject({ name: "Big renewal", main_contact_id: 10 });
  expect(await screen.findByRole("heading", { level: 1, name: "Big renewal" })).toBeInTheDocument();
});

test("deleting the deal goes back to the deals", async () => {
  stubApi({
    ...page,
    "GET /deals": [],
    "GET /deals/100/delete-impact": { name: "Renewal", activities_deleted: 0, activities_kept: 1 },
    "DELETE /deals/100": () => new Response(null, { status: 204 }),
  });
  const { user, router } = renderApp("/deals/100");
  await user.click(await screen.findByRole("button", { name: "Delete" }));
  await screen.findByText("1 activity also linked to a contact will stay on that contact.");
  await user.click(screen.getByRole("button", { name: "Delete" }));
  expect(await screen.findByRole("heading", { level: 1, name: "Deals" })).toBeInTheDocument();
  expect(router.state.location.pathname).toBe("/deals");
  expect(screen.getByText("Deal deleted")).toBeInTheDocument();
});

test("logging an activity links the deal and, by default, its main contact", async () => {
  const requests = stubApi({
    ...page,
    "GET /deals/100/timeline": [],
    "POST /activities": () => Response.json(call, { status: 201 }),
  });
  const { user } = renderApp("/deals/100");
  expect(await screen.findByText("No activities yet. Log the first call.")).toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "Log activity" }));
  await user.type(screen.getByLabelText("Description"), "Agreed the scope");
  await user.click(screen.getByRole("button", { name: "Log activity" }));
  expect(await screen.findByText("Activity logged")).toBeInTheDocument();
  expect(requests.find((r) => r.method === "POST")?.body).toMatchObject({
    type: "call",
    description: "Agreed the scope",
    deal_id: 100,
    contact_id: 10,
  });
  await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
});

test("timeline entries can be edited and deleted", async () => {
  stubApi(page);
  const { user } = renderApp("/deals/100");
  await user.click(await screen.findByRole("button", { name: "Edit call: Intro call" }));
  expect(screen.getByRole("dialog", { name: "Edit activity" })).toBeInTheDocument();
  expect(screen.getByLabelText("Description")).toHaveValue("Intro call");
  await user.click(screen.getByRole("button", { name: "Cancel" }));
  await user.click(screen.getByRole("button", { name: "Delete call: Intro call" }));
  expect(screen.getByRole("alertdialog")).toHaveTextContent("This can't be undone.");
  await user.click(screen.getByRole("button", { name: "Cancel" }));
  expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
});

test("a timeline that fails to load can be tried again, with the deal still shown", async () => {
  let down = true;
  stubApi({
    ...page,
    "GET /deals/100/timeline": () =>
      down ? Response.json({ detail: "The database is busy" }, { status: 503 }) : Response.json([call]),
  });
  const { user } = renderApp("/deals/100");
  const timeline = await panel("Timeline");
  expect(await within(timeline).findByRole("alert")).toHaveTextContent("The database is busy");
  expect(screen.getByRole("heading", { level: 1, name: "Renewal" })).toBeInTheDocument();
  down = false;
  await user.click(within(timeline).getByRole("button", { name: "Try again" }));
  expect(await within(timeline).findByText("Intro call")).toBeInTheDocument();
});

test.each(["/deals/999", "/deals/abc"])("%s has no deal, and says so", async (path) => {
  let found = false;
  const reply = () => (found ? Response.json(deal) : Response.json({ detail: "Deal not found" }, { status: 404 }));
  stubApi({ "GET /deals/999": reply, "GET /deals/0": reply });
  const { user } = renderApp(path);
  expect(await screen.findByRole("alert")).toHaveTextContent("Deal not found");
  found = true;
  await user.click(screen.getByRole("button", { name: "Try again" }));
  expect(await screen.findByRole("heading", { level: 1, name: "Renewal" })).toBeInTheDocument();
});

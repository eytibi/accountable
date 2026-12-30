import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import {
  makeActivity,
  makeContact,
  makeDeal,
  makeOrganization,
  renderApp,
  stubApi,
  type ApiReply,
} from "../../test-utils";

const acme = { id: 1, name: "Acme" };
const ada = { id: 10, name: "Ada Lovelace" };
const renewal = { id: 100, name: "Renewal" };

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 11, 18, 10, 15));
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

/** Ada's page: she is the main contact on Renewal, and Globex has a deal of its own. */
function openContact(activities: ApiReply, replies: Record<string, ApiReply> = {}) {
  const own = makeDeal({ main_contact: ada });
  const requests = stubApi({
    "GET /contacts/10": { ...makeContact(), deals: [own] },
    "GET /contacts/10/timeline": activities,
    "GET /contacts": [makeContact()],
    "GET /organizations": [makeOrganization()],
    "GET /deals": [
      makeDeal({ id: 102, name: "Upgrade" }),
      makeDeal({ id: 101, name: "Expansion", organization: { id: 2, name: "Globex" } }),
      own,
    ],
    ...replies,
  });
  return { requests, ...renderApp("/contacts/10") };
}

/** Renewal's page: a deal with Acme, where Ada and Bob work. */
function openDeal(activities: ApiReply, replies: Record<string, ApiReply> = {}) {
  const requests = stubApi({
    "GET /deals/100": makeDeal({ organization: acme, main_contact: ada }),
    "GET /deals/100/timeline": activities,
    "GET /deals": [makeDeal()],
    "GET /organizations": [makeOrganization()],
    "GET /contacts": [
      makeContact({ id: 13, name: "Zoe Free" }),
      makeContact({ id: 12, name: "Cy Young", organization: { id: 2, name: "Globex" } }),
      makeContact({ id: 11, name: "Bob Stone", organization: acme }),
      makeContact({ organization: acme }),
    ],
    ...replies,
  });
  return { requests, ...renderApp("/deals/100") };
}

async function entries() {
  return within(await screen.findByRole("list", { name: "Timeline" })).getAllByRole("listitem");
}

const optionNames = (group: string) =>
  within(screen.getByRole("group", { name: group }))
    .getAllByRole("option")
    .map((option) => option.textContent);

test("a contact's timeline shows each activity with its type, time and deal", async () => {
  openContact([
    makeActivity({ type: "email", description: "Sent the quote", deal: renewal }),
    makeActivity({ id: 1001, type: "note", description: "Prefers mornings" }),
  ]);
  const [email, note] = await entries();
  expect(within(email).getByRole("img", { name: "Email" })).toBeInTheDocument();
  expect(email).toHaveTextContent("Sent the quote");
  expect(email).toHaveTextContent("10 Dec 2026, 09:00");
  expect(within(email).getByRole("link", { name: "Renewal" })).toHaveAttribute("href", "/deals/100");
  expect(within(note).getByRole("img", { name: "Note" })).toBeInTheDocument();
  expect(within(note).queryByRole("link")).not.toBeInTheDocument();
});

test("a deal's timeline links each activity to its contact", async () => {
  openDeal([makeActivity({ contact: ada, deal: renewal })]);
  const [call] = await entries();
  expect(within(call).getByRole("link", { name: "Ada Lovelace" })).toHaveAttribute("href", "/contacts/10");
});

test("stage changes take the color of their new stage and can't be edited or deleted", async () => {
  const moves = [
    { to_stage: "won", color: "var(--sea-green)" },
    { to_stage: "lost", color: "var(--raspberry)" },
    { to_stage: "qualified", color: "var(--cerulean)" },
    { to_stage: "proposal", color: "var(--marigold)" },
  ] as const;
  openDeal(
    moves.map(({ to_stage }, i) =>
      makeActivity({ id: i + 1, type: "stage_change", system: true, description: `Moved to ${to_stage}`, to_stage }),
    ),
  );
  const items = await entries();
  expect(items).toHaveLength(moves.length);
  moves.forEach(({ to_stage, color }, i) => {
    expect(items[i]).toHaveTextContent(`Moved to ${to_stage}`);
    expect(within(items[i]).getByRole("img", { name: "Stage change" }).style.background).toBe(color);
    expect(within(items[i]).queryByRole("button")).not.toBeInTheDocument();
  });
});

test("a status change can't be edited or deleted", async () => {
  openContact([makeActivity({ type: "status_change", system: true, description: "Became a customer" })]);
  const [change] = await entries();
  expect(within(change).getByRole("img", { name: "Status change" })).toBeInTheDocument();
  expect(within(change).queryByRole("button")).not.toBeInTheDocument();
});

test("follow-ups show their date and how soon or late they are", async () => {
  openContact([
    makeActivity({ id: 1, follow_up_date: "2026-12-16", follow_up_state: "overdue" }),
    makeActivity({ id: 2, follow_up_date: "2026-12-21", follow_up_state: "upcoming" }),
    makeActivity({ id: 3, follow_up_date: "2026-12-16", done: true }),
    makeActivity({ id: 4 }),
  ]);
  const [overdue, upcoming, done, none] = await entries();
  expect(overdue).toHaveTextContent("Follow-up 16 Dec 2026");
  expect(overdue).toHaveTextContent("2 days overdue");
  expect(upcoming).toHaveTextContent("in 3 days");
  expect(within(upcoming).getByRole("checkbox", { name: "Mark done" })).not.toBeChecked();
  expect(within(done).getByText("Done")).toBeInTheDocument();
  expect(done).not.toHaveTextContent("overdue");
  expect(within(done).getByRole("checkbox", { name: "Mark done" })).toBeChecked();
  expect(within(none).queryByRole("checkbox")).not.toBeInTheDocument();
});

test("a follow-up can be marked done and opened again", async () => {
  let activity = makeActivity({ follow_up_date: "2026-12-16", follow_up_state: "overdue" });
  const { user, requests } = openContact(() => Response.json([activity]), {
    "PATCH /activities/1000": ({ body }) => {
      activity = { ...activity, ...(body as { done: boolean }) };
      return Response.json(activity);
    },
  });
  await user.click(await screen.findByRole("checkbox", { name: "Mark done" }));
  expect(await screen.findByText("Follow-up marked done")).toBeInTheDocument();
  expect(screen.getByRole("checkbox", { name: "Mark done" })).toBeChecked();

  await user.click(screen.getByRole("checkbox", { name: "Mark done" }));
  expect(await screen.findByText("Follow-up open again")).toBeInTheDocument();
  expect(screen.getByRole("checkbox", { name: "Mark done" })).not.toBeChecked();
  expect(requests.filter((r) => r.method === "PATCH").map((r) => r.body)).toEqual([{ done: true }, { done: false }]);
});

test("a follow-up that couldn't be saved goes back to open and says why", async () => {
  const { user } = openContact([makeActivity({ follow_up_date: "2026-12-16", follow_up_state: "overdue" })], {
    "PATCH /activities/1000": () => Response.json({ detail: "The database is busy" }, { status: 500 }),
  });
  await user.click(await screen.findByRole("checkbox", { name: "Mark done" }));
  expect(await screen.findByText("The database is busy")).toBeInTheDocument();
  await waitFor(() => expect(screen.getByRole("checkbox", { name: "Mark done" })).not.toBeChecked());
  expect(screen.getByText("2 days overdue")).toBeInTheDocument();
});

test("logging from a contact page defaults to a call now, linked to the contact", async () => {
  const { user, requests } = openContact([], { "POST /activities": makeActivity() });
  await user.click(await screen.findByRole("button", { name: "Log activity" }));
  const panel = screen.getByRole("dialog", { name: "Log activity" });
  expect(within(panel).getByRole("radio", { name: "Call" })).toBeChecked();
  expect(within(panel).getByLabelText("When it happened")).toHaveValue("2026-12-18T10:15");
  await within(panel).findByRole("option", { name: "Upgrade" });
  expect(optionNames("Ada Lovelace's deals")).toEqual(["Renewal"]);
  expect(optionNames("All deals")).toEqual(["Expansion (Globex)", "Upgrade"]);

  await user.click(within(panel).getByRole("radio", { name: "Note" }));
  await user.type(within(panel).getByLabelText("Description"), " Wants a demo ");
  fireEvent.change(within(panel).getByLabelText(/^Follow-up date/), { target: { value: "2026-12-21" } });
  await user.selectOptions(within(panel).getByLabelText(/^Deal/), "Expansion (Globex)");
  await user.click(within(panel).getByRole("button", { name: "Log activity" }));

  expect(await screen.findByText("Activity logged")).toBeInTheDocument();
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  expect(requests.find((r) => r.method === "POST")).toEqual({
    method: "POST",
    path: "/activities",
    body: {
      type: "note",
      description: "Wants a demo",
      occurred_at: "2026-12-18T10:15:00",
      follow_up_date: "2026-12-21",
      contact_id: 10,
      deal_id: 101,
    },
  });
});

test("logging from a deal page defaults to the main contact and offers every contact", async () => {
  const { user, requests } = openDeal([], { "POST /activities": makeActivity() });
  await user.click(await screen.findByRole("button", { name: "Log activity" }));
  const panel = screen.getByRole("dialog", { name: "Log activity" });
  await within(panel).findByRole("option", { name: "Zoe Free" });
  expect(within(panel).getByLabelText(/^Contact/)).toHaveDisplayValue("Ada Lovelace (main contact)");
  expect(optionNames("At this organization")).toEqual(["Ada Lovelace (main contact)", "Bob Stone"]);
  expect(optionNames("All contacts")).toEqual(["Cy Young (Globex)", "Zoe Free"]);

  await user.type(within(panel).getByLabelText("Description"), "Agreed terms");
  await user.click(within(panel).getByRole("button", { name: "Log activity" }));
  expect(await screen.findByText("Activity logged")).toBeInTheDocument();
  expect(requests.find((r) => r.method === "POST")?.body).toMatchObject({
    type: "call",
    follow_up_date: null,
    contact_id: 10,
    deal_id: 100,
  });
});

test("a deal with no organization or main contact starts with no contact chosen", async () => {
  const { user } = openDeal([], { "GET /deals/100": makeDeal() });
  await user.click(await screen.findByRole("button", { name: "Log activity" }));
  const panel = screen.getByRole("dialog");
  await within(panel).findByRole("option", { name: "Zoe Free" });
  expect(within(panel).getByLabelText(/^Contact/)).toHaveDisplayValue("No contact");
  expect(screen.queryByRole("group", { name: "At this organization" })).not.toBeInTheDocument();
  expect(optionNames("All contacts")).toHaveLength(4);
});

test("missing details are shown under their fields and nothing is sent", async () => {
  const { user, requests } = openContact([]);
  await user.click(await screen.findByRole("button", { name: "Log activity" }));
  const panel = screen.getByRole("dialog");
  await user.clear(within(panel).getByLabelText("When it happened"));
  await user.click(within(panel).getByRole("button", { name: "Log activity" }));
  await waitFor(() =>
    expect(within(panel).getByLabelText("Description")).toHaveAccessibleDescription("Describe what happened"),
  );
  expect(within(panel).getByLabelText("When it happened")).toHaveAccessibleDescription("Enter when it happened");
  expect(requests.some((r) => r.method === "POST")).toBe(false);
});

test("the server's field errors appear under their fields and the form stays open", async () => {
  const errors = {
    type: "Not a type",
    occurred_at: "Too long ago",
    follow_up_date: "Too far ahead",
    deal_id: "That deal doesn't exist",
  };
  const { user } = openContact([], { "POST /activities": () => Response.json({ errors }, { status: 422 }) });
  await user.click(await screen.findByRole("button", { name: "Log activity" }));
  const panel = screen.getByRole("dialog");
  await user.type(within(panel).getByLabelText("Description"), "Hello");
  await user.click(within(panel).getByRole("button", { name: "Log activity" }));
  expect(await within(panel).findByText("Not a type")).toBeInTheDocument();
  expect(within(panel).getByLabelText("When it happened")).toHaveAccessibleDescription("Too long ago");
  expect(within(panel).getByLabelText(/^Follow-up date/)).toHaveAccessibleDescription("Too far ahead");
  expect(within(panel).getByLabelText(/^Deal/)).toHaveAccessibleDescription("That deal doesn't exist");
});

test("the server's contact error appears under Contact on a deal page", async () => {
  const { user } = openDeal([], {
    "POST /activities": () => Response.json({ errors: { contact_id: "That contact doesn't exist" } }, { status: 422 }),
  });
  await user.click(await screen.findByRole("button", { name: "Log activity" }));
  const panel = screen.getByRole("dialog");
  await user.type(within(panel).getByLabelText("Description"), "Hello");
  await user.click(within(panel).getByRole("button", { name: "Log activity" }));
  await waitFor(() =>
    expect(within(panel).getByLabelText(/^Contact/)).toHaveAccessibleDescription("That contact doesn't exist"),
  );
});

test("editing fills in the form and saves the change", async () => {
  const activity = makeActivity({ type: "email", contact: ada, deal: renewal, follow_up_date: "2026-12-21" });
  const { user, requests } = openContact([activity], { "PATCH /activities/1000": activity });
  await user.click(await screen.findByRole("button", { name: "Edit email: Intro call" }));
  const panel = screen.getByRole("dialog", { name: "Edit activity" });
  expect(within(panel).getByRole("radio", { name: "Email" })).toBeChecked();
  expect(within(panel).getByLabelText("When it happened")).toHaveValue("2026-12-10T09:00");
  expect(within(panel).getByLabelText(/^Follow-up date/)).toHaveValue("2026-12-21");
  expect(within(panel).getByLabelText(/^Deal/)).toHaveDisplayValue("Renewal");

  await user.selectOptions(within(panel).getByLabelText(/^Deal/), "No deal");
  await user.clear(within(panel).getByLabelText(/^Follow-up date/));
  await user.clear(within(panel).getByLabelText("Description"));
  await user.type(within(panel).getByLabelText("Description"), "Sent the quote");
  await user.click(within(panel).getByRole("button", { name: "Save" }));
  expect(await screen.findByText("Activity saved")).toBeInTheDocument();
  expect(requests.find((r) => r.method === "PATCH")?.body).toEqual({
    type: "email",
    description: "Sent the quote",
    occurred_at: "2026-12-10T09:00:00",
    follow_up_date: null,
    contact_id: 10,
    deal_id: null,
  });
});

test("deleting an activity asks first, then removes it", async () => {
  let activities = [makeActivity()];
  const { user, requests } = openContact(() => Response.json(activities), {
    "DELETE /activities/1000": () => {
      activities = [];
      return new Response(null, { status: 204 });
    },
  });
  await user.click(await screen.findByRole("button", { name: "Delete call: Intro call" }));
  await user.click(
    within(screen.getByRole("alertdialog", { name: "Delete this call?" })).getByRole("button", { name: "Cancel" }),
  );
  expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  expect(requests.some((r) => r.method === "DELETE")).toBe(false);

  await user.click(screen.getByRole("button", { name: "Delete call: Intro call" }));
  await user.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Delete" }));
  expect(await screen.findByText("Activity deleted")).toBeInTheDocument();
  expect(await screen.findByText("No activities yet. Log the first call.")).toBeInTheDocument();
  expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
});

test("a failed delete says why and keeps the activity", async () => {
  const { user } = openContact([makeActivity()], {
    "DELETE /activities/1000": () => Response.json({ detail: "The database is busy" }, { status: 500 }),
  });
  await user.click(await screen.findByRole("button", { name: "Delete call: Intro call" }));
  await user.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Delete" }));
  expect(await screen.findByText("The database is busy")).toBeInTheDocument();
  await user.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Cancel" }));
  expect(await entries()).toHaveLength(1);
});

import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { makeDeal, renderApp, stubApi, type ApiReply } from "../../test-utils";
import type { Deal } from "../deals/api";

const COLUMN = { width: 190, height: 330, top: 40 };
const CARD = { width: 170, height: 60, gap: 10 };
const ACROSS = ["new", "qualified", "proposal", "negotiation", "won"];

/** Where the browser would put a column's card area: Won and Lost are stacked, the rest side by side. */
function columnRect(stage: string) {
  const across = stage === "lost" ? "won" : stage;
  const top = stage === "lost" ? COLUMN.top + COLUMN.height + 20 : COLUMN.top;
  return new DOMRect(10 + ACROSS.indexOf(across) * 200, top, COLUMN.width, COLUMN.height);
}

/** jsdom has no layout, so this gives the board one: cards one under the other in their column. */
function layOutBoard() {
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
    const column = this.closest<HTMLElement>("[data-stage]");
    if (column) {
      const area = columnRect(column.dataset.stage!);
      const index = [...column.querySelectorAll("[data-deal-id]")].indexOf(this);
      if (index === -1) return area;
      return new DOMRect(area.x + 10, area.y + 10 + index * (CARD.height + CARD.gap), CARD.width, CARD.height);
    }
    // The card being dragged is drawn in a box that dnd-kit places with inline styles.
    const box = this.parentElement?.style;
    return new DOMRect(parseFloat(box?.left ?? "") || 0, parseFloat(box?.top ?? "") || 0, CARD.width, CARD.height);
  });
}

beforeEach(layOutBoard);
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const alpha = makeDeal({ id: 1, name: "Alpha", position: 1, value: 1000, probability: 5 });
const beta = makeDeal({ id: 2, name: "Beta", position: 2, value: 2000, probability: 5 });
const gamma = makeDeal({ id: 3, name: "Gamma", position: 3, value: 3000, probability: 5 });
const delta = makeDeal({ id: 4, name: "Delta", stage: "qualified", position: 1, value: 4000, probability: 20 });
const echo = makeDeal({ id: 5, name: "Echo", stage: "qualified", position: 2, value: 5000, probability: 20 });
const deals = [alpha, beta, gamma, delta, echo];

function closedDeals(stage: "won" | "lost", count: number): Deal[] {
  return Array.from({ length: count }, (_, i) =>
    makeDeal({ id: 50 + i, name: `Closed ${i + 1}`, stage, position: i, open: false, probability: 100 }),
  );
}

const column = (name: string) => screen.getByRole("region", { name: `${name} column` });
const card = (name: string) => screen.getByRole("button", { name: new RegExp(`^${name}, `) });
const cardsIn = (name: string) =>
  within(column(name))
    .queryAllByTestId("deal-card")
    .map((el) => within(el).getByRole("link").textContent);

async function openBoard(list: Deal[] = deals, replies: Record<string, ApiReply> = {}) {
  const requests = stubApi({ "GET /deals": list, "GET /organizations": [], "GET /contacts": [], ...replies });
  const app = renderApp("/pipeline");
  await screen.findByRole("region", { name: "New column" });
  const moves = () => requests.filter((r) => r.path.endsWith("/move"));
  return { ...app, requests, moves };
}

/** Keeps a request waiting until the returned function lets it go. */
function hold(method: string, path: string) {
  const answer = globalThis.fetch;
  let release = () => {};
  const gate = new Promise<void>((resolve) => (release = resolve));
  vi.stubGlobal("fetch", async (url: string, init: RequestInit = {}) => {
    if ((init.method ?? "GET") === method && url === `/api${path}`) await gate;
    return answer(url, init);
  });
  return () => release();
}

type User = Awaited<ReturnType<typeof openBoard>>["user"];

async function pickUp(user: User, name: string) {
  card(name).focus();
  await user.keyboard(" ");
  await screen.findByText(new RegExp(`^${name} is over`));
}

const RIGHT = "{ArrowRight}";
const LEFT = "{ArrowLeft}";
const DOWN = "{ArrowDown}";
const UP = "{ArrowUp}";
const DROP = " ";

describe("the page", () => {
  test("shows dashes, not zeros, while the deals load", async () => {
    stubApi({ "GET /deals": deals });
    const release = hold("GET", "/deals");
    renderApp("/pipeline");
    expect(await screen.findByText("Loading…")).toBeInTheDocument();
    expect(screen.getByTestId("board-count")).toHaveTextContent("—");
    expect(screen.getByTestId("board-value")).toHaveTextContent("—");
    release();
    await waitFor(() => expect(screen.getByTestId("board-count")).toHaveTextContent("5"));
    expect(screen.queryByText("Loading…")).not.toBeInTheDocument();
  });

  test("a failed load says why, and Try again loads the board", async () => {
    let down = true;
    stubApi({
      "GET /deals": () =>
        down ? Response.json({ detail: "The database is locked" }, { status: 500 }) : Response.json(deals),
    });
    const { user } = renderApp("/pipeline");
    expect(await screen.findByRole("alert")).toHaveTextContent("The database is locked");
    down = false;
    await user.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("region", { name: "New column" })).toBeInTheDocument();
  });

  test("totals count open deals in the header, and each column its own", async () => {
    await openBoard([...deals, makeDeal({ id: 6, name: "Tardy", late: true }), ...closedDeals("won", 2)]);
    expect(screen.getByTestId("board-count")).toHaveTextContent("6");
    expect(screen.getByTestId("board-late")).toHaveTextContent("1");
    expect(screen.getByTestId("board-value")).toHaveTextContent("$16,000");
    expect(screen.getByTestId("board-expected")).toHaveTextContent("$2,150");
    expect(within(column("Qualified")).getByLabelText("2 deals")).toBeInTheDocument();
    expect(within(column("Qualified")).getByTestId("column-value")).toHaveTextContent("$9,000");
    expect(within(column("Qualified")).getByTestId("column-expected")).toHaveTextContent("$1,800 exp.");
    expect(within(column("Won")).getByTestId("column-value")).toHaveTextContent("$2,000");
    expect(within(column("Won")).queryByTestId("column-expected")).not.toBeInTheDocument();
  });

  test("a card shows its organization, probability and close date", async () => {
    await openBoard([{ ...alpha, organization: { id: 1, name: "Acme" } }, beta]);
    expect(card("Alpha")).toHaveTextContent("Alpha$1,000Acme5%20 Jan 2099");
    expect(card("Beta")).toHaveTextContent("No organization");
  });

  test("a late card says Late in place of the probability", async () => {
    await openBoard([{ ...alpha, late: true }]);
    const late = screen.getByRole("button", { name: "Alpha, $1,000, late" });
    expect(late).toHaveTextContent("Late");
    expect(late).not.toHaveTextContent("5%");
  });

  test("Won shows its first 3 deals, and a button for the rest", async () => {
    const { user } = await openBoard(closedDeals("won", 5));
    expect(cardsIn("Won")).toEqual(["Closed 1", "Closed 2", "Closed 3"]);
    await user.click(screen.getByRole("button", { name: "2 more" }));
    expect(cardsIn("Won")).toHaveLength(5);
    await user.click(screen.getByRole("button", { name: "Show fewer" }));
    expect(cardsIn("Won")).toHaveLength(3);
  });

  test("an empty column invites a drop", async () => {
    await openBoard();
    for (const name of ["Proposal", "Won"]) {
      expect(within(column(name)).getByText("Drop a deal here")).toBeInTheDocument();
    }
    expect(within(column("New")).queryByText("Drop a deal here")).not.toBeInTheDocument();
  });

  test.each([
    ["Alpha", alpha],
    ["Closed 1", closedDeals("lost", 1)[0]],
  ])("clicking the card %s opens its deal page", async (name, deal) => {
    const { user } = await openBoard([deal], {
      [`GET /deals/${deal.id}`]: deal,
      [`GET /deals/${deal.id}/timeline`]: [],
    });
    await user.click(card(name));
    expect(await screen.findByRole("heading", { level: 1, name })).toBeInTheDocument();
  });

  test.each([alpha, closedDeals("won", 1)[0]])("a card's name is a link to its deal: $name", async (deal) => {
    const { user, router } = await openBoard([deal]);
    await user.click(screen.getByRole("link", { name: deal.name }));
    await waitFor(() => expect(router.state.location.pathname).toBe(`/deals/${deal.id}`));
  });

  test.each([alpha, closedDeals("won", 1)[0]])("Enter on a card's name opens its deal: $name", async (deal) => {
    const { user, router } = await openBoard([deal]);
    screen.getByRole("link", { name: deal.name }).focus();
    await user.keyboard("{Enter}");
    await waitFor(() => expect(router.state.location.pathname).toBe(`/deals/${deal.id}`));
  });

  test("a column's Add deal starts the form at that stage", async () => {
    const { user } = await openBoard();
    await user.click(screen.getByRole("button", { name: "Add deal to Proposal" }));
    const form = await screen.findByRole("dialog", { name: "Add deal" });
    expect(within(form).getByLabelText("Stage")).toHaveValue("proposal");
    expect(within(form).getByLabelText("Probability (%)")).toHaveValue("45");
    await user.click(within(form).getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  test("the header's Add deal starts the form at New", async () => {
    const { user } = await openBoard();
    await user.click(screen.getByRole("button", { name: "Add deal" }));
    const form = await screen.findByRole("dialog", { name: "Add deal" });
    expect(within(form).getByLabelText("Stage")).toHaveValue("new");
  });
});

describe("moving a card with the keyboard", () => {
  test.each([
    ["down one", "Alpha", [DOWN], "New", { stage: "new", after_id: 2, before_id: 3 }],
    ["down to the end", "Alpha", [DOWN, DOWN], "New", { stage: "new", after_id: 3, before_id: null }],
    ["up one", "Gamma", [UP], "New", { stage: "new", after_id: 1, before_id: 2 }],
    ["to the next column", "Alpha", [RIGHT], "Qualified", { stage: "qualified", after_id: null, before_id: 4 }],
    ["back a column", "Delta", [LEFT], "New", { stage: "new", after_id: null, before_id: 1 }],
    ["across, then down", "Alpha", [RIGHT, DOWN], "Qualified", { stage: "qualified", after_id: 4, before_id: 5 }],
    ["to an empty column", "Delta", [RIGHT], "Proposal", { stage: "proposal", after_id: null, before_id: null }],
    ["to Won", "Delta", [RIGHT, RIGHT, RIGHT], "Won", { stage: "won", after_id: null, before_id: null }],
    ["to Lost", "Delta", [RIGHT, RIGHT, RIGHT, DOWN], "Lost", { stage: "lost", after_id: null, before_id: null }],
  ])("%s", async (_what, name, keys, stage, body) => {
    const id = deals.find((d) => d.name === name)!.id;
    const { user, moves } = await openBoard(deals, { [`POST /deals/${id}/move`]: {} });
    await pickUp(user, name);
    for (const key of keys) await user.keyboard(key);
    expect(screen.getByText(`${name} is over ${stage}.`)).toBeInTheDocument();
    await user.keyboard(DROP);
    expect(await screen.findByText(`${name} dropped in ${stage}.`)).toBeInTheDocument();
    await waitFor(() => expect(moves()).toEqual([{ method: "POST", path: `/deals/${id}/move`, body }]));
  });

  test("left from Lost goes to Negotiation", async () => {
    const { user, moves } = await openBoard(closedDeals("lost", 1), { "POST /deals/50/move": {} });
    await pickUp(user, "Closed 1");
    await user.keyboard(LEFT);
    await user.keyboard(DROP);
    await waitFor(() => expect(moves()[0]?.body).toMatchObject({ stage: "negotiation" }));
  });

  test("past the last column the card stays where it is", async () => {
    const { user, moves } = await openBoard(closedDeals("lost", 1));
    await pickUp(user, "Closed 1");
    await user.keyboard(RIGHT);
    await user.keyboard(DROP);
    expect(await screen.findByText("Closed 1 dropped in Lost.")).toBeInTheDocument();
    expect(moves()).toEqual([]);
  });

  test("the board shows where the card would land before it's dropped", async () => {
    const { user, moves } = await openBoard();
    await pickUp(user, "Alpha");
    await user.keyboard(RIGHT);
    expect(cardsIn("New")).toEqual(["Beta", "Gamma"]);
    expect(cardsIn("Qualified")).toEqual(["Alpha", "Delta", "Echo"]);
    expect(moves()).toEqual([]);
    await user.keyboard("{Escape}"); // dnd-kit keeps listening for keys until a drag ends
  });

  test("Escape puts the card back and saves nothing", async () => {
    const { user, moves } = await openBoard();
    await pickUp(user, "Alpha");
    await user.keyboard(RIGHT);
    await user.keyboard("{Escape}");
    expect(await screen.findByText("Move of Alpha cancelled.")).toBeInTheDocument();
    expect(cardsIn("New")).toEqual(["Alpha", "Beta", "Gamma"]);
    expect(cardsIn("Qualified")).toEqual(["Delta", "Echo"]);
    expect(moves()).toEqual([]);
  });

  test("out and back again saves nothing", async () => {
    const { user, moves } = await openBoard();
    await pickUp(user, "Alpha");
    await user.keyboard(RIGHT);
    await user.keyboard(LEFT);
    await user.keyboard(DROP);
    expect(await screen.findByText("Alpha dropped in New.")).toBeInTheDocument();
    expect(cardsIn("New")).toEqual(["Alpha", "Beta", "Gamma"]);
    expect(moves()).toEqual([]);
  });

  test("deals refreshed mid-drag wait until the drag is over", async () => {
    let saved = deals;
    const { user, requests } = await openBoard(deals, { "GET /deals": () => Response.json(saved) });
    await pickUp(user, "Alpha");
    await user.keyboard(RIGHT);

    saved = [...deals, makeDeal({ id: 6, name: "Foxtrot", stage: "proposal", value: 7000 })];
    fireEvent(window, new Event("offline"));
    fireEvent(window, new Event("online"));
    await waitFor(() => expect(screen.getByTestId("board-count")).toHaveTextContent("6"));
    expect(requests.filter((r) => r.path === "/deals")).toHaveLength(2);
    expect(cardsIn("Qualified")).toEqual(["Alpha", "Delta", "Echo"]);
    expect(cardsIn("Proposal")).toEqual([]);

    await user.keyboard("{Escape}");
    await waitFor(() => expect(cardsIn("Proposal")).toEqual(["Foxtrot"]));
    expect(cardsIn("New")).toEqual(["Alpha", "Beta", "Gamma"]);
  });
});

describe("saving a move", () => {
  test("the order and every total change before the server answers", async () => {
    const { user } = await openBoard(deals, { "POST /deals/1/move": {} });
    hold("POST", "/deals/1/move");
    await pickUp(user, "Alpha");
    await user.keyboard(RIGHT);
    await user.keyboard(DROP);
    await screen.findByText("Alpha dropped in Qualified.");
    expect(cardsIn("Qualified")).toEqual(["Alpha", "Delta", "Echo"]);
    expect(within(column("New")).getByTestId("column-value")).toHaveTextContent("$5,000");
    expect(within(column("Qualified")).getByTestId("column-value")).toHaveTextContent("$10,000");
    expect(within(column("Qualified")).getByTestId("column-expected")).toHaveTextContent("$2,000 exp.");
    expect(screen.getByTestId("board-expected")).toHaveTextContent("$2,250");
  });

  test("a refused move puts the card and the totals back and says why", async () => {
    const { user, moves } = await openBoard(deals, {
      "POST /deals/1/move": () => Response.json({ detail: "The board has changed" }, { status: 409 }),
    });
    hold("GET", "/deals"); // so only the rollback can put the card back
    const release = hold("POST", "/deals/1/move");
    await pickUp(user, "Alpha");
    await user.keyboard(RIGHT);
    await user.keyboard(DROP);
    await waitFor(() => expect(screen.getByTestId("board-expected")).toHaveTextContent("$2,250"));
    release();
    expect(await screen.findByText("The move wasn't saved. The board has changed")).toBeInTheDocument();
    expect(moves()).toHaveLength(1);
    expect(cardsIn("New")).toEqual(["Alpha", "Beta", "Gamma"]);
    expect(cardsIn("Qualified")).toEqual(["Delta", "Echo"]);
    expect(screen.getByTestId("board-expected")).toHaveTextContent("$2,100");
  });
});

describe("dragging with the pointer", () => {
  /** Presses on a card and drags it by (dx, dy), without letting go. */
  function drag(name: string, dx: number, dy: number) {
    const at = { clientX: 50, clientY: 60 };
    fireEvent.pointerDown(card(name), { ...at, isPrimary: true, button: 0 });
    fireEvent.pointerMove(document, { clientX: at.clientX + 10, clientY: at.clientY });
    fireEvent.pointerMove(document, { clientX: at.clientX + dx, clientY: at.clientY + dy });
  }

  test.each([
    ["between two cards", 50, { stage: "qualified", after_id: 4, before_id: 5 }],
    ["under the last card", 115, { stage: "qualified", after_id: 5, before_id: null }],
  ])("dropped %s of another column, it lands there", async (_where, dy, body) => {
    const { moves } = await openBoard(deals, { "POST /deals/1/move": {} });
    drag("Alpha", 200, dy);
    await screen.findByText("Alpha is over Qualified.");
    fireEvent.pointerUp(document);
    await waitFor(() => expect(moves()[0]?.body).toEqual(body));
  });

  test("letting go of a card doesn't open its deal", async () => {
    const { router } = await openBoard(deals, { "POST /deals/1/move": {} });
    drag("Alpha", 200, 0);
    await screen.findByText("Alpha is over Qualified.");
    fireEvent.pointerUp(document);
    fireEvent.click(card("Alpha"));
    await screen.findByText("Alpha dropped in Qualified.");
    expect(router.state.location.pathname).toBe("/pipeline");
  });
});

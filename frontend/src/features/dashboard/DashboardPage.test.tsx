import { screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { makeActivity, renderApp, stubApi, type ApiReply } from "../../test-utils";
import type { Dashboard } from "./api";

const TODAY = "2026-12-18";

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date(`${TODAY}T12:00:00`) });
  // jsdom has no layout: give the charts a size to draw in.
  vi.spyOn(Element.prototype, "clientWidth", "get").mockReturnValue(700);
  vi.spyOn(Element.prototype, "clientHeight", "get").mockReturnValue(290);
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const kpis: Dashboard["kpis"] = {
  open_value: 48_500,
  open_count: 12,
  late_count: 2,
  expected_revenue: 20_250,
  won_this_month_value: 6_000,
  won_this_month_count: 2,
  won_last_month_value: 5_000,
  won_change_pct: 20,
  last_month: "2026-11",
  win_rate: 75,
  win_rate_won: 9,
  win_rate_lost: 3,
};

const overdue = makeActivity({
  id: 1,
  description: "Send the contract",
  follow_up_date: "2026-12-09",
  deal: { id: 100, name: "Renewal" },
  contact: { id: 10, name: "Ada Lovelace" },
});
const dueToday = makeActivity({ id: 2, description: "Call back", follow_up_date: TODAY });
const dueMonday = makeActivity({ id: 3, description: "Share the quote", follow_up_date: "2026-12-21" });

function makeDashboard(fields: Partial<Dashboard> = {}): Dashboard {
  return {
    today: TODAY,
    kpis,
    monthly: ["2026-07", "2026-08", "2026-09", "2026-10", "2026-11", "2026-12"].map((month, i) => ({
      month,
      won_value: (i + 1) * 1_000,
      won_count: i,
      lost_count: 1,
    })),
    forecast: [
      { month: "2026-12", expected_revenue: 800, count: 1 },
      { month: "2027-01", expected_revenue: 4_500, count: 1 },
      { month: "2027-02", expected_revenue: 14_000, count: 1 },
      { month: "2027-03", expected_revenue: 0, count: 0 },
    ],
    funnel: [
      { stage: "new", value: 90_000, count: 9, pct_of_new: 100 },
      { stage: "qualified", value: 60_000, count: 5, pct_of_new: 67 },
      { stage: "won", value: 9_000, count: 1, pct_of_new: 10 },
    ],
    follow_ups: { overdue: [overdue], upcoming: [dueToday, dueMonday] },
    recent: [],
    ...fields,
  };
}

async function openDashboard(fields: Partial<Dashboard> = {}, replies: Record<string, ApiReply> = {}) {
  const requests = stubApi({
    "GET /dashboard": makeDashboard(fields),
    "GET /organizations": [],
    "GET /contacts": [],
    ...replies,
  });
  const app = renderApp("/");
  await screen.findByRole("region", { name: "Key figures" });
  return { ...app, requests };
}

describe("the page", () => {
  test("says it's loading, then greets with the day", async () => {
    stubApi({ "GET /dashboard": makeDashboard() });
    renderApp("/");
    expect(await screen.findByText("Loading…")).toBeInTheDocument();
    expect(await screen.findAllByText("Friday, 18 December")).not.toHaveLength(0);
    expect(screen.queryByText("Loading…")).not.toBeInTheDocument();
  });

  test("a failed load says why, and Try again loads it", async () => {
    let down = true;
    stubApi({
      "GET /dashboard": () =>
        down ? Response.json({ detail: "The database is locked" }, { status: 500 }) : Response.json(makeDashboard()),
    });
    const { user } = renderApp("/");
    expect(await screen.findByRole("alert")).toHaveTextContent("The database is locked");
    expect(screen.queryByRole("complementary", { name: "Today" })).not.toBeInTheDocument();
    down = false;
    await user.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("complementary", { name: "Today" })).toBeInTheDocument();
  });

  test("Add deal opens the form", async () => {
    const { user } = await openDashboard();
    await user.click(screen.getByRole("button", { name: "Add deal" }));
    expect(await screen.findByRole("dialog", { name: "Add deal" })).toBeInTheDocument();
  });
});

describe("key figures", () => {
  test("show the pipeline, expected revenue, revenue won and win rate", async () => {
    await openDashboard();
    expect(screen.getByTestId("kpi-open")).toHaveTextContent("$48,50012 deals, 2 late");
    expect(screen.getByTestId("kpi-expected")).toHaveTextContent("$20,250");
    expect(screen.getByTestId("kpi-won")).toHaveTextContent("$6,000+20% vs November");
    expect(screen.getByTestId("kpi-winrate")).toHaveTextContent("75%");
  });

  test("a million or more is shortened, with the full amount on hover", async () => {
    await openDashboard({ kpis: { ...kpis, open_value: 1_234_567, open_count: 1 } });
    expect(screen.getByTitle("$1,234,567")).toHaveTextContent("$1.2M");
    expect(screen.getByTestId("kpi-open")).toHaveTextContent("1 deal, 2 late");
  });

  test("a fall from last month shows as a minus", async () => {
    await openDashboard({ kpis: { ...kpis, won_change_pct: -35 } });
    expect(screen.getByTestId("kpi-won")).toHaveTextContent("-35% vs November");
  });

  test("with nothing to compare or closed, they say so", async () => {
    await openDashboard({ kpis: { ...kpis, won_change_pct: null, win_rate: null } });
    expect(screen.getByTestId("kpi-won")).toHaveTextContent("Nothing won in November");
    expect(screen.getByTestId("kpi-winrate")).toHaveTextContent("—");
  });
});

describe("charts", () => {
  /** Focuses a chart and steps to its last month, as a keyboard user does. */
  async function readMonth(user: Awaited<ReturnType<typeof openDashboard>>["user"], chart: HTMLElement, steps: number) {
    within(chart).getByRole("application").focus();
    for (let i = 0; i < steps; i++) await user.keyboard("{ArrowRight}");
  }

  test("the revenue chart labels Today, this month's figures and next month's", async () => {
    await openDashboard();
    const chart = within(screen.getByTestId("revenue-chart"));
    expect(await chart.findByText("Today")).toBeInTheDocument();
    for (const month of ["Jul", "Dec", "Mar"]) expect(await chart.findByText(month)).toBeInTheDocument();
    for (const label of ["$6,000", "$6,800", "$4,500"]) expect(chart.getByText(label)).toBeInTheDocument();
  });

  test("the revenue tooltip gives what's won and still expected this month", async () => {
    const { user } = await openDashboard();
    const chart = screen.getByTestId("revenue-chart");
    await readMonth(user, chart, 5);
    expect(await within(chart).findByText("December 2026")).toBeInTheDocument();
    expect(chart).toHaveTextContent("Won $6,000Still expected $800");
    await user.keyboard("{ArrowRight}");
    expect(await within(chart).findByText("January 2027")).toBeInTheDocument();
    expect(chart).toHaveTextContent("Expected $4,500");
    expect(chart).not.toHaveTextContent("Still expected");
  });

  test("the won and lost chart gives each month's counts, and totals below", async () => {
    const { user } = await openDashboard();
    const chart = screen.getByTestId("wonlost-chart");
    expect(screen.getByText("15 won, 6 lost")).toBeInTheDocument();
    await readMonth(user, chart, 5);
    expect(await within(chart).findByText("December 2026")).toBeInTheDocument();
    expect(chart).toHaveTextContent("5 won, 1 lost");
  });

  test("the funnel gives each stage's value, share of New and deals", async () => {
    await openDashboard();
    const stages = within(screen.getByRole("list", { name: "Value that reached each stage" })).getAllByRole("listitem");
    expect(stages.map((s) => s.textContent)).toEqual([
      "New$90,000100%, 9 deals",
      "Qualified$60,00067% of New, 5 deals",
      "Won$9,00010% of New, 1 deal",
    ]);
  });
});

describe("the Today panel", () => {
  const followUp = (description: string) => screen.queryByRole("checkbox", { name: `Mark done: ${description}` });

  test("groups follow-ups, with when they're due and links to their records", async () => {
    await openDashboard();
    const late = within(screen.getByRole("region", { name: /^Overdue/ }));
    expect(late.getByLabelText("1 overdue")).toBeInTheDocument();
    expect(late.getByTitle("9 Dec 2026")).toHaveTextContent("9 days overdue");
    expect(late.getByRole("link", { name: "Renewal" })).toHaveAttribute("href", "/deals/100");
    expect(late.getByRole("link", { name: "Ada Lovelace" })).toHaveAttribute("href", "/contacts/10");
    const soon = within(screen.getByRole("region", { name: /^Next 7 days/ }));
    expect(soon.getByTitle("18 Dec 2026")).toHaveTextContent("Today");
    expect(soon.getByTitle("21 Dec 2026")).toHaveTextContent("Mon 21 Dec");
  });

  test("says when nothing is due", async () => {
    await openDashboard({ follow_ups: { overdue: [], upcoming: [] } });
    expect(screen.getByText("Nothing overdue.")).toBeInTheDocument();
    expect(screen.getByText("Nothing due this week.")).toBeInTheDocument();
  });

  test("Mark done saves it and takes it off the list", async () => {
    let current = makeDashboard();
    const { user, requests } = await openDashboard(
      {},
      {
        "GET /dashboard": () => Response.json(current),
        "PATCH /activities/1": () => {
          current = makeDashboard({ follow_ups: { overdue: [], upcoming: [dueToday, dueMonday] } });
          return Response.json({ ...overdue, done: true });
        },
      },
    );
    await user.click(followUp("Send the contract")!);
    expect(await screen.findByText("Follow-up marked done")).toBeInTheDocument();
    expect(followUp("Send the contract")).not.toBeInTheDocument();
    expect(followUp("Call back")).toBeInTheDocument();
    expect(requests).toContainEqual({ method: "PATCH", path: "/activities/1", body: { done: true } });
  });

  test("a refused Mark done takes it off at once, then puts it back and says why", async () => {
    const { user } = await openDashboard();
    let refuse = () => {};
    // The refresh that follows never answers, so only the rollback can put the follow-up back.
    vi.stubGlobal("fetch", (_url: string, init: RequestInit = {}) =>
      init.method === "PATCH"
        ? new Promise<Response>((resolve) => {
            refuse = () => resolve(Response.json({ detail: "That activity was deleted" }, { status: 404 }));
          })
        : new Promise<Response>(() => {}),
    );
    await user.click(followUp("Send the contract")!);
    await waitFor(() => expect(followUp("Send the contract")).not.toBeInTheDocument());
    refuse();
    expect(await screen.findByText("That activity was deleted")).toBeInTheDocument();
    expect(followUp("Send the contract")).not.toBeChecked();
  });

  test("recent activity says when: a time today, Yesterday, or the date", async () => {
    await openDashboard({
      recent: [
        makeActivity({
          id: 7,
          description: "Rang",
          occurred_at: `${TODAY}T10:42:00`,
          deal: { id: 100, name: "Renewal" },
        }),
        makeActivity({ id: 8, description: "Wrote", type: "email", occurred_at: "2026-12-17T10:00:00" }),
        makeActivity({ id: 9, description: "Met", type: "note", occurred_at: "2026-12-01T10:00:00" }),
      ],
    });
    const entries = within(screen.getByRole("region", { name: "Recent activity" })).getAllByRole("listitem");
    expect(entries.map((e) => e.textContent)).toEqual(["RangRenewal, 10:42", "WroteYesterday", "Met1 Dec 2026"]);
  });
});

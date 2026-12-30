import { expect, test } from "vitest";
import { labelPlace, revenuePoints } from "./RevenueChart";

const monthly = ["2026-07", "2026-08", "2026-09", "2026-10", "2026-11", "2026-12"].map((month, i) => ({
  month,
  won_value: (i + 1) * 1_000,
  won_count: 1,
  lost_count: 0,
}));
const forecast = [
  { month: "2026-12", expected_revenue: 800, count: 1 },
  { month: "2027-01", expected_revenue: 4_500, count: 1 },
  { month: "2027-02", expected_revenue: 14_000, count: 1 },
  { month: "2027-03", expected_revenue: 0, count: 0 },
];

test("the dashed line starts where this month is expected to finish (R-DASH-2)", () => {
  const points = revenuePoints({ monthly, forecast });
  expect(points.map((p) => p.month)).toEqual([...monthly.map((m) => m.month), "2027-01", "2027-02", "2027-03"]);
  const now = points[5];
  expect(now).toMatchObject({ won: 6_000, expected: 6_800, pending: 800, forecast: false });
  expect(points.slice(0, 5).every((p) => p.expected === null)).toBe(true);
  expect(points.slice(6).map((p) => [p.won, p.expected, p.forecast])).toEqual([
    [null, 4_500, true],
    [null, 14_000, true],
    [null, 0, true],
  ]);
});

test("with nothing left to close this month, the two lines meet", () => {
  const points = revenuePoints({
    monthly,
    forecast: [{ ...forecast[0], expected_revenue: 0, count: 0 }, ...forecast.slice(1)],
  });
  expect(points[5]).toMatchObject({ won: 6_000, expected: 6_000, pending: 0 });
});

test("labels: this month's won and expected finish, and next month's expected (spec 2.4)", () => {
  const points = revenuePoints({ monthly, forecast });
  const labelled = (key: "won" | "expected") =>
    points.flatMap((p) => {
      const place = labelPlace(p, key, "2026-12", "2027-01");
      return place ? [[p.month, place]] : [];
    });
  expect(labelled("won")).toEqual([["2026-12", "won"]]);
  expect(labelled("expected")).toEqual([
    ["2026-12", "finish"],
    ["2027-01", "next"],
  ]);
});

test("no expected-finish label when nothing is left to close this month", () => {
  const points = revenuePoints({
    monthly,
    forecast: [{ ...forecast[0], expected_revenue: 0, count: 0 }, ...forecast.slice(1)],
  });
  expect(points.map((p) => labelPlace(p, "expected", "2026-12", "2027-01")).filter(Boolean)).toEqual(["next"]);
});

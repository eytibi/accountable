import { describe, expect, test } from "vitest";
import { formatMoney, formatMoneyShort, formatPercent } from "./money";

describe("formatMoney", () => {
  test("whole dollars with the currency", () => {
    expect(formatMoney(48500)).toBe("$48,500");
    expect(formatMoney(0)).toBe("$0");
    expect(formatMoney(1_032_700)).toBe("$1,032,700");
  });
  test("expected revenue is rounded only for display", () => {
    expect(formatMoney(500.05)).toBe("$500");
    expect(formatMoney(21600.5)).toBe("$21,601");
    expect(formatMoney(-0.2)).toBe("$0");
  });
});

describe("formatMoneyShort", () => {
  test("millions and thousands keep the full amount for the hover", () => {
    expect(formatMoneyShort(1_200_000)).toEqual({ short: "$1.2M", full: "$1,200,000" });
    expect(formatMoneyShort(72_300)).toEqual({ short: "$72.3k", full: "$72,300" });
    expect(formatMoneyShort(486_000)).toEqual({ short: "$486k", full: "$486,000" });
  });
  test("a fall keeps its sign", () => {
    expect(formatMoneyShort(-72_300)).toEqual({ short: "-$72.3k", full: "-$72,300" });
  });
  test("small figures stay in full", () => {
    expect(formatMoneyShort(0).short).toBe("$0");
    expect(formatMoneyShort(9_500).short).toBe("$9,500");
  });
});

test("formatPercent", () => {
  expect(formatPercent(71.4)).toBe("71%");
});

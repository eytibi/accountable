import { describe, expect, test } from "vitest";
import { followUpDue, formatDate, formatDateTime, formatLongDay, formatShortDay, isLate, relativeDue, todayISO } from "./dates";

const today = "2026-12-18";

test("dates read as 18 Dec 2026", () => {
  expect(formatDate("2026-12-18")).toBe("18 Dec 2026");
  expect(formatDate("2027-01-05")).toBe("5 Jan 2027");
  expect(formatDateTime("2026-12-18T10:42:00")).toBe("18 Dec 2026, 10:42");
  expect(formatLongDay("2026-12-18")).toBe("Friday, 18 December");
  expect(formatShortDay("2026-12-21")).toBe("Mon 21 Dec");
});

describe("relativeDue", () => {
  test("upcoming", () => {
    expect(relativeDue("2026-12-18", today)).toBe("today");
    expect(relativeDue("2026-12-19", today)).toBe("tomorrow");
    expect(relativeDue("2026-12-21", today)).toBe("in 3 days");
  });
  test("overdue", () => {
    expect(relativeDue("2026-12-17", today)).toBe("1 day overdue");
    expect(relativeDue("2026-12-16", today)).toBe("2 days overdue");
  });
  test("across a month and year end", () => {
    expect(relativeDue("2027-01-02", "2026-12-31")).toBe("in 2 days");
  });
});

describe("isLate", () => {
  test("open with a close date before today", () => {
    expect(isLate("proposal", "2026-12-17", today)).toBe(true);
  });
  test("due today is not late", () => {
    expect(isLate("proposal", "2026-12-18", today)).toBe(false);
  });
  test("won and lost deals are never late", () => {
    expect(isLate("won", "2026-01-01", today)).toBe(false);
    expect(isLate("lost", "2026-01-01", today)).toBe(false);
  });
});

test("todayISO uses the local date", () => {
  expect(todayISO(new Date(2026, 11, 18, 23, 59))).toBe("2026-12-18");
});

describe("followUpDue", () => {
  const today = "2026-12-18";
  test("says how late an overdue follow-up is", () => {
    expect(followUpDue("2026-12-17", today)).toBe("1 day");
    expect(followUpDue("2026-12-09", today)).toBe("9 days");
  });
  test("says when a coming follow-up is due", () => {
    expect(followUpDue("2026-12-18", today)).toBe("Today");
    expect(followUpDue("2026-12-21", today)).toBe("Mon 21 Dec");
  });
});

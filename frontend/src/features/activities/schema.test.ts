import { expect, test } from "vitest";
import { activitySchema, toActivityInput } from "./schema";

const good = {
  type: "call",
  description: "Talked pricing",
  occurred_at: "2026-12-18T10:15",
  follow_up_date: "",
  contact_id: "3",
  deal_id: "",
};

function errors(values: Record<string, string>) {
  const result = activitySchema.safeParse({ ...good, ...values });
  return result.success ? {} : Object.fromEntries(result.error.issues.map((i) => [i.path[0], i.message]));
}

test("accepts a contact, a deal or both", () => {
  expect(errors({})).toEqual({});
  expect(errors({ contact_id: "", deal_id: "7" })).toEqual({});
  expect(errors({ deal_id: "7", follow_up_date: "2026-12-21" })).toEqual({});
});

test("at least one link", () => {
  expect(errors({ contact_id: "", deal_id: "" })).toEqual({ contact_id: "Link it to a contact or a deal" });
});

test("messages by field", () => {
  expect(errors({ description: "  " })).toEqual({ description: "Describe what happened" });
  expect(errors({ type: "stage_change" })).toEqual({ type: "Choose note, call or email" });
  expect(errors({ occurred_at: "" })).toEqual({ occurred_at: "Enter when it happened" });
  expect(errors({ follow_up_date: "soon" })).toEqual({ follow_up_date: "Enter a follow-up date, or leave it empty" });
});

test("payload", () => {
  expect(toActivityInput({ ...good, type: "call", deal_id: "7" })).toEqual({
    type: "call",
    description: "Talked pricing",
    occurred_at: "2026-12-18T10:15:00",
    follow_up_date: null,
    contact_id: 3,
    deal_id: 7,
  });
});

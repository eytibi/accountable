import { expect, test } from "vitest";
import { dealSchema, parseWhole, toDealInput } from "./schema";

const good = {
  name: "POS upgrade",
  organization_id: "1",
  main_contact_id: "",
  stage: "proposal",
  value: "48500",
  probability: "45",
  close_date: "2027-01-20",
};

function errors(values: Record<string, string>, mode: "add" | "edit" = "add") {
  const result = dealSchema(mode).safeParse({ ...good, ...values });
  return result.success ? {} : Object.fromEntries(result.error.issues.map((i) => [i.path[0], i.message]));
}

test("accepts good input", () => {
  expect(errors({})).toEqual({});
  expect(errors({ value: "$48,500", probability: "0" })).toEqual({});
});

test("organization required when adding but not editing", () => {
  expect(errors({ organization_id: "" })).toEqual({ organization_id: "Choose an organization" });
  expect(errors({ organization_id: "" }, "edit")).toEqual({});
});

test("messages by field", () => {
  expect(errors({ name: " " })).toEqual({ name: "Enter a name" });
  expect(errors({ value: "-5" })).toEqual({ value: "Enter a whole number of dollars, such as 48500" });
  expect(errors({ value: "10.5" })).toEqual({ value: "Enter a whole number of dollars, such as 48500" });
  expect(errors({ value: "" })).toEqual({ value: "Enter a whole number of dollars, such as 48500" });
  expect(errors({ probability: "101" })).toEqual({ probability: "Enter a whole number from 0 to 100" });
  expect(errors({ probability: "x" })).toEqual({ probability: "Enter a whole number from 0 to 100" });
  expect(errors({ close_date: "" })).toEqual({ close_date: "Enter a close date" });
  expect(errors({ stage: "maybe" })).toEqual({ stage: "Choose a stage" });
});

test("payload", () => {
  expect(parseWhole("$1,200")).toBe(1200);
  expect(toDealInput({ ...good, stage: "proposal", value: "$48,500" })).toEqual({
    name: "POS upgrade",
    organization_id: 1,
    main_contact_id: null,
    stage: "proposal",
    value: 48500,
    probability: 45,
    close_date: "2027-01-20",
  });
});

test("value up to the backend's cap", () => {
  expect(errors({ value: "1000000000000" })).toEqual({});
  expect(errors({ value: "$1,000,000,000,001" })).toEqual({ value: "Must be $1,000,000,000,000 or less" });
  expect(errors({ value: "99999999999999999999999" })).toEqual({ value: "Must be $1,000,000,000,000 or less" });
});

import { expect, test } from "vitest";
import { organizationSchema, toOrganizationInput } from "./schema";

const good = { name: "Northwind Traders", website: "northwind.com", industry: "Retail", notes: "" };

function errors(values: Record<string, string>) {
  const result = organizationSchema.safeParse({ ...good, ...values });
  return result.success ? {} : Object.fromEntries(result.error.issues.map((i) => [i.path[0], i.message]));
}

test("accepts good input and blanks for optional fields", () => {
  expect(errors({})).toEqual({});
  expect(errors({ website: "", industry: "", notes: "" })).toEqual({});
  expect(errors({ website: "https://example.co.uk/path" })).toEqual({});
});

test("messages by field", () => {
  expect(errors({ name: "   " })).toEqual({ name: "Enter a name" });
  expect(errors({ website: "not a site" })).toEqual({ website: "Enter a website such as example.com" });
  expect(errors({ industry: "Space" })).toEqual({ industry: "Choose an industry from the list" });
});

test("blank optional fields go to the API as null", () => {
  expect(toOrganizationInput({ name: " Acme ", website: "", industry: "", notes: " " })).toEqual({
    name: "Acme",
    website: null,
    industry: null,
    notes: null,
  });
});

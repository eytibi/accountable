import { expect, test } from "vitest";
import { contactSchema, toContactInput } from "./schema";

const good = {
  first_name: "Priya",
  last_name: "Raman",
  email: "",
  phone: "",
  job_title: "",
  organization_id: "",
  status: "lead",
};

function errors(values: Record<string, string>) {
  const result = contactSchema.safeParse({ ...good, ...values });
  return result.success ? {} : Object.fromEntries(result.error.issues.map((i) => [i.path[0], i.message]));
}

test("accepts good input; organization and email are optional", () => {
  expect(errors({})).toEqual({});
  expect(errors({ email: "priya@acme.com", organization_id: "3", status: "customer" })).toEqual({});
});

test("messages by field", () => {
  expect(errors({ first_name: "", last_name: " " })).toEqual({
    first_name: "Enter a first name",
    last_name: "Enter a last name",
  });
  expect(errors({ email: "priya@" })).toEqual({ email: "Enter a valid email address" });
  expect(errors({ status: "vip" })).toEqual({ status: "Choose a status" });
});

test("payload", () => {
  expect(toContactInput({ ...good, status: "lead", organization_id: "4", email: " a@b.co " })).toEqual({
    first_name: "Priya",
    last_name: "Raman",
    email: "a@b.co",
    phone: null,
    job_title: null,
    organization_id: 4,
    status: "lead",
  });
});

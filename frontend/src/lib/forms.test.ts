import { expect, test, vi } from "vitest";
import { ApiError } from "../api/client";
import { applyServerErrors, idOrNull, orNull } from "./forms";

function apply(error: unknown) {
  const setError = vi.fn();
  const toastError = vi.fn();
  applyServerErrors<{ name: string; email: string }>(error, setError, toastError, ["name", "email"]);
  return { fields: setError.mock.calls.map(([field, { message }]) => [field, message]), toasts: toastError.mock.calls };
}

test("a 422 shows under the form's fields, with no toast", () => {
  const errors = { name: "Required", email: "Enter a valid email address", other: "Unknown" };
  expect(apply(new ApiError(422, "Check the fields", errors))).toEqual({
    fields: [
      ["name", "Required"],
      ["email", "Enter a valid email address"],
    ],
    toasts: [],
  });
});

test("any other error shows as a toast", () => {
  expect(apply(new ApiError(422, "That contact is elsewhere"))).toEqual({
    fields: [],
    toasts: [["That contact is elsewhere"]],
  });
  expect(apply(new ApiError(409, "Already gone"))).toEqual({ fields: [], toasts: [["Already gone"]] });
  expect(apply(new Error("internal detail"))).toEqual({ fields: [], toasts: [["Something went wrong"]] });
});

test("blank values go to the API as null", () => {
  expect([orNull(" Acme "), orNull("  "), orNull(undefined)]).toEqual(["Acme", null, null]);
  expect([idOrNull("7"), idOrNull(""), idOrNull(null)]).toEqual([7, null, null]);
});

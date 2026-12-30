import { afterEach, describe, expect, test, vi } from "vitest";
import { ApiError, NETWORK_MESSAGE, api, errorMessage } from "./client";

function respond(status: number, body?: unknown) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response(body === undefined ? null : JSON.stringify(body), { status })),
  );
}

afterEach(() => vi.unstubAllGlobals());

describe("api", () => {
  test("returns JSON and sends JSON", async () => {
    respond(200, { id: 1 });
    await expect(api("/deals/1", { method: "PATCH", body: { value: 5 } })).resolves.toEqual({ id: 1 });
    const [url, init] = (fetch as unknown as ReturnType<typeof vi.fn>).mock.calls[0];
    expect(url).toBe("/api/deals/1");
    expect(init.method).toBe("PATCH");
    expect(JSON.parse(init.body)).toEqual({ value: 5 });
  });

  test("a 204 gives undefined", async () => {
    respond(204);
    await expect(api("/deals/1", { method: "DELETE" })).resolves.toBeUndefined();
  });

  test("a 422 becomes errors by field", async () => {
    respond(422, {
      detail: "Check the highlighted fields",
      errors: { email: "Enter a valid email address", name: "Required" },
    });
    const error = (await api("/contacts", { method: "POST", body: {} }).catch((e) => e)) as ApiError;
    expect(error).toBeInstanceOf(ApiError);
    expect(error.status).toBe(422);
    expect(error.fieldErrors).toEqual({ email: "Enter a valid email address", name: "Required" });
    expect(errorMessage(error)).toBe("Check the highlighted fields");
  });

  test("a 409 or 500 becomes a message", async () => {
    respond(409, { detail: "Stage and status changes can't be deleted" });
    const conflict = await api("/activities/1", { method: "DELETE" }).catch((e) => e);
    expect(errorMessage(conflict)).toBe("Stage and status changes can't be deleted");
    respond(500);
    const crash = await api("/dashboard").catch((e) => e);
    expect(errorMessage(crash)).toBe("Something went wrong (500)");
  });

  test("a network error becomes a message for the toast", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => Promise.reject(new TypeError("Failed to fetch"))),
    );
    const error = (await api("/deals/1/move", { method: "POST", body: {} }).catch((e) => e)) as ApiError;
    expect(error.status).toBe(0);
    expect(errorMessage(error)).toBe(NETWORK_MESSAGE);
  });
});

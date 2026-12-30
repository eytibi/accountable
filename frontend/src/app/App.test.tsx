import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, test, vi } from "vitest";
import { makeDeal, stubApi } from "../test-utils";
import { App } from "./App";

afterEach(() => {
  vi.unstubAllGlobals();
  window.history.replaceState(null, "", "/");
});

test("the app opens on the dashboard, and the address follows the section", async () => {
  stubApi({ "GET /deals": [makeDeal()] });
  render(<App />);
  expect(screen.getByRole("link", { name: "Dashboard" })).toHaveAttribute("aria-current", "page");
  await userEvent.click(screen.getByRole("link", { name: "Deals" }));
  expect(await screen.findByRole("link", { name: "Renewal" })).toBeInTheDocument();
  expect(window.location.pathname).toBe("/deals");
});

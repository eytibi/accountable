import { screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { makeDeal, renderApp, stubApi } from "../test-utils";

afterEach(() => vi.unstubAllGlobals());

test("an unknown address says so", async () => {
  stubApi({});
  renderApp("/nowhere");
  expect(await screen.findByRole("heading", { name: "Page not found" })).toBeInTheDocument();
});

test("the rail goes to each section", async () => {
  stubApi({ "GET /organizations": [], "GET /contacts": [], "GET /deals": [makeDeal()] });
  const { user } = renderApp("/nowhere");
  for (const section of ["Organizations", "Contacts", "Deals", "Pipeline"]) {
    await user.click(screen.getByRole("link", { name: section }));
    expect(await screen.findByRole("heading", { level: 1, name: section })).toBeInTheDocument();
  }
});

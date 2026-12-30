/** The color mode toggle (R-GEN-8). */
import { screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { renderApp, stubApi } from "../test-utils";
import { STORAGE_KEY } from "./colorMode";

const page = document.documentElement;
const toggle = (name: string) => screen.getByRole("button", { name });

beforeEach(() => {
  stubApi({ "GET /organizations": [], "GET /contacts": [], "GET /deals": [] });
});
afterEach(() => vi.unstubAllGlobals());

test("with nothing saved, the app is in light mode and offers dark mode", () => {
  renderApp("/nowhere");
  expect(page).not.toHaveAttribute("data-theme", "dark");
  expect(toggle("Switch to dark mode")).toHaveTextContent("Dark");
});

test("switching to dark mode turns it on, saves it and offers light mode", async () => {
  const { user } = renderApp("/nowhere");
  await user.click(toggle("Switch to dark mode"));
  expect(page).toHaveAttribute("data-theme", "dark");
  expect(localStorage.getItem(STORAGE_KEY)).toBe("dark");
  expect(toggle("Switch to light mode")).toHaveTextContent("Light");
});

test("switching back to light mode is saved too", async () => {
  const { user } = renderApp("/nowhere");
  await user.click(toggle("Switch to dark mode"));
  await user.click(toggle("Switch to light mode"));
  expect(page).toHaveAttribute("data-theme", "light");
  expect(localStorage.getItem(STORAGE_KEY)).toBe("light");
  expect(toggle("Switch to dark mode")).toBeInTheDocument();
});

test("when the page opens in dark mode, the toggle offers light mode", () => {
  page.dataset.theme = "dark";
  renderApp("/nowhere");
  expect(toggle("Switch to light mode")).toBeInTheDocument();
});

test.each(["/", "/organizations", "/contacts", "/deals", "/pipeline", "/nowhere"])("the toggle is on %s", (path) => {
  renderApp(path);
  expect(toggle("Switch to dark mode")).toBeInTheDocument();
});

import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { ToastProvider, useToast } from "./Toast";

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

function Buttons() {
  const toast = useToast();
  return (
    <>
      <button onClick={() => toast.success("Deal saved")}>Save</button>
      <button onClick={() => toast.error("The database is busy")}>Fail</button>
    </>
  );
}

function setup() {
  render(
    <ToastProvider>
      <Buttons />
    </ToastProvider>,
  );
}

const press = (name: string) => fireEvent.click(screen.getByRole("button", { name }));

test("toasts are announced and go by themselves, errors staying longer", () => {
  setup();
  press("Save");
  press("Fail");
  expect(screen.getByRole("status")).toHaveTextContent("Deal savedThe database is busy");
  act(() => vi.advanceTimersByTime(3000));
  expect(screen.queryByText("Deal saved")).not.toBeInTheDocument();
  expect(screen.getByText("The database is busy")).toBeInTheDocument();
  act(() => vi.advanceTimersByTime(3000));
  expect(screen.getByRole("status")).toBeEmptyDOMElement();
});

test("only the latest three toasts show", () => {
  setup();
  press("Fail");
  for (let i = 0; i < 3; i++) press("Save");
  expect(screen.getAllByText("Deal saved")).toHaveLength(3);
  expect(screen.queryByText("The database is busy")).not.toBeInTheDocument();
});

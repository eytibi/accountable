import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, test, vi } from "vitest";
import { MemoryRouter, useLocation } from "react-router";
import { DataTable, type Column } from "./DataTable";
import { defaultOrders, nextSort, rowMatches, textMatches } from "./table";

describe("helpers", () => {
  test("search matches any text column without regard to case", () => {
    expect(textMatches("Northwind Traders", "north")).toBe(true);
    expect(textMatches("Northwind Traders", "TRADERS")).toBe(true);
    expect(textMatches("Northwind Traders", "acme")).toBe(false);
    expect(textMatches(null, "x")).toBe(false);
    expect(textMatches("anything", "  ")).toBe(true);
    const row = { name: "Acme", industry: "Retail" };
    expect(rowMatches(row, "retail", [(r) => r.name, (r) => r.industry])).toBe(true);
  });

  test("sort cycles ascending, descending, default", () => {
    let state = nextSort(null, "name");
    expect(state).toEqual({ id: "name", desc: false });
    state = nextSort(state, "name");
    expect(state).toEqual({ id: "name", desc: true });
    expect(nextSort(state, "name")).toBeNull();
    expect(nextSort({ id: "name", desc: true }, "value")).toEqual({ id: "value", desc: false });
  });

  test("deals closing on the same day go by name", () => {
    const deals = ["b", "A"].map((name) => ({ name, close_date: "2027-01-15" }));
    expect(deals.sort(defaultOrders.byCloseDate).map((d) => d.name)).toEqual(["A", "b"]);
  });

  test("default orders: by name, and deals by close date", () => {
    const orgs = [{ name: "beta" }, { name: "Alpha" }, { name: "gamma" }];
    expect([...orgs].sort(defaultOrders.byName).map((o) => o.name)).toEqual(["Alpha", "beta", "gamma"]);
    const deals = [
      { name: "B", close_date: "2027-02-01" },
      { name: "A", close_date: "2026-12-10" },
      { name: "C", close_date: "2027-01-15" },
    ];
    expect([...deals].sort(defaultOrders.byCloseDate).map((d) => d.name)).toEqual(["A", "C", "B"]);
  });
});

interface Row {
  id: number;
  name: string;
  industry: string | null;
  value: number;
}

const rows: Row[] = [
  { id: 1, name: "Northwind Traders", industry: "Retail", value: 48_000 },
  { id: 2, name: "acme", industry: "Software", value: 5_000 },
  { id: 3, name: "Halden Logistics", industry: null, value: 72_000 },
];

const columns: Column<Row>[] = [
  { id: "name", header: "Name", value: (r) => r.name },
  { id: "industry", header: "Industry", value: (r) => r.industry },
  { id: "value", header: "Open value", value: (r) => r.value, numeric: true },
];

function CurrentPath() {
  return <output data-testid="path">{useLocation().pathname}</output>;
}

function setup(extra: Partial<Parameters<typeof DataTable<Row>>[0]> = {}) {
  const props = {
    label: "Organizations",
    rows,
    columns,
    defaultOrder: defaultOrders.byName,
    rowName: (r: Row) => r.name,
    rowHref: (r: Row) => `/organizations/${r.id}`,
    onEdit: vi.fn(),
    onDelete: vi.fn(),
    onAdd: vi.fn(),
    addLabel: "Add organization",
    emptyLine: "No organizations yet.",
    ...extra,
  };
  render(
    <MemoryRouter>
      <DataTable<Row> {...props} />
      <CurrentPath />
    </MemoryRouter>,
  );
  return props;
}

const names = () =>
  within(screen.getByRole("table"))
    .getAllByRole("row")
    .slice(1)
    .map((r) => within(r).getAllByRole("cell")[0].textContent);

describe("DataTable", () => {
  test("starts in the default order", () => {
    setup();
    expect(names()).toEqual(["acme", "Halden Logistics", "Northwind Traders"]);
  });

  test("filters as the user types", async () => {
    const user = userEvent.setup();
    setup();
    await user.type(screen.getByRole("searchbox"), "RETAIL");
    expect(names()).toEqual(["Northwind Traders"]);
  });

  test("clicking a heading sorts, again reverses, a third time restores the default", async () => {
    const user = userEvent.setup();
    setup();
    const heading = screen.getByRole("button", { name: "Open value" });
    await user.click(heading);
    expect(names()).toEqual(["acme", "Northwind Traders", "Halden Logistics"]);
    expect(screen.getByRole("columnheader", { name: /Open value/ })).toHaveAttribute("aria-sort", "ascending");
    await user.click(heading);
    expect(names()).toEqual(["Halden Logistics", "Northwind Traders", "acme"]);
    expect(screen.getByRole("columnheader", { name: /Open value/ })).toHaveAttribute("aria-sort", "descending");
    await user.click(heading);
    expect(names()).toEqual(["acme", "Halden Logistics", "Northwind Traders"]);
    expect(screen.getByRole("columnheader", { name: /Open value/ })).not.toHaveAttribute("aria-sort");
  });

  test("empty values sort last", async () => {
    const user = userEvent.setup();
    setup();
    await user.click(screen.getByRole("button", { name: "Industry" }));
    expect(names().at(-1)).toBe("Halden Logistics");
  });

  test("an empty result says so and offers to clear", async () => {
    const user = userEvent.setup();
    setup();
    await user.type(screen.getByRole("searchbox"), "zzz");
    expect(screen.getByText("Nothing matches “zzz”.")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Clear search" }));
    expect(names()).toHaveLength(3);
  });

  test("an empty filter offers to clear it", async () => {
    const user = userEvent.setup();
    const onClearFilter = vi.fn();
    setup({ rows: rows.filter(() => false).concat(), filterActive: true, onClearFilter });
    await user.click(screen.getByRole("button", { name: "Clear filter" }));
    expect(onClearFilter).toHaveBeenCalled();
  });

  test("row actions", async () => {
    const user = userEvent.setup();
    const props = setup();
    await user.click(screen.getByRole("button", { name: "Edit acme" }));
    expect(props.onEdit).toHaveBeenCalledWith(rows[1]);
    expect(screen.getByTestId("path")).toHaveTextContent(/^\/$/);
    await user.click(screen.getByRole("button", { name: "Delete acme" }));
    expect(props.onDelete).toHaveBeenCalledWith(rows[1]);
    await user.click(screen.getByRole("link", { name: "acme" }));
    expect(screen.getByTestId("path")).toHaveTextContent(`/organizations/${rows[1].id}`);
    await user.click(screen.getByRole("button", { name: "Add organization" }));
    expect(props.onAdd).toHaveBeenCalled();
  });

  test("clicking a cell opens the row's record", async () => {
    const user = userEvent.setup();
    setup();
    await user.click(screen.getByRole("cell", { name: "Retail" }));
    expect(screen.getByTestId("path")).toHaveTextContent("/organizations/1");
  });

  test("each row's name is a link the keyboard can reach and open", async () => {
    const user = userEvent.setup();
    setup();
    const link = screen.getByRole("link", { name: "Halden Logistics" });
    expect(link).toHaveAttribute("href", "/organizations/3");
    link.focus();
    await user.keyboard("{Enter}");
    expect(screen.getByTestId("path")).toHaveTextContent("/organizations/3");
  });

  test("numbers aren't searched", async () => {
    const user = userEvent.setup();
    setup();
    await user.type(screen.getByRole("searchbox"), "48000");
    expect(screen.getByText("Nothing matches “48000”.")).toBeInTheDocument();
  });

  test("a search within a filter clears both", async () => {
    const user = userEvent.setup();
    const onClearFilter = vi.fn();
    setup({ filterActive: true, onClearFilter });
    await user.type(screen.getByRole("searchbox"), "zzz");
    await user.click(screen.getByRole("button", { name: "Clear search and filter" }));
    expect(onClearFilter).toHaveBeenCalledOnce();
    expect(screen.getByRole("searchbox")).toHaveValue("");
    expect(names()).toHaveLength(3);
  });

  test("with no records it shows the empty line", () => {
    setup({ rows: [] });
    expect(screen.getByText("No organizations yet.")).toBeInTheDocument();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
  });
});

import {
  columnFilteringFeature,
  createColumnHelper,
  createFilteredRowModel,
  createSortedRowModel,
  globalFilteringFeature,
  rowSortingFeature,
  tableFeatures,
  useTable,
  type SortingState,
} from "@tanstack/react-table";
import { ArrowDown, ArrowUp, Pencil, Plus, Search, Trash2 } from "lucide-react";
import { useMemo, useState, type ReactNode } from "react";
import { Button } from "../Button";
import { EmptyState } from "../EmptyState";
import { compareValues, nextSort, textMatches } from "./table";

export interface Column<T> {
  id: string;
  header: string;
  /** The value used to sort and search. */
  value: (row: T) => string | number | null | undefined;
  /** How the cell looks; the value as text when left out. */
  cell?: (row: T) => ReactNode;
  numeric?: boolean;
  /** Searched by the search box. Text columns are, numbers aren't, unless this says so. */
  searchable?: boolean;
  /** The text the search box matches, when it differs from the sort value (a stage's name, say). */
  search?: (row: T) => string | null | undefined;
  className?: string;
}

const features = tableFeatures({
  rowSortingFeature,
  columnFilteringFeature,
  globalFilteringFeature,
  filteredRowModel: createFilteredRowModel(),
  sortedRowModel: createSortedRowModel(),
});

export function DataTable<T extends { id: number }>({
  label,
  rows,
  columns,
  defaultOrder,
  rowName,
  onOpen,
  onEdit,
  onDelete,
  onAdd,
  addLabel,
  searchPlaceholder = "Search",
  toolbar,
  filterActive = false,
  onClearFilter,
  emptyLine,
}: {
  label: string;
  rows: T[];
  columns: Column<T>[];
  defaultOrder: (a: T, b: T) => number;
  rowName: (row: T) => string;
  onOpen: (row: T) => void;
  onEdit: (row: T) => void;
  onDelete: (row: T) => void;
  onAdd: () => void;
  addLabel: string;
  searchPlaceholder?: string;
  toolbar?: ReactNode;
  filterActive?: boolean;
  onClearFilter?: () => void;
  emptyLine: string;
}) {
  const [search, setSearch] = useState("");
  const [sorting, setSorting] = useState<SortingState>([]);

  const data = useMemo(() => [...rows].sort(defaultOrder), [rows, defaultOrder]);
  const tableColumns = useMemo(() => {
    const helper = createColumnHelper<typeof features, T>();
    return helper.columns(
      columns.map((col) =>
        helper.accessor((row: T) => col.value(row) ?? undefined, {
          id: col.id,
          header: col.header,
          sortUndefined: "last",
          sortFn: (a, b, id) => compareValues(a.getValue(id), b.getValue(id)),
        }),
      ),
    );
  }, [columns]);

  const byId = useMemo(() => Object.fromEntries(columns.map((c) => [c.id, c])) as Record<string, Column<T>>, [columns]);
  const searchable = useMemo(
    () => new Set(columns.filter((c) => c.searchable ?? (!c.numeric || c.search !== undefined)).map((c) => c.id)),
    [columns],
  );
  const table = useTable({
    features,
    columns: tableColumns,
    data,
    state: { sorting, globalFilter: search },
    onSortingChange: setSorting,
    onGlobalFilterChange: setSearch,
    globalFilterFn: (row, columnId, query) => {
      const col = byId[columnId];
      const text = col?.search ? col.search(row.original) : row.getValue(columnId);
      return textMatches(text, String(query));
    },
    getColumnCanGlobalFilter: (column) => searchable.has(column.id),
    getRowId: (row) => String(row.id),
  });

  const visible = table.getRowModel().rows;
  const current = sorting[0] ?? null;
  const searching = search.trim() !== "";

  function clear() {
    setSearch("");
    onClearFilter?.();
  }

  return (
    <div className="table-panel">
      <div className="toolbar">
        <div className="search">
          <Search size={16} aria-hidden />
          <input
            className="input"
            type="search"
            placeholder={searchPlaceholder}
            aria-label={`Search ${label.toLowerCase()}`}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        {toolbar}
        <span className="spacer" />
        <Button variant="primary" icon={<Plus size={16} aria-hidden />} onClick={onAdd}>
          {addLabel}
        </Button>
      </div>
      {rows.length === 0 && !searching && !filterActive ? (
        <EmptyState line={emptyLine} />
      ) : visible.length === 0 ? (
        <EmptyState
          line={searching ? `Nothing matches “${search.trim()}”.` : "Nothing matches this filter."}
          action={
            <Button onClick={clear}>{searching && filterActive ? "Clear search and filter" : searching ? "Clear search" : "Clear filter"}</Button>
          }
        />
      ) : (
        <div className="table-scroll">
          <table className="data" aria-label={label}>
            <thead>
              <tr>
                {columns.map((col) => {
                  const sorted = current?.id === col.id ? (current.desc ? "descending" : "ascending") : undefined;
                  return (
                    <th key={col.id} className={col.numeric ? "right" : undefined} aria-sort={sorted}>
                      <button
                        type="button"
                        onClick={() => {
                          const next = nextSort(current, col.id);
                          setSorting(next ? [next] : []);
                        }}
                      >
                        {col.header}
                        {sorted === "ascending" && <ArrowUp size={13} aria-hidden />}
                        {sorted === "descending" && <ArrowDown size={13} aria-hidden />}
                      </button>
                    </th>
                  );
                })}
                <th className="actions">
                  <span className="visually-hidden">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {visible.map((row) => {
                const original = row.original;
                return (
                  <tr key={row.id} onClick={() => onOpen(original)} data-row-name={rowName(original)}>
                    {columns.map((col, i) => {
                      const content = col.cell ? col.cell(original) : (col.value(original) ?? "");
                      return (
                        <td key={col.id} className={[col.numeric && "num", col.className].filter(Boolean).join(" ") || undefined}>
                          {i === 0 ? (
                            <a
                              className="primary-cell"
                              href="#"
                              onClick={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                                onOpen(original);
                              }}
                            >
                              {content}
                            </a>
                          ) : (
                            content
                          )}
                        </td>
                      );
                    })}
                    <td className="actions">
                      <div className="row-actions">
                        <button
                          type="button"
                          className="btn btn-ghost"
                          aria-label={`Edit ${rowName(original)}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            onEdit(original);
                          }}
                        >
                          <Pencil size={15} aria-hidden />
                        </button>
                        <button
                          type="button"
                          className="btn btn-ghost"
                          aria-label={`Delete ${rowName(original)}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            onDelete(original);
                          }}
                        >
                          <Trash2 size={15} aria-hidden />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

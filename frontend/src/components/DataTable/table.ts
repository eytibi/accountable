/** Pure helpers behind DataTable: search, the 3-click sort, and default orders (R-TBL-1, R-TBL-2, R-TBL-5). */

export interface SortState {
  id: string;
  desc: boolean;
}

/** Ascending, then descending, then back to the default order. */
export function nextSort(current: SortState | null, columnId: string): SortState | null {
  if (!current || current.id !== columnId) return { id: columnId, desc: false };
  if (!current.desc) return { id: columnId, desc: true };
  return null;
}

/** Matches any text without regard to case. Empty search matches everything. */
export function textMatches(value: unknown, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  if (value === null || value === undefined) return false;
  return String(value).toLowerCase().includes(q);
}

export function rowMatches<T>(row: T, query: string, texts: ((row: T) => unknown)[]): boolean {
  if (!query.trim()) return true;
  return texts.some((text) => textMatches(text(row), query));
}

const collator = new Intl.Collator("en", { sensitivity: "base", numeric: true });

/** Compares two cell values: text by locale without case, numbers and ISO dates in order. */
export function compareValues(a: unknown, b: unknown): number {
  if (typeof a === "number" && typeof b === "number") return a - b;
  return collator.compare(String(a ?? ""), String(b ?? ""));
}

export const defaultOrders = {
  byName: <T extends { name: string }>(a: T, b: T) => compareValues(a.name, b.name),
  byCloseDate: <T extends { close_date: string; name: string }>(a: T, b: T) =>
    compareValues(a.close_date, b.close_date) || compareValues(a.name, b.name),
};

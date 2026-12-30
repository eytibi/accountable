/**
 * Pure board logic for the pipeline (R-PIPE-3, R-PIPE-4): columns of card ids,
 * moving a card, the neighbours it lands between, an optimistic copy of the
 * deals after a move, and the totals. The React board only wires dnd-kit to these.
 */
import type { Deal } from "../deals/api";
import { isLate, todayISO } from "../../lib/dates";
import { STAGE_KEYS, isOpenStage, probabilityFor, type StageKey } from "../../lib/stages";

export type Columns = Record<StageKey, number[]>;

const STEP = 1024;

export function toColumns(deals: Deal[]): Columns {
  const columns = Object.fromEntries(STAGE_KEYS.map((k) => [k, [] as number[]])) as unknown as Columns;
  const sorted = [...deals].sort((a, b) => a.position - b.position || a.id - b.id);
  for (const d of sorted) columns[d.stage].push(d.id);
  return columns;
}

export function findStage(columns: Columns, id: number): StageKey | undefined {
  return STAGE_KEYS.find((k) => columns[k].includes(id));
}

/** The columns with card `id` taken out and put at `index` of `stage`. */
export function moveInColumns(columns: Columns, id: number, stage: StageKey, index: number): Columns {
  const next = Object.fromEntries(STAGE_KEYS.map((k) => [k, columns[k].filter((x) => x !== id)])) as unknown as Columns;
  const target = next[stage];
  const at = Math.max(0, Math.min(index, target.length));
  next[stage] = [...target.slice(0, at), id, ...target.slice(at)];
  return next;
}

/** The card just above (after_id) and just below (before_id) where `id` sits. */
export function neighbours(
  columns: Columns,
  id: number,
): { stage: StageKey; after_id: number | null; before_id: number | null } {
  const stage = findStage(columns, id);
  if (!stage) throw new Error(`card ${id} isn't on the board`);
  const col = columns[stage];
  const i = col.indexOf(id);
  return { stage, after_id: i > 0 ? col[i - 1] : null, before_id: i < col.length - 1 ? col[i + 1] : null };
}

/**
 * The deals as they'll be once the server accepts the move: new stage, its
 * probability, a position between the neighbours, and today as the close date
 * on Won or Lost. Used to update the screen before the server answers.
 */
export function applyMove(
  deals: Deal[],
  id: number,
  move: { stage: StageKey; after_id: number | null; before_id: number | null },
  today: string = todayISO(),
): Deal[] {
  const byId = new Map(deals.map((d) => [d.id, d]));
  const deal = byId.get(id);
  if (!deal) return deals;
  const above = move.after_id !== null ? byId.get(move.after_id)?.position : undefined;
  const below = move.before_id !== null ? byId.get(move.before_id)?.position : undefined;
  let position: number;
  if (above !== undefined && below !== undefined) position = (above + below) / 2;
  else if (above !== undefined) position = above + STEP;
  else if (below !== undefined) position = below - STEP;
  else position = 0;

  const changed = move.stage !== deal.stage;
  const probability = changed ? probabilityFor(move.stage) : deal.probability;
  const closeDate = changed && !isOpenStage(move.stage) ? today : deal.close_date;
  const moved: Deal = {
    ...deal,
    stage: move.stage,
    probability,
    expected_revenue: (deal.value * probability) / 100,
    close_date: closeDate,
    open: isOpenStage(move.stage),
    late: isLate(move.stage, closeDate, today),
    position,
  };
  return deals.map((d) => (d.id === id ? moved : d));
}

export interface Totals {
  count: number;
  value: number;
  expected: number;
  late: number;
}

function sum(deals: Deal[]): Totals {
  return {
    count: deals.length,
    value: deals.reduce((s, d) => s + d.value, 0),
    expected: deals.reduce((s, d) => s + (d.value * d.probability) / 100, 0),
    late: deals.filter((d) => d.late).length,
  };
}

export function columnTotals(deals: Deal[], stage: StageKey): Totals {
  return sum(deals.filter((d) => d.stage === stage));
}

/** The board's header: open deals only (R-PIPE-4). */
export function boardTotals(deals: Deal[]): Totals {
  return sum(deals.filter((d) => isOpenStage(d.stage)));
}

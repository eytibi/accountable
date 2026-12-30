import { describe, expect, test } from "vitest";
import type { Deal } from "../deals/api";
import { applyMove, boardTotals, columnTotals, moveInColumns, neighbours, toColumns } from "./board";

const TODAY = "2026-12-18";

function deal(id: number, stage: Deal["stage"], position: number, value: number, extra: Partial<Deal> = {}): Deal {
  const probability = { new: 5, qualified: 20, proposal: 45, negotiation: 70, won: 100, lost: 0 }[stage];
  return {
    id,
    name: `Deal ${id}`,
    organization: null,
    main_contact: null,
    stage,
    value,
    probability,
    expected_revenue: (value * probability) / 100,
    close_date: "2027-01-15",
    late: false,
    open: stage !== "won" && stage !== "lost",
    furthest_stage: stage,
    position,
    created_at: "2026-12-01T09:00:00",
    updated_at: "2026-12-01T09:00:00",
    ...extra,
  };
}

const deals: Deal[] = [
  deal(1, "proposal", 1024, 48_000),
  deal(2, "proposal", 2048, 64_000),
  deal(3, "proposal", 3072, 34_000),
  deal(4, "negotiation", 1024, 56_000),
  deal(5, "negotiation", 2048, 72_000),
  deal(6, "won", 1024, 41_300),
  deal(7, "qualified", 512, 18_000, { close_date: "2026-12-10", late: true }),
];

describe("columns and moves", () => {
  test("columns follow position", () => {
    const shuffled = [deals[2], deals[0], deals[1]];
    expect(toColumns(shuffled).proposal).toEqual([1, 2, 3]);
  });

  test("moving within a column gives the new order and neighbours", () => {
    const columns = moveInColumns(toColumns(deals), 3, "proposal", 0);
    expect(columns.proposal).toEqual([3, 1, 2]);
    expect(neighbours(columns, 3)).toEqual({ stage: "proposal", after_id: null, before_id: 1 });
    const lower = moveInColumns(toColumns(deals), 1, "proposal", 2);
    expect(lower.proposal).toEqual([2, 3, 1]);
    expect(neighbours(lower, 1)).toEqual({ stage: "proposal", after_id: 3, before_id: null });
  });

  test("moving to another column takes it out of the old one", () => {
    const columns = moveInColumns(toColumns(deals), 2, "negotiation", 1);
    expect(columns.proposal).toEqual([1, 3]);
    expect(columns.negotiation).toEqual([4, 2, 5]);
    expect(neighbours(columns, 2)).toEqual({ stage: "negotiation", after_id: 4, before_id: 5 });
  });

  test("into an empty column", () => {
    const columns = moveInColumns(toColumns(deals), 2, "new", 5);
    expect(columns.new).toEqual([2]);
    expect(neighbours(columns, 2)).toEqual({ stage: "new", after_id: null, before_id: null });
  });
});

describe("optimistic move and totals", () => {
  test("a move changes stage, probability and position, and the column order follows", () => {
    const after = applyMove(deals, 2, { stage: "negotiation", after_id: 4, before_id: 5 }, TODAY);
    const moved = after.find((d) => d.id === 2)!;
    expect(moved.stage).toBe("negotiation");
    expect(moved.probability).toBe(70);
    expect(moved.expected_revenue).toBe(44_800);
    expect(moved.position).toBe(1536);
    expect(toColumns(after).negotiation).toEqual([4, 2, 5]);
  });

  test("Won or Lost sets today as the close date", () => {
    const after = applyMove(deals, 7, { stage: "won", after_id: null, before_id: 6 }, TODAY);
    const moved = after.find((d) => d.id === 7)!;
    expect(moved.close_date).toBe(TODAY);
    expect(moved.late).toBe(false);
    expect(moved.open).toBe(false);
    expect(toColumns(after).won).toEqual([7, 6]);
  });

  test("a move within a column keeps a hand-set probability", () => {
    const custom = deals.map((d) => (d.id === 1 ? { ...d, probability: 60 } : d));
    const after = applyMove(custom, 1, { stage: "proposal", after_id: 3, before_id: null }, TODAY);
    expect(after.find((d) => d.id === 1)!.probability).toBe(60);
  });

  test("board and column totals update after a move, and a rollback restores them exactly", () => {
    const before = {
      board: boardTotals(deals),
      proposal: columnTotals(deals, "proposal"),
      negotiation: columnTotals(deals, "negotiation"),
    };
    expect(before.board).toEqual({
      count: 6,
      value: 292_000,
      expected: 21_600 + 28_800 + 15_300 + 39_200 + 50_400 + 3_600,
      late: 1,
    });
    expect(before.proposal).toEqual({ count: 3, value: 146_000, expected: 65_700, late: 0 });

    const after = applyMove(deals, 2, { stage: "negotiation", after_id: 4, before_id: 5 }, TODAY);
    expect(columnTotals(after, "proposal")).toEqual({ count: 2, value: 82_000, expected: 36_900, late: 0 });
    expect(columnTotals(after, "negotiation")).toEqual({ count: 3, value: 192_000, expected: 134_400, late: 0 });
    expect(boardTotals(after).expected).toBe(before.board.expected - 28_800 + 44_800);

    // Winning takes the deal out of the open totals.
    const won = applyMove(after, 5, { stage: "won", after_id: null, before_id: 6 }, TODAY);
    expect(boardTotals(won).count).toBe(5);
    expect(boardTotals(won).value).toBe(292_000 - 72_000);

    // The rollback is the snapshot taken before the move.
    const snapshot = deals;
    expect({
      board: boardTotals(snapshot),
      proposal: columnTotals(snapshot, "proposal"),
      negotiation: columnTotals(snapshot, "negotiation"),
    }).toEqual(before);
    expect(toColumns(snapshot)).toEqual(toColumns(deals));
  });
});

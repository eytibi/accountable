import { useDroppable } from "@dnd-kit/core";
import { SortableContext, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { Plus } from "lucide-react";
import { useState } from "react";
import { formatMoney } from "../../lib/money";
import { stage as stageMeta, type StageKey } from "../../lib/stages";
import type { Deal } from "../deals/api";
import type { Totals } from "./board";
import { DealCard, MiniCard } from "./DealCard";

function Header({ stage, totals, compact }: { stage: StageKey; totals: Totals; compact?: boolean }) {
  const meta = stageMeta(stage);
  return (
    <div
      className="head"
      style={{ background: meta.fill, color: meta.textColor }}
      data-light={meta.textColor === "var(--on-fill)" || undefined}
    >
      <div className="r1">
        <h2>{meta.name}</h2>
        <span className="n" aria-label={`${totals.count} deals`}>
          {totals.count}
        </span>
      </div>
      <div className="r2">
        <span data-testid="column-value">{formatMoney(totals.value)}</span>
        {!compact && <span data-testid="column-expected">{formatMoney(totals.expected)} exp.</span>}
      </div>
    </div>
  );
}

/** One open stage: header with totals, its cards in order, and "+ Add deal" (R-PIPE-1, R-PIPE-5). */
export function Column({
  stage,
  deals,
  totals,
  onAdd,
  onOpen,
}: {
  stage: StageKey;
  deals: Deal[];
  totals: Totals;
  onAdd: (stage: StageKey) => void;
  onOpen: (deal: Deal) => void;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: `column:${stage}` });
  return (
    <section className="col" aria-label={`${stageMeta(stage).name} column`} data-stage={stage}>
      <Header stage={stage} totals={totals} />
      <SortableContext id={stage} items={deals.map((d) => d.id)} strategy={verticalListSortingStrategy}>
        <div ref={setNodeRef} className={`cards${isOver ? " over" : ""}`}>
          {deals.map((d) => (
            <DealCard key={d.id} deal={d} onOpen={onOpen} />
          ))}
          {deals.length === 0 && <p className="drop-hint">Drop a deal here</p>}
        </div>
      </SortableContext>
      <button
        type="button"
        className="add"
        onClick={() => onAdd(stage)}
        aria-label={`Add deal to ${stageMeta(stage).name}`}
      >
        <Plus size={15} aria-hidden />
        Add deal
      </button>
    </section>
  );
}

const SHOWN = 3;

/** Won or Lost: compact one-line cards, the first few, then "9 more" (R-PIPE-1). */
export function ClosedColumn({
  stage,
  deals,
  totals,
  activeId,
  onOpen,
}: {
  stage: "won" | "lost";
  deals: Deal[];
  totals: Totals;
  activeId: number | null;
  onOpen: (deal: Deal) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const { setNodeRef, isOver } = useDroppable({ id: `column:${stage}` });
  const activeIndex = activeId === null ? -1 : deals.findIndex((d) => d.id === activeId);
  const limit = expanded ? deals.length : Math.max(SHOWN, activeIndex + 1);
  const shown = deals.slice(0, limit);
  const hidden = deals.length - shown.length;
  return (
    <section className="col" aria-label={`${stageMeta(stage).name} column`} data-stage={stage}>
      <Header stage={stage} totals={totals} compact />
      <SortableContext id={stage} items={shown.map((d) => d.id)} strategy={verticalListSortingStrategy}>
        <div ref={setNodeRef} className={`cards${isOver ? " over" : ""}`}>
          {shown.map((d) => (
            <MiniCard key={d.id} deal={d} onOpen={onOpen} />
          ))}
          {deals.length === 0 && <p className="drop-hint">Drop a deal here</p>}
        </div>
      </SortableContext>
      {hidden > 0 && (
        <button type="button" className="more" onClick={() => setExpanded(true)}>
          {hidden} more
        </button>
      )}
      {expanded && deals.length > SHOWN && (
        <button type="button" className="more" onClick={() => setExpanded(false)}>
          Show fewer
        </button>
      )}
    </section>
  );
}

import {
  closestCorners,
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
  type KeyboardCoordinateGetter,
  type UniqueIdentifier,
} from "@dnd-kit/core";
import { sortableKeyboardCoordinates } from "@dnd-kit/sortable";
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router";
import { OPEN_STAGES, stageName, type StageKey } from "../../lib/stages";
import type { Deal } from "../deals/api";
import { columnTotals, findStage, moveInColumns, neighbours, toColumns, type Columns } from "./board";
import { ClosedColumn, Column } from "./Column";
import { CardBody } from "./DealCard";
import { useMoveDeal } from "./useMoveDeal";

const COLUMN_PREFIX = "column:";

interface Drag {
  id: number;
  start: Columns;
  columns: Columns;
}

/** Left and right go to the next column; Won and Lost are stacked, so both sit right of Negotiation. */
const ROW: StageKey[] = [...OPEN_STAGES, "won"];
function sideways(stage: StageKey, direction: "left" | "right"): StageKey | undefined {
  if (stage === "lost") return direction === "left" ? "negotiation" : undefined;
  const i = ROW.indexOf(stage);
  return ROW[direction === "left" ? i - 1 : i + 1];
}

/**
 * The board: four open columns sharing the width, then Won and Lost stacked
 * (R-PIPE-1). Pointer and keyboard dragging (R-PIPE-3, R-GEN-6).
 */
export function Board({ deals, onAdd }: { deals: Deal[]; onAdd: (stage: StageKey) => void }) {
  const navigate = useNavigate();
  const move = useMoveDeal();
  const [drag, setDrag] = useState<Drag | null>(null);
  const dragged = useRef(false);

  // Follow the data, except mid-drag, when the board shows where the card would land.
  const saved = useMemo(() => toColumns(deals), [deals]);
  const columns = drag?.columns ?? saved;
  const activeId = drag?.id ?? null;

  const byId = useMemo(() => new Map(deals.map((d) => [d.id, d])), [deals]);
  const columnsRef = useRef(columns);
  useLayoutEffect(() => {
    columnsRef.current = columns;
  }, [columns]);
  // Up and down move within a column; left and right jump to the next column (R-GEN-6).
  const coordinateGetter = useMemo<KeyboardCoordinateGetter>(
    () => (event, args) => {
      const { active, collisionRect, droppableRects } = args.context;
      if ((event.code === "ArrowRight" || event.code === "ArrowLeft") && active && collisionRect) {
        event.preventDefault();
        const from = findStage(columnsRef.current, Number(active.id));
        const to = from && sideways(from, event.code === "ArrowRight" ? "right" : "left");
        const rect = to && droppableRects.get(`${COLUMN_PREFIX}${to}`);
        return rect ? { x: rect.left + 6, y: rect.top + 2 } : undefined;
      }
      return sortableKeyboardCoordinates(event, args);
    },
    [],
  );
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter }),
  );

  function containerOf(id: UniqueIdentifier, cols: Columns = columns): StageKey | undefined {
    if (typeof id === "string" && id.startsWith(COLUMN_PREFIX)) return id.slice(COLUMN_PREFIX.length) as StageKey;
    return findStage(cols, Number(id));
  }

  function onDragStart({ active }: DragStartEvent) {
    dragged.current = true;
    setDrag({ id: Number(active.id), start: columns, columns });
  }

  function onDragOver({ active, over }: DragOverEvent) {
    if (!over) return;
    const id = Number(active.id);
    setDrag((current) => {
      if (!current) return current;
      const cols = current.columns;
      const from = containerOf(active.id, cols);
      const to = containerOf(over.id, cols);
      if (!from || !to || from === to) return current;
      const target = cols[to];
      const overIsColumn = typeof over.id === "string";
      let index = target.length;
      if (!overIsColumn) {
        const overIndex = target.indexOf(Number(over.id));
        const translated = active.rect.current.translated;
        const below = translated
          ? translated.top + translated.height / 2 > over.rect.top + over.rect.height / 2
          : false;
        index = overIndex + (below ? 1 : 0);
      }
      return { ...current, columns: moveInColumns(cols, id, to, index) };
    });
  }

  function endDrag() {
    setDrag(null);
    window.setTimeout(() => (dragged.current = false), 0);
  }

  function finish(cols: Columns, id: number) {
    endDrag();
    if (!drag) return;
    const landed = neighbours(cols, id);
    const was = neighbours(drag.start, id);
    if (landed.stage === was.stage && landed.after_id === was.after_id && landed.before_id === was.before_id) return;
    move(id, landed);
  }

  function onDragEnd({ active, over }: DragEndEvent) {
    const id = Number(active.id);
    if (!over) return endDrag();
    let cols = columns;
    const stage = containerOf(active.id);
    if (stage && typeof over.id === "number" && over.id !== id && containerOf(over.id) === stage) {
      cols = moveInColumns(cols, id, stage, cols[stage].indexOf(over.id));
    }
    finish(cols, id);
  }

  const open = (deal: Deal) => {
    if (!dragged.current) navigate(`/deals/${deal.id}`);
  };

  // The board shows the order from `columns` (which moves mid-drag), with each deal's data.
  const list = (stage: StageKey) => columns[stage].map((id) => byId.get(id)).filter((d): d is Deal => d !== undefined);
  const active = activeId !== null ? byId.get(activeId) : undefined;

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCorners}
      onDragStart={onDragStart}
      onDragOver={onDragOver}
      onDragEnd={onDragEnd}
      onDragCancel={endDrag}
      accessibility={{
        screenReaderInstructions: {
          draggable:
            "To move a deal, press space or enter. Use the arrow keys to move it, then press space or enter to drop it, or escape to cancel.",
        },
        announcements: {
          onDragStart: ({ active }) => `Picked up ${byId.get(Number(active.id))?.name ?? "deal"}.`,
          onDragOver: ({ active, over }) => {
            const stage = over ? containerOf(over.id) : undefined;
            return `${byId.get(Number(active.id))?.name ?? "Deal"} is over ${stage ? stageName(stage) : "no column"}.`;
          },
          onDragEnd: ({ active, over }) => {
            const stage = over ? containerOf(over.id) : undefined;
            return `${byId.get(Number(active.id))?.name ?? "Deal"} dropped${stage ? ` in ${stageName(stage)}` : ""}.`;
          },
          onDragCancel: ({ active }) => `Move of ${byId.get(Number(active.id))?.name ?? "deal"} cancelled.`,
        },
      }}
    >
      <div className="board">
        {OPEN_STAGES.map((stage) => (
          <Column
            key={stage}
            stage={stage}
            deals={list(stage)}
            totals={columnTotals(deals, stage)}
            onAdd={onAdd}
            onOpen={open}
          />
        ))}
        <div className="closed">
          <ClosedColumn
            stage="won"
            deals={list("won")}
            totals={columnTotals(deals, "won")}
            activeId={activeId}
            onOpen={open}
          />
          <ClosedColumn
            stage="lost"
            deals={list("lost")}
            totals={columnTotals(deals, "lost")}
            activeId={activeId}
            onOpen={open}
          />
        </div>
      </div>
      <DragOverlay dropAnimation={null}>
        {active ? (
          <article className={`card dragging${active.late ? " late" : ""}`}>
            <CardBody deal={active} />
          </article>
        ) : null}
      </DragOverlay>
    </DndContext>
  );
}

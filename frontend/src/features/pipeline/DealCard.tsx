import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { Link } from "react-router";
import { LateTag } from "../../components/Tag";
import { formatDate } from "../../lib/dates";
import { formatMoney } from "../../lib/money";
import type { Deal } from "../deals/api";

export function CardBody({ deal }: { deal: Deal }) {
  return (
    <>
      <div className="top">
        <Link className="n" to={`/deals/${deal.id}`} draggable={false} onClick={(e) => e.stopPropagation()}>
          {deal.name}
        </Link>
        <span className="v">{formatMoney(deal.value)}</span>
      </div>
      <div className="o">{deal.organization?.name ?? "No organization"}</div>
      <div className="b">
        <span className="p">
          {deal.late && <LateTag />}
          <span>{deal.probability}%</span>
        </span>
        <span className="d">{formatDate(deal.close_date)}</span>
      </div>
    </>
  );
}

/** A deal on the board (R-PIPE-2). The whole card drags; its name opens the deal. */
export function DealCard({ deal, onOpen }: { deal: Deal; onOpen: (deal: Deal) => void }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: deal.id });
  return (
    <article
      ref={setNodeRef}
      className={`card${deal.late ? " late" : ""}${isDragging ? " placeholder" : ""}`}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      data-deal-id={deal.id}
      data-testid="deal-card"
      aria-label={`${deal.name}, ${formatMoney(deal.value)}${deal.late ? ", late" : ""}`}
      onClick={() => onOpen(deal)}
      {...attributes}
      {...listeners}
    >
      <CardBody deal={deal} />
    </article>
  );
}

export function MiniCard({ deal, onOpen }: { deal: Deal; onOpen: (deal: Deal) => void }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: deal.id });
  return (
    <div
      ref={setNodeRef}
      className={`mini${isDragging ? " placeholder" : ""}`}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      data-deal-id={deal.id}
      data-testid="deal-card"
      aria-label={`${deal.name}, ${formatMoney(deal.value)}`}
      onClick={() => onOpen(deal)}
      {...attributes}
      {...listeners}
    >
      <Link to={`/deals/${deal.id}`} draggable={false} onClick={(e) => e.stopPropagation()}>
        {deal.name}
      </Link>
      <span className="v">{formatMoney(deal.value)}</span>
    </div>
  );
}

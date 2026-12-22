"""Stage rules (R-REC-2 to R-REC-6, concern 4) and card positions (R-PIPE-3, R-PIPE-5)."""

from dataclasses import dataclass
from datetime import date

from sqlalchemy import Connection, func, select

from app.core import clock
from app.core.tables import activities, contacts, deals


@dataclass(frozen=True)
class Stage:
    key: str
    name: str
    probability: int
    color: str
    text_color: str
    open: bool


STAGES: tuple[Stage, ...] = (
    Stage("new", "New", 5, "#CDD8DB", "#073B4C", True),
    Stage("qualified", "Qualified", 20, "#118AB2", "#FFFFFF", True),
    Stage("proposal", "Proposal", 45, "#FFC145", "#073B4C", True),
    Stage("negotiation", "Negotiation", 70, "#F78C6B", "#073B4C", True),
    Stage("won", "Won", 100, "#06D6A0", "#073B4C", False),
    Stage("lost", "Lost", 0, "#EF476F", "#FFFFFF", False),
)
BY_KEY = {s.key: s for s in STAGES}
OPEN_STAGES = tuple(s.key for s in STAGES if s.open)
CLOSED_STAGES = ("won", "lost")
# Funnel order: the open stages, then Won. Lost never counts as progress.
FUNNEL_STAGES = (*OPEN_STAGES, "won")
_RANK = {key: i for i, key in enumerate(FUNNEL_STAGES)}

INDUSTRIES = (
    "Software",
    "Manufacturing",
    "Retail",
    "Healthcare",
    "Finance",
    "Logistics",
    "Education",
    "Hospitality",
    "Professional services",
    "Other",
)

POSITION_STEP = 1024.0
MIN_GAP = 1e-6


def probability_for(stage: str) -> int:
    return BY_KEY[stage].probability


def stage_name(stage: str) -> str:
    return BY_KEY[stage].name


def is_open(stage: str) -> bool:
    return stage not in CLOSED_STAGES


def is_late(stage: str, close_date: date, today: date | None = None) -> bool:
    """R-REC-5: open and its close date is before today. Due today is not late."""
    return is_open(stage) and close_date < (today or clock.today())


def expected_revenue(value: int, probability: int) -> float:
    """Exact: rounding is for display only (concern 10)."""
    return value * probability / 100


def furthest_after(current: str | None, new_stage: str) -> str:
    """The furthest stage reached once a deal is at `new_stage` (concern 4).

    Lost doesn't move it. A deal created as Lost has reached New.
    It never goes back, so a reopened Won deal still counts as having been won.
    """
    if current is None:
        return "new" if new_stage == "lost" else new_stage
    if new_stage == "lost":
        return current
    return new_stage if _RANK[new_stage] > _RANK[current] else current


def funnel_rank(stage: str) -> int:
    return _RANK[stage]


# ---------- Stage changes ----------


@dataclass
class StageChangeEffects:
    stage_changed: bool = False
    from_stage: str | None = None
    to_stage: str | None = None
    close_date_set: date | None = None
    promoted_contact_id: int | None = None

    def as_dict(self) -> dict:
        return {
            "stage_changed": self.stage_changed,
            "from_stage": self.from_stage,
            "to_stage": self.to_stage,
            "close_date_set": self.close_date_set,
            "promoted_contact_id": self.promoted_contact_id,
        }


def apply_stage_change(
    conn: Connection,
    deal_id: int,
    new_stage: str,
    *,
    probability: int | None = None,
) -> StageChangeEffects:
    """Everything a change of stage does (R-REC-3), by drag or by edit.

    `probability` is the one chosen in the edit form; without it the deal
    takes the new stage's probability.
    """
    deal = conn.execute(select(deals).where(deals.c.id == deal_id)).mappings().one()
    old_stage = deal["stage"]
    if new_stage == old_stage:
        return StageChangeEffects()

    now = clock.now()
    effects = StageChangeEffects(stage_changed=True, from_stage=old_stage, to_stage=new_stage)
    values: dict = {
        "stage": new_stage,
        "probability": probability_for(new_stage) if probability is None else probability,
        "furthest_stage": furthest_after(deal["furthest_stage"], new_stage),
        "updated_at": now,
    }
    if new_stage in CLOSED_STAGES:
        values["close_date"] = now.date()
        effects.close_date_set = now.date()
    conn.execute(deals.update().where(deals.c.id == deal_id).values(**values))

    conn.execute(
        activities.insert().values(
            type="stage_change",
            deal_id=deal_id,
            description=f"Moved from {stage_name(old_stage)} to {stage_name(new_stage)}",
            occurred_at=now,
            done=False,
            from_stage=old_stage,
            to_stage=new_stage,
            created_at=now,
            updated_at=now,
        )
    )

    if new_stage == "won" and deal["main_contact_id"] is not None:
        contact = (
            conn.execute(select(contacts).where(contacts.c.id == deal["main_contact_id"]))
            .mappings()
            .one()
        )
        if contact["status"] != "customer":
            conn.execute(
                contacts.update()
                .where(contacts.c.id == contact["id"])
                .values(status="customer", updated_at=now)
            )
            conn.execute(
                activities.insert().values(
                    type="status_change",
                    contact_id=contact["id"],
                    description=f"Became a customer when {deal['name']} was won",
                    occurred_at=now,
                    done=False,
                    created_at=now,
                    updated_at=now,
                )
            )
            effects.promoted_contact_id = contact["id"]
    return effects


# ---------- Positions ----------


def _column(conn: Connection, stage: str, exclude_id: int | None = None) -> list[tuple[int, float]]:
    query = select(deals.c.id, deals.c.position).where(deals.c.stage == stage)
    if exclude_id is not None:
        query = query.where(deals.c.id != exclude_id)
    rows = conn.execute(query.order_by(deals.c.position, deals.c.id)).all()
    return [(r.id, r.position) for r in rows]


def top_position(conn: Connection, stage: str) -> float:
    """A position above every card in the column, for a new deal (R-PIPE-5)."""
    lowest = conn.execute(select(func.min(deals.c.position)).where(deals.c.stage == stage)).scalar()
    return 0.0 if lowest is None else lowest - POSITION_STEP


def renumber(conn: Connection, stage: str, exclude_id: int | None = None) -> None:
    """Spread the column out again, keeping its order."""
    for i, (deal_id, _) in enumerate(_column(conn, stage, exclude_id)):
        conn.execute(deals.update().where(deals.c.id == deal_id).values(position=(i + 1) * POSITION_STEP))


class BadNeighbour(ValueError):
    pass


def position_between(
    conn: Connection,
    stage: str,
    moving_id: int,
    *,
    after_id: int | None = None,
    before_id: int | None = None,
) -> float:
    """The position for a card dropped in `stage` between two neighbours.

    `after_id` is the card just above the drop, `before_id` the card just below.
    Neither means the top of the column. The column is renumbered when the
    gap between the neighbours is too small to split.
    """

    def lookup() -> dict[int, float]:
        return dict(_column(conn, stage, exclude_id=moving_id))

    column = lookup()
    for neighbour in (after_id, before_id):
        if neighbour is not None and neighbour not in column:
            raise BadNeighbour(f"deal {neighbour} is not in the {stage_name(stage)} column")

    def compute(col: dict[int, float]) -> float | None:
        above = col[after_id] if after_id is not None else None
        below = col[before_id] if before_id is not None else None
        if above is None and below is None:
            return (min(col.values()) - POSITION_STEP) if col else 0.0
        if above is None:
            return below - POSITION_STEP
        if below is None:
            return above + POSITION_STEP
        if below - above < MIN_GAP * 2:
            return None
        return (above + below) / 2

    result = compute(column)
    if result is None:
        renumber(conn, stage, exclude_id=moving_id)
        result = compute(lookup())
        if result is None:  # the neighbours were given the wrong way round
            raise BadNeighbour("after_id must be above before_id")
    return result

"""Deals: CRUD, detail, move, delete impact and delete (R-DEL-4)."""

from datetime import date

from sqlalchemy import Connection, Select, and_, delete, func, select

from app.core import clock
from app.core.errors import FieldErrors, NotFound
from app.core.tables import activities, contacts, deals, organizations
from app.deals import stages
from app.deals.schemas import DealCreate, DealMove, DealUpdate


def _deal_query() -> Select:
    return (
        select(
            deals,
            organizations.c.name.label("organization_name"),
            contacts.c.first_name.label("contact_first_name"),
            contacts.c.last_name.label("contact_last_name"),
        )
        .outerjoin(organizations, organizations.c.id == deals.c.organization_id)
        .outerjoin(contacts, contacts.c.id == deals.c.main_contact_id)
    )


def serialize(row, today: date | None = None) -> dict:
    today = today or clock.today()
    org = (
        {"id": row.organization_id, "name": row.organization_name}
        if row.organization_id is not None
        else None
    )
    contact = (
        {
            "id": row.main_contact_id,
            "name": f"{row.contact_first_name} {row.contact_last_name}",
        }
        if row.main_contact_id is not None
        else None
    )
    return {
        "id": row.id,
        "name": row.name,
        "organization": org,
        "main_contact": contact,
        "stage": row.stage,
        "value": row.value,
        "probability": row.probability,
        "expected_revenue": stages.expected_revenue(row.value, row.probability),
        "close_date": row.close_date,
        "late": stages.is_late(row.stage, row.close_date, today),
        "open": stages.is_open(row.stage),
        "furthest_stage": row.furthest_stage,
        "position": row.position,
        "created_at": row.created_at,
        "updated_at": row.updated_at,
    }


def list_deals(conn: Connection, *where) -> list[dict]:
    query = _deal_query().where(*where).order_by(deals.c.close_date, deals.c.id)
    today = clock.today()
    return [serialize(r, today) for r in conn.execute(query)]


def get_deal(conn: Connection, deal_id: int) -> dict:
    row = conn.execute(_deal_query().where(deals.c.id == deal_id)).first()
    if row is None:
        raise NotFound("Deal")
    return serialize(row)


def _check_links(conn: Connection, organization_id: int | None, main_contact_id: int | None) -> None:
    """The organization must exist, and the main contact must belong to it (concern 6)."""
    errors: dict[str, str] = {}
    if organization_id is not None:
        exists = conn.execute(select(organizations.c.id).where(organizations.c.id == organization_id)).first()
        if exists is None:
            errors["organization_id"] = "That organization doesn't exist"
    if main_contact_id is not None:
        contact = conn.execute(
            select(contacts.c.organization_id).where(contacts.c.id == main_contact_id)
        ).first()
        if contact is None:
            errors["main_contact_id"] = "That contact doesn't exist"
        elif organization_id is not None and contact.organization_id != organization_id:
            errors["main_contact_id"] = "The main contact must belong to the deal's organization"
    if errors:
        raise FieldErrors(errors)


def create_deal(conn: Connection, data: DealCreate) -> dict:
    _check_links(conn, data.organization_id, data.main_contact_id)
    now = clock.now()
    result = conn.execute(
        deals.insert().values(
            name=data.name,
            organization_id=data.organization_id,
            main_contact_id=data.main_contact_id,
            stage=data.stage,
            value=data.value,
            probability=stages.probability_for(data.stage) if data.probability is None else data.probability,
            close_date=data.close_date,
            furthest_stage=stages.furthest_after(None, data.stage),
            position=stages.top_position(conn, data.stage),
            created_at=now,
            updated_at=now,
        )
    )
    return get_deal(conn, result.inserted_primary_key[0])


def update_deal(conn: Connection, deal_id: int, data: DealUpdate) -> dict:
    current = get_deal(conn, deal_id)
    changes = data.model_dump(exclude_unset=True)

    for key in ("stage", "value", "probability", "close_date"):
        if key in changes and changes[key] is None:
            raise FieldErrors({key: "Required"})

    # Concern 6: the rule is checked only when a link is set. Sending the
    # links unchanged (the edit form always does) keeps them as they are,
    # even if the main contact has since moved to another organization.
    current_org = current["organization"] and current["organization"]["id"]
    current_contact = current["main_contact"] and current["main_contact"]["id"]
    org_id = changes.get("organization_id", current_org)
    contact_id = changes.get("main_contact_id", current_contact)
    if org_id != current_org or contact_id != current_contact:
        _check_links(conn, org_id, contact_id)

    new_stage = changes.pop("stage", None)
    probability = changes.get("probability")
    if new_stage is not None and new_stage != current["stage"]:
        changes.pop("probability", None)
        # The stage rules set the close date on Won or Lost; a close date sent
        # with the same edit is applied afterwards, since it was chosen by hand.
        close_date = changes.pop("close_date", None)
        if changes:
            conn.execute(deals.update().where(deals.c.id == deal_id).values(**changes, updated_at=clock.now()))
        stages.apply_stage_change(conn, deal_id, new_stage, probability=probability)
        if new_stage in stages.CLOSED_STAGES:
            close_date = None  # today wins when a deal is won or lost by edit
        if close_date is not None:
            conn.execute(deals.update().where(deals.c.id == deal_id).values(close_date=close_date))
        if new_stage in stages.OPEN_STAGES:
            # A deal moved by edit goes to the top of its new column.
            conn.execute(
                deals.update()
                .where(deals.c.id == deal_id)
                .values(position=stages.top_position(conn, new_stage))
            )
    elif changes:
        conn.execute(deals.update().where(deals.c.id == deal_id).values(**changes, updated_at=clock.now()))
    return get_deal(conn, deal_id)


def move_deal(conn: Connection, deal_id: int, data: DealMove) -> dict:
    """Change stage and position in one go (R-PIPE-3)."""
    current = get_deal(conn, deal_id)
    try:
        position = stages.position_between(
            conn, data.stage, deal_id, after_id=data.after_id, before_id=data.before_id
        )
    except stages.BadNeighbour as exc:
        raise FieldErrors({"stage": str(exc)}) from exc
    effects = stages.StageChangeEffects()
    if data.stage != current["stage"]:
        effects = stages.apply_stage_change(conn, deal_id, data.stage)
    conn.execute(deals.update().where(deals.c.id == deal_id).values(position=position))
    return {"deal": get_deal(conn, deal_id), "effects": effects.as_dict()}


def timeline(conn: Connection, deal_id: int) -> list[dict]:
    from app.activities.service import list_activities

    get_deal(conn, deal_id)
    return list_activities(conn, activities.c.deal_id == deal_id)


def delete_impact(conn: Connection, deal_id: int) -> dict:
    deal = get_deal(conn, deal_id)
    deleted = conn.execute(
        select(func.count()).where(activities.c.deal_id == deal_id, activities.c.contact_id.is_(None))
    ).scalar_one()
    kept = conn.execute(
        select(func.count()).where(activities.c.deal_id == deal_id, activities.c.contact_id.is_not(None))
    ).scalar_one()
    return {"name": deal["name"], "activities_deleted": deleted, "activities_kept": kept}


def delete_deal(conn: Connection, deal_id: int) -> None:
    """R-DEL-4: deal-only activities go with it, shared ones stay on the contact."""
    get_deal(conn, deal_id)
    conn.execute(
        delete(activities).where(and_(activities.c.deal_id == deal_id, activities.c.contact_id.is_(None)))
    )
    conn.execute(
        activities.update()
        .where(activities.c.deal_id == deal_id)
        .values(deal_id=None, updated_at=clock.now())
    )
    conn.execute(delete(deals).where(deals.c.id == deal_id))

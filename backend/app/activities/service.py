"""Activities: create, edit, delete (refusing system types), timelines."""

from datetime import date, datetime

from sqlalchemy import Connection, delete, select

from app.core import clock
from app.core.errors import Conflict, FieldErrors, NotFound
from app.core.tables import activities, contacts, deals
from app.activities.schemas import USER_TYPES, ActivityCreate, ActivityUpdate


def _query():
    return (
        select(
            activities,
            contacts.c.first_name,
            contacts.c.last_name,
            deals.c.name.label("deal_name"),
        )
        .outerjoin(contacts, contacts.c.id == activities.c.contact_id)
        .outerjoin(deals, deals.c.id == activities.c.deal_id)
    )


def _local(value: datetime) -> datetime:
    """Naive local time to the second; an aware time is converted first."""
    if value.tzinfo is not None:
        value = value.astimezone().replace(tzinfo=None)
    return value.replace(microsecond=0)


def follow_up_state(follow_up_date: date | None, done: bool, today: date | None = None) -> str | None:
    """Overdue before today; upcoming from today through today + 7 (concern 9)."""
    if follow_up_date is None or done:
        return None
    today = today or clock.today()
    if follow_up_date < today:
        return "overdue"
    if (follow_up_date - today).days <= 7:
        return "upcoming"
    return "later"


def serialize(row, today: date | None = None) -> dict:
    return {
        "id": row.id,
        "type": row.type,
        "system": row.type not in USER_TYPES,
        "description": row.description,
        "occurred_at": row.occurred_at,
        "follow_up_date": row.follow_up_date,
        "done": row.done,
        "follow_up_state": follow_up_state(row.follow_up_date, row.done, today),
        "from_stage": row.from_stage,
        "to_stage": row.to_stage,
        "contact": (
            {"id": row.contact_id, "name": f"{row.first_name} {row.last_name}"}
            if row.contact_id is not None
            else None
        ),
        "deal": {"id": row.deal_id, "name": row.deal_name} if row.deal_id is not None else None,
        "created_at": row.created_at,
        "updated_at": row.updated_at,
    }


def list_activities(conn: Connection, *where, limit: int | None = None) -> list[dict]:
    """Newest first, by occurred at (R-PAGE-4)."""
    query = _query().where(*where).order_by(activities.c.occurred_at.desc(), activities.c.id.desc())
    if limit is not None:
        query = query.limit(limit)
    today = clock.today()
    return [serialize(r, today) for r in conn.execute(query)]


def _row(conn: Connection, activity_id: int):
    row = conn.execute(_query().where(activities.c.id == activity_id)).first()
    if row is None:
        raise NotFound("Activity")
    return row


def get_activity(conn: Connection, activity_id: int) -> dict:
    return serialize(_row(conn, activity_id))


def _check_links(conn: Connection, contact_id: int | None, deal_id: int | None) -> None:
    if contact_id is None and deal_id is None:
        raise FieldErrors({"contact_id": "Link it to a contact or a deal"})
    errors = {}
    if contact_id is not None and conn.execute(select(contacts.c.id).where(contacts.c.id == contact_id)).first() is None:
        errors["contact_id"] = "That contact doesn't exist"
    if deal_id is not None and conn.execute(select(deals.c.id).where(deals.c.id == deal_id)).first() is None:
        errors["deal_id"] = "That deal doesn't exist"
    if errors:
        raise FieldErrors(errors)


def create_activity(conn: Connection, data: ActivityCreate) -> dict:
    if data.type not in USER_TYPES:
        raise Conflict("Stage and status changes are added by the app and can't be created by hand")
    _check_links(conn, data.contact_id, data.deal_id)
    now = clock.now()
    result = conn.execute(
        activities.insert().values(
            type=data.type,
            contact_id=data.contact_id,
            deal_id=data.deal_id,
            description=data.description,
            occurred_at=_local(data.occurred_at) if data.occurred_at else now,
            follow_up_date=data.follow_up_date,
            done=data.done,
            created_at=now,
            updated_at=now,
        )
    )
    return get_activity(conn, result.inserted_primary_key[0])


def update_activity(conn: Connection, activity_id: int, data: ActivityUpdate) -> dict:
    row = _row(conn, activity_id)
    if row.type not in USER_TYPES:
        raise Conflict("Stage and status changes can't be edited")
    changes = data.model_dump(exclude_unset=True)
    if changes.get("type") is not None and changes["type"] not in USER_TYPES:
        raise Conflict("An activity can't be turned into a stage or status change")
    for key in ("type", "occurred_at", "done"):
        if key in changes and changes[key] is None:
            raise FieldErrors({key: "Required"})
    if "occurred_at" in changes:
        changes["occurred_at"] = _local(changes["occurred_at"])
    if "contact_id" in changes or "deal_id" in changes:
        _check_links(
            conn,
            changes.get("contact_id", row.contact_id),
            changes.get("deal_id", row.deal_id),
        )
    if changes:
        conn.execute(
            activities.update().where(activities.c.id == activity_id).values(**changes, updated_at=clock.now())
        )
    return get_activity(conn, activity_id)


def delete_activity(conn: Connection, activity_id: int) -> None:
    row = _row(conn, activity_id)
    if row.type not in USER_TYPES:
        raise Conflict("Stage and status changes can't be deleted")
    conn.execute(delete(activities).where(activities.c.id == activity_id))

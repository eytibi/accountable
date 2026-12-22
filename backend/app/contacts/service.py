"""Contacts: CRUD, detail, delete impact and delete (R-DEL-3)."""

from sqlalchemy import Connection, and_, delete, func, select

from app.core import clock
from app.core.errors import FieldErrors, NotFound
from app.core.tables import activities, contacts, deals, organizations
from app.contacts.schemas import ContactCreate, ContactUpdate
from app.deals import service as deal_service


def _query():
    return select(contacts, organizations.c.name.label("organization_name")).outerjoin(
        organizations, organizations.c.id == contacts.c.organization_id
    )


def _serialize(row) -> dict:
    return {
        "id": row.id,
        "first_name": row.first_name,
        "last_name": row.last_name,
        "name": f"{row.first_name} {row.last_name}",
        "email": row.email,
        "phone": row.phone,
        "job_title": row.job_title,
        "status": row.status,
        "organization": (
            {"id": row.organization_id, "name": row.organization_name}
            if row.organization_id is not None
            else None
        ),
        "created_at": row.created_at,
        "updated_at": row.updated_at,
    }


def list_contacts(conn: Connection, *where) -> list[dict]:
    query = _query().where(*where).order_by(contacts.c.first_name, contacts.c.last_name, contacts.c.id)
    return [_serialize(r) for r in conn.execute(query)]


def _get(conn: Connection, contact_id: int) -> dict:
    row = conn.execute(_query().where(contacts.c.id == contact_id)).first()
    if row is None:
        raise NotFound("Contact")
    return _serialize(row)


def get_contact(conn: Connection, contact_id: int) -> dict:
    """Detail with the organization and the deals where they're main contact (R-PAGE-2)."""
    contact = _get(conn, contact_id)
    contact["deals"] = deal_service.list_deals(conn, deals.c.main_contact_id == contact_id)
    return contact


def _check_organization(conn: Connection, organization_id: int | None) -> None:
    if organization_id is None:
        return
    found = conn.execute(select(organizations.c.id).where(organizations.c.id == organization_id)).first()
    if found is None:
        raise FieldErrors({"organization_id": "That organization doesn't exist"})


def create_contact(conn: Connection, data: ContactCreate) -> dict:
    _check_organization(conn, data.organization_id)
    now = clock.now()
    result = conn.execute(contacts.insert().values(**data.model_dump(), created_at=now, updated_at=now))
    return _get(conn, result.inserted_primary_key[0])


def update_contact(conn: Connection, contact_id: int, data: ContactUpdate) -> dict:
    _get(conn, contact_id)
    changes = data.model_dump(exclude_unset=True)
    if changes.get("status", "") is None:
        raise FieldErrors({"status": "Required"})
    if "organization_id" in changes:
        _check_organization(conn, changes["organization_id"])
    if changes:
        conn.execute(contacts.update().where(contacts.c.id == contact_id).values(**changes, updated_at=clock.now()))
    return _get(conn, contact_id)


def timeline(conn: Connection, contact_id: int) -> list[dict]:
    from app.activities.service import list_activities

    _get(conn, contact_id)
    return list_activities(conn, activities.c.contact_id == contact_id)


def delete_impact(conn: Connection, contact_id: int) -> dict:
    contact = _get(conn, contact_id)
    n_deals = conn.execute(select(func.count()).where(deals.c.main_contact_id == contact_id)).scalar_one()
    deleted = conn.execute(
        select(func.count()).where(activities.c.contact_id == contact_id, activities.c.deal_id.is_(None))
    ).scalar_one()
    kept = conn.execute(
        select(func.count()).where(activities.c.contact_id == contact_id, activities.c.deal_id.is_not(None))
    ).scalar_one()
    return {
        "name": contact["name"],
        "deals": n_deals,
        "activities_deleted": deleted,
        "activities_kept": kept,
    }


def delete_contact(conn: Connection, contact_id: int) -> None:
    """R-DEL-3: deals keep going with no main contact; contact-only activities go."""
    _get(conn, contact_id)
    now = clock.now()
    conn.execute(
        delete(activities).where(and_(activities.c.contact_id == contact_id, activities.c.deal_id.is_(None)))
    )
    conn.execute(
        activities.update().where(activities.c.contact_id == contact_id).values(contact_id=None, updated_at=now)
    )
    conn.execute(
        deals.update().where(deals.c.main_contact_id == contact_id).values(main_contact_id=None, updated_at=now)
    )
    conn.execute(delete(contacts).where(contacts.c.id == contact_id))

"""Organizations: CRUD, list counts and open value, detail, delete impact and delete (R-DEL-2)."""

from sqlalchemy import Connection, case, delete, func, select

from app.core import clock
from app.core.errors import NotFound
from app.core.tables import contacts, deals, organizations
from app.deals import service as deal_service
from app.deals.stages import CLOSED_STAGES
from app.organizations.schemas import OrganizationCreate, OrganizationUpdate


def _serialize(row) -> dict:
    return {
        "id": row.id,
        "name": row.name,
        "website": row.website,
        "industry": row.industry,
        "notes": row.notes,
        "created_at": row.created_at,
        "updated_at": row.updated_at,
    }


def list_organizations(conn: Connection) -> list[dict]:
    """With contact count, open deal count and open value (R-TBL-4)."""
    contact_counts = (
        select(contacts.c.organization_id, func.count().label("n"))
        .group_by(contacts.c.organization_id)
        .subquery()
    )
    is_open = deals.c.stage.not_in(CLOSED_STAGES)
    deal_sums = (
        select(
            deals.c.organization_id,
            func.sum(case((is_open, 1), else_=0)).label("open_count"),
            func.sum(case((is_open, deals.c.value), else_=0)).label("open_value"),
        )
        .group_by(deals.c.organization_id)
        .subquery()
    )
    query = (
        select(
            organizations,
            func.coalesce(contact_counts.c.n, 0).label("contact_count"),
            func.coalesce(deal_sums.c.open_count, 0).label("open_deal_count"),
            func.coalesce(deal_sums.c.open_value, 0).label("open_value"),
        )
        .outerjoin(contact_counts, contact_counts.c.organization_id == organizations.c.id)
        .outerjoin(deal_sums, deal_sums.c.organization_id == organizations.c.id)
        .order_by(organizations.c.name)
    )
    return [
        {
            **_serialize(r),
            "contact_count": r.contact_count,
            "open_deal_count": r.open_deal_count,
            "open_value": r.open_value,
        }
        for r in conn.execute(query)
    ]


def _get_row(conn: Connection, org_id: int):
    row = conn.execute(select(organizations).where(organizations.c.id == org_id)).first()
    if row is None:
        raise NotFound("Organization")
    return row


def get_organization(conn: Connection, org_id: int) -> dict:
    """Detail with its contacts and deals (R-PAGE-1)."""
    from app.contacts.service import list_contacts

    org = _serialize(_get_row(conn, org_id))
    org["contacts"] = list_contacts(conn, contacts.c.organization_id == org_id)
    org["deals"] = deal_service.list_deals(conn, deals.c.organization_id == org_id)
    return org


def create_organization(conn: Connection, data: OrganizationCreate) -> dict:
    now = clock.now()
    result = conn.execute(
        organizations.insert().values(**data.model_dump(), created_at=now, updated_at=now)
    )
    return _serialize(_get_row(conn, result.inserted_primary_key[0]))


def update_organization(conn: Connection, org_id: int, data: OrganizationUpdate) -> dict:
    _get_row(conn, org_id)
    changes = data.model_dump(exclude_unset=True)
    if changes:
        conn.execute(
            organizations.update()
            .where(organizations.c.id == org_id)
            .values(**changes, updated_at=clock.now())
        )
    return _serialize(_get_row(conn, org_id))


def delete_impact(conn: Connection, org_id: int) -> dict:
    org = _get_row(conn, org_id)
    n_contacts = conn.execute(
        select(func.count()).where(contacts.c.organization_id == org_id)
    ).scalar_one()
    n_deals = conn.execute(select(func.count()).where(deals.c.organization_id == org_id)).scalar_one()
    return {"name": org.name, "contacts": n_contacts, "deals": n_deals}


def delete_organization(conn: Connection, org_id: int) -> None:
    """R-DEL-2: its contacts and deals stay, with no organization.

    The foreign keys are ON DELETE SET NULL; the update below also moves
    their updated_at, so it's done here rather than left to the database.
    """
    _get_row(conn, org_id)
    now = clock.now()
    conn.execute(
        contacts.update().where(contacts.c.organization_id == org_id).values(organization_id=None, updated_at=now)
    )
    conn.execute(
        deals.update().where(deals.c.organization_id == org_id).values(organization_id=None, updated_at=now)
    )
    conn.execute(delete(organizations).where(organizations.c.id == org_id))

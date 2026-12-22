"""Delete rules: R-DEL-1 to R-DEL-4, concern 7."""

from sqlalchemy import select

from app.contacts import service as contact_service
from app.core.tables import activities, contacts, deals
from app.deals import service as deal_service
from app.deals import stages
from app.organizations import service as org_service


def ids(conn, table, *where):
    return {r.id for r in conn.execute(select(table.c.id).where(*where))}


def test_delete_organization_keeps_contacts_and_deals_unlinked(conn, make):
    org = make.org(name="Northwind Traders")
    people = [make.contact(organization_id=org["id"]) for _ in range(4)]
    org_deals = [make.deal(organization_id=org["id"]) for _ in range(3)]
    other = make.deal()

    assert org_service.delete_impact(conn, org["id"]) == {"name": "Northwind Traders", "contacts": 4, "deals": 3}
    org_service.delete_organization(conn, org["id"])

    for p in people:
        assert contact_service.get_contact(conn, p["id"])["organization"] is None
    for d in org_deals:
        assert deal_service.get_deal(conn, d["id"])["organization"] is None
    assert deal_service.get_deal(conn, other["id"])["organization"] is not None


def test_delete_contact(conn, make):
    org = make.org()
    person = make.contact(organization_id=org["id"])
    deal = make.deal(organization_id=org["id"], main_contact_id=person["id"])
    only_contact = make.activity(contact_id=person["id"])
    shared = make.activity(contact_id=person["id"], deal_id=deal["id"])
    deal_only = make.activity(deal_id=deal["id"])

    impact = contact_service.delete_impact(conn, person["id"])
    assert impact == {"name": person["name"], "deals": 1, "activities_deleted": 1, "activities_kept": 1}
    contact_service.delete_contact(conn, person["id"])

    assert ids(conn, contacts, contacts.c.id == person["id"]) == set()
    assert deal_service.get_deal(conn, deal["id"])["main_contact"] is None
    remaining = ids(conn, activities)
    assert only_contact not in remaining
    assert {shared, deal_only} <= remaining
    row = conn.execute(select(activities).where(activities.c.id == shared)).mappings().one()
    assert row["contact_id"] is None and row["deal_id"] == deal["id"]


def test_delete_contact_removes_their_status_change(conn, make):
    org = make.org()
    person = make.contact(organization_id=org["id"])
    deal = make.deal(stage="negotiation", organization_id=org["id"], main_contact_id=person["id"])
    stages.apply_stage_change(conn, deal["id"], "won")
    assert contact_service.delete_impact(conn, person["id"])["activities_deleted"] == 1
    contact_service.delete_contact(conn, person["id"])
    assert ids(conn, activities, activities.c.type == "status_change") == set()


def test_delete_deal(conn, make):
    org = make.org()
    person = make.contact(organization_id=org["id"])
    deal = make.deal(stage="new", organization_id=org["id"], main_contact_id=person["id"])
    stages.apply_stage_change(conn, deal["id"], "qualified")
    deal_only = make.activity(deal_id=deal["id"])
    shared = make.activity(contact_id=person["id"], deal_id=deal["id"])
    contact_only = make.activity(contact_id=person["id"])

    impact = deal_service.delete_impact(conn, deal["id"])
    assert impact == {"name": deal["name"], "activities_deleted": 2, "activities_kept": 1}
    deal_service.delete_deal(conn, deal["id"])

    assert ids(conn, deals, deals.c.id == deal["id"]) == set()
    remaining = ids(conn, activities)
    assert deal_only not in remaining
    assert ids(conn, activities, activities.c.type == "stage_change") == set()
    assert {shared, contact_only} <= remaining
    row = conn.execute(select(activities).where(activities.c.id == shared)).mappings().one()
    assert row["deal_id"] is None and row["contact_id"] == person["id"]
    assert contact_service.get_contact(conn, person["id"])["status"] == "lead"

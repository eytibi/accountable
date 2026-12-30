"""R-REC-1: created and updated times on every record."""

from datetime import datetime

from app.core import clock

LATER = datetime(2026, 12, 18, 15, 45, 0)
START = "2026-12-18T10:30:00"


def check(client, path, record, patch):
    assert record["created_at"] == START and record["updated_at"] == START
    clock.set_now(LATER)
    updated = client.patch(f"{path}/{record['id']}", json=patch).json()
    assert updated["created_at"] == START
    assert updated["updated_at"] == LATER.isoformat()


def test_every_record_type(client):
    org = client.post("/api/organizations", json={"name": "Acme"}).json()
    person = client.post("/api/contacts", json={"first_name": "A", "last_name": "B"}).json()
    deal = client.post(
        "/api/deals",
        json={"name": "D", "organization_id": org["id"], "stage": "new", "value": 1, "close_date": "2027-01-01"},
    ).json()
    activity = client.post(
        "/api/activities", json={"type": "note", "description": "x", "contact_id": person["id"]}
    ).json()

    check(client, "/api/organizations", org, {"notes": "n"})
    clock.set_now(datetime(2026, 12, 18, 10, 30))
    check(client, "/api/contacts", person, {"phone": "1"})
    clock.set_now(datetime(2026, 12, 18, 10, 30))
    check(client, "/api/deals", deal, {"value": 2})
    clock.set_now(datetime(2026, 12, 18, 10, 30))
    check(client, "/api/activities", activity, {"description": "y"})

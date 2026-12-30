"""Activities API: R-REC table, R-DEL-5, R-PAGE-4, R-PAGE-5."""

import pytest


@pytest.fixture
def records(client):
    org = client.post("/api/organizations", json={"name": "Acme"}).json()
    person = client.post(
        "/api/contacts", json={"first_name": "P", "last_name": "R", "organization_id": org["id"]}
    ).json()
    deal = client.post(
        "/api/deals",
        json={
            "name": "Big deal",
            "organization_id": org["id"],
            "main_contact_id": person["id"],
            "stage": "new",
            "value": 1000,
            "close_date": "2027-01-01",
        },
    ).json()
    return person, deal


def test_create_with_contact_deal_or_both(client, records):
    person, deal = records
    for links in (
        {"contact_id": person["id"]},
        {"deal_id": deal["id"]},
        {"contact_id": person["id"], "deal_id": deal["id"]},
    ):
        response = client.post("/api/activities", json={"type": "call", "description": "Talked", **links})
        assert response.status_code == 201, response.text
    neither = client.post("/api/activities", json={"type": "call", "description": "Talked"})
    assert neither.status_code == 422
    assert "contact_id" in neither.json()["errors"]


def test_defaults_and_validation(client, records):
    person, _ = records
    activity = client.post(
        "/api/activities", json={"type": "note", "description": "Hi", "contact_id": person["id"]}
    ).json()
    assert activity["occurred_at"] == "2026-12-18T10:30:00"
    assert activity["done"] is False and activity["follow_up_date"] is None
    bad = client.post("/api/activities", json={"type": "fax", "description": "", "contact_id": person["id"]})
    assert set(bad.json()["errors"]) == {"type", "description"}


def test_follow_up_and_done(client, records):
    person, _ = records
    activity = client.post(
        "/api/activities",
        json={
            "type": "email",
            "description": "Send pricing",
            "contact_id": person["id"],
            "follow_up_date": "2026-12-19",
        },
    ).json()
    assert activity["follow_up_state"] == "upcoming"
    done = client.patch(f"/api/activities/{activity['id']}", json={"done": True}).json()
    assert done["done"] is True and done["follow_up_state"] is None
    overdue = client.post(
        "/api/activities",
        json={"type": "email", "description": "Late one", "contact_id": person["id"], "follow_up_date": "2026-12-17"},
    ).json()
    assert overdue["follow_up_state"] == "overdue"


def test_edit_and_delete(client, records):
    person, deal = records
    activity = client.post(
        "/api/activities", json={"type": "note", "description": "Draft", "contact_id": person["id"]}
    ).json()
    edited = client.patch(
        f"/api/activities/{activity['id']}", json={"description": "Final", "type": "call", "deal_id": deal["id"]}
    ).json()
    assert (edited["description"], edited["type"], edited["deal"]["id"]) == ("Final", "call", deal["id"])
    unlinked = client.patch(f"/api/activities/{activity['id']}", json={"contact_id": None, "deal_id": None})
    assert unlinked.status_code == 422
    assert client.delete(f"/api/activities/{activity['id']}").status_code == 204
    assert client.get(f"/api/contacts/{person['id']}/timeline").json() == []


def test_system_types_refused(client, records):
    _, deal = records
    assert (
        client.post(
            "/api/activities", json={"type": "stage_change", "description": "x", "deal_id": deal["id"]}
        ).status_code
        == 409
    )
    client.patch(f"/api/deals/{deal['id']}", json={"stage": "qualified"})
    [entry] = client.get(f"/api/deals/{deal['id']}/timeline").json()
    assert entry["system"] is True
    assert client.patch(f"/api/activities/{entry['id']}", json={"description": "x"}).status_code == 409
    assert client.delete(f"/api/activities/{entry['id']}").status_code == 409
    note = client.post("/api/activities", json={"type": "note", "description": "n", "deal_id": deal["id"]}).json()
    assert client.patch(f"/api/activities/{note['id']}", json={"type": "status_change"}).status_code == 409


def test_timelines_newest_first_and_shared(client, records):
    person, deal = records
    older = client.post(
        "/api/activities",
        json={"type": "call", "description": "Older", "contact_id": person["id"], "occurred_at": "2026-12-10T09:00:00"},
    ).json()
    shared = client.post(
        "/api/activities",
        json={
            "type": "email",
            "description": "Shared",
            "contact_id": person["id"],
            "deal_id": deal["id"],
            "occurred_at": "2026-12-15T09:00:00",
        },
    ).json()
    contact_line = client.get(f"/api/contacts/{person['id']}/timeline").json()
    deal_line = client.get(f"/api/deals/{deal['id']}/timeline").json()
    assert [a["id"] for a in contact_line] == [shared["id"], older["id"]]
    assert [a["id"] for a in deal_line] == [shared["id"]]
    assert contact_line[0]["deal"]["name"] == "Big deal"
    assert deal_line[0]["contact"]["name"] == "P R"


def test_not_found(client):
    assert client.patch("/api/activities/999", json={"done": True}).status_code == 404
    assert client.get("/api/contacts/999/timeline").status_code == 404

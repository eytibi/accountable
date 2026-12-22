"""Deals API: R-REC table, R-REC-3, R-PIPE-3."""

import pytest


@pytest.fixture
def org(client):
    return client.post("/api/organizations", json={"name": "Acme"}).json()


def new_deal(client, org, **fields):
    data = {"name": "Renewal", "organization_id": org["id"], "stage": "proposal", "value": 48_000, "close_date": "2027-01-20", **fields}
    response = client.post("/api/deals", json=data)
    assert response.status_code == 201, response.text
    return response.json()


def test_crud(client, org):
    deal = new_deal(client, org)
    assert deal["probability"] == 45
    assert deal["expected_revenue"] == 21_600
    assert deal["organization"]["name"] == "Acme"
    assert not deal["late"]
    updated = client.patch(f"/api/deals/{deal['id']}", json={"value": 50_000, "name": "Renewal 2"}).json()
    assert (updated["value"], updated["name"], updated["probability"]) == (50_000, "Renewal 2", 45)
    assert [d["id"] for d in client.get("/api/deals").json()] == [deal["id"]]
    assert client.delete(f"/api/deals/{deal['id']}").status_code == 204
    assert client.get(f"/api/deals/{deal['id']}").status_code == 404


def test_organization_required_when_adding_but_not_editing(client, org):
    response = client.post("/api/deals", json={"name": "X", "stage": "new", "value": 1, "close_date": "2027-01-01"})
    assert response.status_code == 422
    assert "organization_id" in response.json()["errors"]
    deal = new_deal(client, org)
    cleared = client.patch(f"/api/deals/{deal['id']}", json={"organization_id": None})
    assert cleared.status_code == 200
    assert cleared.json()["organization"] is None


@pytest.mark.parametrize(
    "field, value",
    [("value", -1), ("value", 10.5), ("value", "lots"), ("probability", 101), ("probability", -5), ("stage", "maybe"), ("close_date", "soon"), ("name", " ")],
)
def test_field_validation(client, org, field, value):
    data = {"name": "X", "organization_id": org["id"], "stage": "new", "value": 1, "close_date": "2027-01-01", field: value}
    response = client.post("/api/deals", json=data)
    assert response.status_code == 422
    assert field in response.json()["errors"]


def test_main_contact_must_belong_to_organization(client, org):
    other = client.post("/api/organizations", json={"name": "Other"}).json()
    outsider = client.post("/api/contacts", json={"first_name": "O", "last_name": "X", "organization_id": other["id"]}).json()
    insider = client.post("/api/contacts", json={"first_name": "I", "last_name": "N", "organization_id": org["id"]}).json()
    response = client.post("/api/deals", json={"name": "X", "organization_id": org["id"], "main_contact_id": outsider["id"], "stage": "new", "value": 1, "close_date": "2027-01-01"})
    assert response.status_code == 422
    assert "main_contact_id" in response.json()["errors"]
    deal = new_deal(client, org, main_contact_id=insider["id"])
    assert deal["main_contact"]["name"] == "I N"
    refused = client.patch(f"/api/deals/{deal['id']}", json={"main_contact_id": outsider["id"]})
    assert refused.status_code == 422


def test_patch_stage_applies_stage_rules(client, org):
    person = client.post("/api/contacts", json={"first_name": "P", "last_name": "R", "organization_id": org["id"]}).json()
    deal = new_deal(client, org, main_contact_id=person["id"])
    won = client.patch(f"/api/deals/{deal['id']}", json={"stage": "won"}).json()
    assert won["probability"] == 100
    assert won["close_date"] == "2026-12-18"
    assert client.get(f"/api/contacts/{person['id']}").json()["status"] == "customer"
    timeline = client.get(f"/api/deals/{deal['id']}/timeline").json()
    assert timeline[0]["description"] == "Moved from Proposal to Won"
    contact_timeline = client.get(f"/api/contacts/{person['id']}/timeline").json()
    assert contact_timeline[0]["type"] == "status_change"


def test_move_changes_stage_and_position(client, org):
    a = new_deal(client, org, name="A", stage="negotiation")
    b = new_deal(client, org, name="B", stage="negotiation")  # on top of A
    mover = new_deal(client, org, name="M", stage="proposal")
    response = client.post(f"/api/deals/{mover['id']}/move", json={"stage": "negotiation", "after_id": b["id"], "before_id": a["id"]})
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["deal"]["stage"] == "negotiation"
    assert body["deal"]["probability"] == 70
    assert body["effects"]["stage_changed"] is True
    column = sorted((d for d in client.get("/api/deals").json() if d["stage"] == "negotiation"), key=lambda d: d["position"])
    assert [d["name"] for d in column] == ["B", "M", "A"]


def test_move_within_column_keeps_stage_and_logs_nothing(client, org):
    a = new_deal(client, org, name="A")
    b = new_deal(client, org, name="B")
    response = client.post(f"/api/deals/{b['id']}/move", json={"stage": "proposal", "after_id": a["id"]}).json()
    assert response["effects"]["stage_changed"] is False
    assert client.get(f"/api/deals/{b['id']}/timeline").json() == []


def test_move_refusals(client, org):
    deal = new_deal(client, org)
    assert client.post(f"/api/deals/{deal['id']}/move", json={"stage": "someday"}).status_code == 422
    other = new_deal(client, org, stage="won")
    assert client.post(f"/api/deals/{deal['id']}/move", json={"stage": "new", "after_id": other["id"]}).status_code == 422
    assert client.get(f"/api/deals/{deal['id']}").json()["stage"] == "proposal"
    assert client.post("/api/deals/9999/move", json={"stage": "new"}).status_code == 404


def test_meta(client):
    meta = client.get("/api/meta").json()
    assert [(s["key"], s["probability"]) for s in meta["stages"]] == [("new", 5), ("qualified", 20), ("proposal", 45), ("negotiation", 70), ("won", 100), ("lost", 0)]
    assert "Professional services" in meta["industries"]

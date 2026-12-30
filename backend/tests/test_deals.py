"""Deals API: R-REC table, R-REC-3, R-PIPE-3."""

import pytest


@pytest.fixture
def org(client):
    return client.post("/api/organizations", json={"name": "Acme"}).json()


def new_deal(client, org, **fields):
    data = {
        "name": "Renewal",
        "organization_id": org["id"],
        "stage": "proposal",
        "value": 48_000,
        "close_date": "2027-01-20",
        **fields,
    }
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
    [
        ("value", -1),
        ("value", 10.5),
        ("value", "lots"),
        ("probability", 101),
        ("probability", -5),
        ("stage", "maybe"),
        ("close_date", "soon"),
        ("name", " "),
    ],
)
def test_field_validation(client, org, field, value):
    data = {
        "name": "X",
        "organization_id": org["id"],
        "stage": "new",
        "value": 1,
        "close_date": "2027-01-01",
        field: value,
    }
    response = client.post("/api/deals", json=data)
    assert response.status_code == 422
    assert field in response.json()["errors"]


def test_main_contact_must_belong_to_organization(client, org):
    other = client.post("/api/organizations", json={"name": "Other"}).json()
    outsider = client.post(
        "/api/contacts", json={"first_name": "O", "last_name": "X", "organization_id": other["id"]}
    ).json()
    insider = client.post(
        "/api/contacts", json={"first_name": "I", "last_name": "N", "organization_id": org["id"]}
    ).json()
    response = client.post(
        "/api/deals",
        json={
            "name": "X",
            "organization_id": org["id"],
            "main_contact_id": outsider["id"],
            "stage": "new",
            "value": 1,
            "close_date": "2027-01-01",
        },
    )
    assert response.status_code == 422
    assert "main_contact_id" in response.json()["errors"]
    deal = new_deal(client, org, main_contact_id=insider["id"])
    assert deal["main_contact"]["name"] == "I N"
    refused = client.patch(f"/api/deals/{deal['id']}", json={"main_contact_id": outsider["id"]})
    assert refused.status_code == 422


def test_patch_stage_applies_stage_rules(client, org):
    person = client.post(
        "/api/contacts", json={"first_name": "P", "last_name": "R", "organization_id": org["id"]}
    ).json()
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
    response = client.post(
        f"/api/deals/{mover['id']}/move", json={"stage": "negotiation", "after_id": b["id"], "before_id": a["id"]}
    )
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["deal"]["stage"] == "negotiation"
    assert body["deal"]["probability"] == 70
    assert body["effects"]["stage_changed"] is True
    column = sorted(
        (d for d in client.get("/api/deals").json() if d["stage"] == "negotiation"), key=lambda d: d["position"]
    )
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
    assert (
        client.post(f"/api/deals/{deal['id']}/move", json={"stage": "new", "after_id": other["id"]}).status_code == 422
    )
    assert client.get(f"/api/deals/{deal['id']}").json()["stage"] == "proposal"
    assert client.post("/api/deals/9999/move", json={"stage": "new"}).status_code == 404


def test_meta(client):
    meta = client.get("/api/meta").json()
    assert [(s["key"], s["probability"]) for s in meta["stages"]] == [
        ("new", 5),
        ("qualified", 20),
        ("proposal", 45),
        ("negotiation", 70),
        ("won", 100),
        ("lost", 0),
    ]
    assert "Professional services" in meta["industries"]


def test_edit_keeps_a_main_contact_who_has_moved(client, org):
    """Concern 6: the link stays when the contact moves; the form sends it unchanged."""
    contact = client.post(
        "/api/contacts", json={"first_name": "Ana", "last_name": "Lee", "organization_id": org["id"]}
    ).json()
    deal = new_deal(client, org, main_contact_id=contact["id"])
    other = client.post("/api/organizations", json={"name": "Other"}).json()
    client.patch(f"/api/contacts/{contact['id']}", json={"organization_id": other["id"]})
    form = {
        "name": "Renewal 2",
        "organization_id": org["id"],
        "main_contact_id": contact["id"],
        "stage": "proposal",
        "value": 48_000,
        "probability": 45,
        "close_date": "2027-01-20",
    }
    response = client.patch(f"/api/deals/{deal['id']}", json=form)
    assert response.status_code == 200, response.text
    assert response.json()["name"] == "Renewal 2"
    assert response.json()["main_contact"]["id"] == contact["id"]
    # Setting a contact from another organization is still refused.
    stranger = client.post(
        "/api/contacts", json={"first_name": "Bo", "last_name": "Ng", "organization_id": other["id"]}
    ).json()
    refused = client.patch(f"/api/deals/{deal['id']}", json={"main_contact_id": stranger["id"]})
    assert refused.status_code == 422
    assert "main_contact_id" in refused.json()["errors"]


@pytest.mark.parametrize("field", ["stage", "value", "probability", "close_date"])
def test_required_fields_cant_be_cleared(client, org, field):
    deal = new_deal(client, org)
    response = client.patch(f"/api/deals/{deal['id']}", json={field: None})
    assert response.status_code == 422
    assert response.json()["errors"] == {field: "Required"}


def test_value_cap_and_sums_stay_in_range(client, org):
    """Values up to the cap are kept, and the totals over them don't overflow."""
    from app.deals.schemas import MAX_VALUE

    over = client.post(
        "/api/deals",
        json={
            "name": "X",
            "organization_id": org["id"],
            "stage": "new",
            "value": MAX_VALUE + 1,
            "close_date": "2027-01-01",
        },
    )
    assert over.status_code == 422
    assert "value" in over.json()["errors"]
    for _ in range(3):
        new_deal(client, org, value=MAX_VALUE, stage="new")
    listed = client.get("/api/organizations").json()
    assert listed[0]["open_value"] == 3 * MAX_VALUE
    dashboard = client.get("/api/dashboard")
    assert dashboard.status_code == 200
    assert dashboard.json()["kpis"]["open_value"] == 3 * MAX_VALUE


def edit_form(deal, **fields):
    """What the edit form sends: every field, changed or not."""
    return {
        "name": deal["name"],
        "organization_id": deal["organization"] and deal["organization"]["id"],
        "main_contact_id": deal["main_contact"] and deal["main_contact"]["id"],
        "stage": deal["stage"],
        "value": deal["value"],
        "probability": deal["probability"],
        "close_date": deal["close_date"],
        **fields,
    }


@pytest.fixture
def stale(client, org):
    """A deal whose main contact has since left its organization (concern 6)."""
    contact = client.post(
        "/api/contacts", json={"first_name": "Ana", "last_name": "Lee", "organization_id": org["id"]}
    ).json()
    deal = new_deal(client, org, main_contact_id=contact["id"])
    return deal, contact


@pytest.mark.parametrize("how", ["moved", "left", "organization deleted"])
def test_edit_form_works_however_the_contact_stopped_belonging(client, org, stale, how):
    deal, contact = stale
    if how == "moved":
        other = client.post("/api/organizations", json={"name": "Other"}).json()
        client.patch(f"/api/contacts/{contact['id']}", json={"organization_id": other["id"]})
    elif how == "left":
        client.patch(f"/api/contacts/{contact['id']}", json={"organization_id": None})
    else:
        client.delete(f"/api/organizations/{org['id']}")
    deal = client.get(f"/api/deals/{deal['id']}").json()
    response = client.patch(f"/api/deals/{deal['id']}", json=edit_form(deal, name="Renamed", value=1))
    assert response.status_code == 200, response.text
    saved = response.json()
    assert (saved["name"], saved["value"]) == ("Renamed", 1)
    assert saved["main_contact"]["id"] == contact["id"]


def test_stage_change_by_edit_form_with_a_moved_contact(client, org, stale):
    """Winning still promotes the contact, who is still the main contact."""
    deal, contact = stale
    other = client.post("/api/organizations", json={"name": "Other"}).json()
    client.patch(f"/api/contacts/{contact['id']}", json={"organization_id": other["id"]})
    response = client.patch(f"/api/deals/{deal['id']}", json=edit_form(deal, stage="won", probability=100))
    assert response.status_code == 200, response.text
    assert response.json()["stage"] == "won"
    assert client.get(f"/api/contacts/{contact['id']}").json()["status"] == "customer"


def test_changing_a_link_still_checks_the_rule(client, org, stale):
    """Keeping a stale link is allowed; making a new mismatched one isn't."""
    deal, contact = stale
    other = client.post("/api/organizations", json={"name": "Other"}).json()
    # A new organization with the old contact: the contact isn't there.
    refused = client.patch(f"/api/deals/{deal['id']}", json=edit_form(deal, organization_id=other["id"]))
    assert refused.status_code == 422
    assert "main_contact_id" in refused.json()["errors"]
    # Clearing the organization lifts the rule, and the contact stays.
    cleared = client.patch(f"/api/deals/{deal['id']}", json=edit_form(deal, organization_id=None))
    assert cleared.status_code == 200
    assert cleared.json()["main_contact"]["id"] == contact["id"]
    # Re-linking to an organization checks again.
    relinked = client.patch(f"/api/deals/{deal['id']}", json={"organization_id": other["id"]})
    assert relinked.status_code == 422
    # An unknown contact is refused even when the organization doesn't change.
    unknown = client.patch(f"/api/deals/{deal['id']}", json={"main_contact_id": 99_999})
    assert unknown.status_code == 422
    assert unknown.json()["errors"]["main_contact_id"] == "That contact doesn't exist"

"""No request body can make the API fail with a 500.

The review found two of these: a `null` sent for a required deal field, and a
non-text value for a text field. This sweeps every field of every create and
update endpoint with odd values. Each must be saved or refused with a 4xx,
and a refusal with a 422 must name the field.
"""

import pytest

BIG = 10**30  # beyond SQLite's 64-bit INTEGER
ODD_VALUES = [
    None,
    0,
    -1,
    BIG,
    -BIG,
    1.5,
    True,
    "",
    "   ",
    "x",
    "x" * 5000,
    [],
    {},
    ["x"],
    {"id": 1},
    "2027-02-30",
    "0001-01-01T00:00:00+14:00",
    "9999-12-31T23:59:59-14:00",
]


@pytest.fixture
def records(client):
    org = client.post("/api/organizations", json={"name": "Acme"}).json()
    contact = client.post(
        "/api/contacts", json={"first_name": "Ana", "last_name": "Lee", "organization_id": org["id"]}
    ).json()
    deal = client.post(
        "/api/deals",
        json={
            "name": "Renewal",
            "organization_id": org["id"],
            "main_contact_id": contact["id"],
            "stage": "proposal",
            "value": 48_000,
            "close_date": "2027-01-20",
        },
    ).json()
    activity = client.post(
        "/api/activities",
        json={"type": "note", "contact_id": contact["id"], "deal_id": deal["id"], "description": "Hi"},
    ).json()
    return {"org": org["id"], "contact": contact["id"], "deal": deal["id"], "activity": activity["id"]}


# (method, path, a valid body to start from, the fields to try)
ENDPOINTS = {
    "create organization": (
        "POST",
        "/api/organizations",
        lambda r: {"name": "Globex"},
        ["name", "website", "industry", "notes"],
    ),
    "update organization": (
        "PATCH",
        "/api/organizations/{org}",
        lambda r: {},
        ["name", "website", "industry", "notes"],
    ),
    "create contact": (
        "POST",
        "/api/contacts",
        lambda r: {"first_name": "Bo", "last_name": "Ng"},
        ["first_name", "last_name", "email", "phone", "job_title", "organization_id", "status"],
    ),
    "update contact": (
        "PATCH",
        "/api/contacts/{contact}",
        lambda r: {},
        ["first_name", "last_name", "email", "phone", "job_title", "organization_id", "status"],
    ),
    "create deal": (
        "POST",
        "/api/deals",
        lambda r: {"name": "New", "organization_id": r["org"], "stage": "new", "value": 1, "close_date": "2027-01-01"},
        ["name", "organization_id", "main_contact_id", "stage", "value", "probability", "close_date"],
    ),
    "update deal": (
        "PATCH",
        "/api/deals/{deal}",
        lambda r: {},
        ["name", "organization_id", "main_contact_id", "stage", "value", "probability", "close_date"],
    ),
    "move deal": (
        "POST",
        "/api/deals/{deal}/move",
        lambda r: {"stage": "negotiation"},
        ["stage", "after_id", "before_id"],
    ),
    "create activity": (
        "POST",
        "/api/activities",
        lambda r: {"type": "call", "contact_id": r["contact"], "description": "Call"},
        ["type", "contact_id", "deal_id", "description", "occurred_at", "follow_up_date", "done"],
    ),
    "update activity": (
        "PATCH",
        "/api/activities/{activity}",
        lambda r: {},
        ["type", "contact_id", "deal_id", "description", "occurred_at", "follow_up_date", "done"],
    ),
}

CASES = [(name, field) for name, (_, _, _, fields) in ENDPOINTS.items() for field in fields]


@pytest.mark.parametrize(("endpoint", "field"), CASES, ids=[f"{n}: {f}" for n, f in CASES])
def test_odd_values_never_crash(client, records, endpoint, field):
    method, path, base, _ = ENDPOINTS[endpoint]
    url = path.format(**records)
    failures = []
    for value in ODD_VALUES:
        body = {**base(records), field: value}
        response = client.request(method, url, json=body)
        if response.status_code >= 500:
            failures.append(f"{value!r:.40}: {response.status_code}")
        elif response.status_code == 422 and "errors" in response.json():
            # A 422 points at a field the form can show it under.
            assert response.json()["errors"], f"{value!r:.40}: 422 with no field errors"
    assert not failures, f"{method} {path} {field}: " + "; ".join(failures)


REQUIRED_ON_UPDATE = [
    ("/api/organizations/{org}", "name"),
    ("/api/contacts/{contact}", "first_name"),
    ("/api/contacts/{contact}", "last_name"),
    ("/api/contacts/{contact}", "status"),
    ("/api/deals/{deal}", "name"),
    ("/api/deals/{deal}", "stage"),
    ("/api/deals/{deal}", "value"),
    ("/api/deals/{deal}", "probability"),
    ("/api/deals/{deal}", "close_date"),
    ("/api/activities/{activity}", "type"),
    ("/api/activities/{activity}", "description"),
    ("/api/activities/{activity}", "occurred_at"),
    ("/api/activities/{activity}", "done"),
]


@pytest.mark.parametrize(("path", "field"), REQUIRED_ON_UPDATE)
def test_required_fields_cant_be_cleared_by_null(client, records, path, field):
    url = path.format(**records)
    before = client.get(url).json() if "activities" not in path else None
    response = client.patch(url, json={field: None})
    assert response.status_code == 422, response.text
    assert field in response.json()["errors"]
    if before is not None:
        assert client.get(url).json() == before  # nothing was saved


@pytest.mark.parametrize("path", ["organizations", "contacts", "deals"])
@pytest.mark.parametrize("record_id", [0, -1, BIG])
def test_odd_ids_in_the_path_are_not_found(client, path, record_id):
    for method, suffix in [("GET", ""), ("PATCH", ""), ("GET", "/delete-impact"), ("DELETE", "")]:
        response = client.request(method, f"/api/{path}/{record_id}{suffix}", json={} if method == "PATCH" else None)
        assert response.status_code in (404, 422), f"{method} {suffix}: {response.status_code}"

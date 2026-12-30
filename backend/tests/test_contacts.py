"""Contacts API: R-REC table, R-PAGE-2."""


def test_crud_and_defaults(client):
    org = client.post("/api/organizations", json={"name": "Acme"}).json()
    created = client.post(
        "/api/contacts",
        json={
            "first_name": "Priya",
            "last_name": "Raman",
            "email": "priya@acme.com",
            "organization_id": org["id"],
            "job_title": "COO",
        },
    )
    assert created.status_code == 201, created.text
    person = created.json()
    assert person["status"] == "lead"
    assert person["name"] == "Priya Raman"
    assert person["organization"] == {"id": org["id"], "name": "Acme"}

    freelancer = client.post("/api/contacts", json={"first_name": "Sam", "last_name": "Solo"}).json()
    assert freelancer["organization"] is None

    updated = client.patch(f"/api/contacts/{person['id']}", json={"status": "qualified", "phone": "+1 555 0100"}).json()
    assert updated["status"] == "qualified" and updated["phone"] == "+1 555 0100"
    assert [c["name"] for c in client.get("/api/contacts").json()] == ["Priya Raman", "Sam Solo"]

    assert client.delete(f"/api/contacts/{person['id']}").status_code == 204
    assert client.get(f"/api/contacts/{person['id']}").status_code == 404


def test_validation(client):
    response = client.post("/api/contacts", json={"first_name": "", "email": "nope", "status": "vip"})
    assert response.status_code == 422
    errors = response.json()["errors"]
    assert set(errors) == {"first_name", "last_name", "email", "status"}
    assert errors["email"] == "Enter a valid email address"


def test_unknown_organization_refused(client):
    response = client.post("/api/contacts", json={"first_name": "A", "last_name": "B", "organization_id": 999})
    assert response.status_code == 422
    assert "organization_id" in response.json()["errors"]


def test_detail_has_organization_and_deals(client):
    org = client.post("/api/organizations", json={"name": "Acme"}).json()
    person = client.post(
        "/api/contacts", json={"first_name": "A", "last_name": "B", "organization_id": org["id"]}
    ).json()
    deal = client.post(
        "/api/deals",
        json={
            "name": "D",
            "organization_id": org["id"],
            "main_contact_id": person["id"],
            "stage": "new",
            "value": 100,
            "close_date": "2027-01-10",
        },
    ).json()
    detail = client.get(f"/api/contacts/{person['id']}").json()
    assert detail["organization"]["name"] == "Acme"
    assert [d["id"] for d in detail["deals"]] == [deal["id"]]

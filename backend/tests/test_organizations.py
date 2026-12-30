"""Organizations API: R-REC table, R-PAGE-1, R-TBL-4."""


def test_crud(client):
    created = client.post(
        "/api/organizations",
        json={"name": "  Northwind Traders ", "website": "northwind.com", "industry": "Retail", "notes": "Big"},
    )
    assert created.status_code == 201, created.text
    org = created.json()
    assert org["name"] == "Northwind Traders"
    assert org["website"] == "https://northwind.com"

    listed = client.get("/api/organizations").json()
    assert [o["name"] for o in listed] == ["Northwind Traders"]

    updated = client.patch(
        f"/api/organizations/{org['id']}", json={"notes": "Bigger", "website": "http://nw.example.com/x"}
    )
    assert updated.status_code == 200
    assert updated.json()["notes"] == "Bigger"
    assert updated.json()["website"] == "http://nw.example.com/x"
    assert updated.json()["name"] == "Northwind Traders"

    assert client.delete(f"/api/organizations/{org['id']}").status_code == 204
    assert client.get(f"/api/organizations/{org['id']}").status_code == 404


def test_list_counts_and_open_value(client, make, conn):
    org = make.org(name="Acme")
    make.contact(organization_id=org["id"])
    make.contact(organization_id=org["id"])
    make.deal(organization_id=org["id"], stage="proposal", value=30_000)
    make.deal(organization_id=org["id"], stage="new", value=5_000)
    make.deal(organization_id=org["id"], stage="won", value=99_000)
    make.org(name="Empty Co")
    conn.commit()
    rows = {o["name"]: o for o in client.get("/api/organizations").json()}
    assert rows["Acme"]["contact_count"] == 2
    assert rows["Acme"]["open_deal_count"] == 2
    assert rows["Acme"]["open_value"] == 35_000
    assert (rows["Empty Co"]["contact_count"], rows["Empty Co"]["open_deal_count"], rows["Empty Co"]["open_value"]) == (
        0,
        0,
        0,
    )


def test_detail_has_contacts_and_deals(client, make, conn):
    org = make.org()
    person = make.contact(organization_id=org["id"])
    deal = make.deal(organization_id=org["id"])
    make.contact()
    conn.commit()
    detail = client.get(f"/api/organizations/{org['id']}").json()
    assert [c["id"] for c in detail["contacts"]] == [person["id"]]
    assert [d["id"] for d in detail["deals"]] == [deal["id"]]


def test_validation(client):
    response = client.post("/api/organizations", json={"name": "  ", "website": "not a site", "industry": "Space"})
    assert response.status_code == 422
    errors = response.json()["errors"]
    assert set(errors) == {"name", "website", "industry"}
    assert errors["name"] == "Required"
    missing = client.post("/api/organizations", json={})
    assert missing.json()["errors"] == {"name": "Required"}


def test_name_cannot_be_emptied(client):
    org = client.post("/api/organizations", json={"name": "Acme"}).json()
    response = client.patch(f"/api/organizations/{org['id']}", json={"name": ""})
    assert response.status_code == 422
    assert "name" in response.json()["errors"]


def test_delete_impact(client):
    org = client.post("/api/organizations", json={"name": "Acme"}).json()
    client.post("/api/contacts", json={"first_name": "A", "last_name": "B", "organization_id": org["id"]})
    assert client.get(f"/api/organizations/{org['id']}/delete-impact").json() == {
        "name": "Acme",
        "contacts": 1,
        "deals": 0,
    }


def test_text_fields_refuse_other_types(client):
    response = client.post("/api/organizations", json={"name": 5})
    assert response.status_code == 422
    assert response.json()["errors"] == {"name": "Enter text"}
    assert client.post("/api/organizations", json={"name": "Acme", "industry": 7}).status_code == 422
    assert client.post("/api/contacts", json={"first_name": ["x"], "last_name": "Lee"}).status_code == 422

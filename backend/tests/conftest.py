"""A temporary database per test, "today" fixed at Fri 18 Dec 2026, and record factories."""

from datetime import date, datetime

import pytest
from app.core import clock, db
from app.core.tables import activities
from fastapi.testclient import TestClient

TODAY = date(2026, 12, 18)
NOW = datetime(2026, 12, 18, 10, 30, 0)


@pytest.fixture(autouse=True)
def database(tmp_path, monkeypatch):
    path = tmp_path / "test.db"
    monkeypatch.setenv("ACCOUNTABLE_DB", str(path))
    engine = db.make_engine(path)
    db.use_engine(engine)
    db.create_all(engine)
    clock.set_now(NOW)
    yield engine
    clock.set_now(None)
    db.use_engine(None)


@pytest.fixture
def conn(database):
    with database.begin() as connection:
        yield connection


@pytest.fixture
def client(database, monkeypatch):
    # Startup would seed an empty database; API tests start from nothing.
    from app import main

    monkeypatch.setattr(main, "prepare_database", lambda: None)

    with TestClient(main.app) as test_client:
        yield test_client


class Factory:
    """Small record factories that go through the services."""

    def __init__(self, conn):
        self.conn = conn
        self.n = 0

    def _next(self):
        self.n += 1
        return self.n

    def org(self, **fields):
        from app.organizations.schemas import OrganizationCreate
        from app.organizations.service import create_organization

        return create_organization(
            self.conn, OrganizationCreate.model_validate({"name": f"Org {self._next()}", **fields})
        )

    def contact(self, **fields):
        from app.contacts.schemas import ContactCreate
        from app.contacts.service import create_contact

        n = self._next()
        return create_contact(
            self.conn, ContactCreate.model_validate({"first_name": "Pat", "last_name": f"Person{n}", **fields})
        )

    def deal(self, **fields):
        from app.deals.schemas import DealCreate
        from app.deals.service import create_deal

        if "organization_id" not in fields:
            fields["organization_id"] = self.org()["id"]
        data = {
            "name": f"Deal {self._next()}",
            "stage": "new",
            "value": 10_000,
            "close_date": date(2027, 1, 15),
            **fields,
        }
        return create_deal(self.conn, DealCreate.model_validate(data))

    def activity(self, **fields):
        """Inserted directly, so tests can make system activities and set any date."""
        now = clock.now()
        data = {
            "type": "note",
            "description": "Something happened",
            "occurred_at": now,
            "done": False,
            "created_at": now,
            "updated_at": now,
            **fields,
        }
        result = self.conn.execute(activities.insert().values(**data))
        return result.inserted_primary_key[0]


@pytest.fixture
def make(conn):
    return Factory(conn)

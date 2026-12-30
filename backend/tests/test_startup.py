"""Startup and persistence: R-RUN-3, R-RUN-4, R-DATA-1."""

from app.core import db
from app.core.tables import organizations
from app.main import app
from app.seed import seed, seed_if_empty
from fastapi.testclient import TestClient
from sqlalchemy import func, select, text


def count(engine, table=organizations):
    with engine.connect() as conn:
        return conn.execute(select(func.count()).select_from(table)).scalar_one()


def test_missing_database_is_created_and_seeded(tmp_path, monkeypatch):
    path = tmp_path / "fresh" / "new.db"
    monkeypatch.setenv("ACCOUNTABLE_DB", str(path))
    db.use_engine(None)
    assert not path.exists()
    with TestClient(app) as client:
        assert len(client.get("/api/organizations").json()) == 15
        assert client.get("/api/dashboard").json()["kpis"]["open_count"] == 13
    assert path.exists()


def test_empty_database_is_seeded(database):
    assert count(database) == 0
    assert seed_if_empty(database) is True
    assert count(database) == 15


def test_database_with_data_is_left_alone(database):
    with database.begin() as conn:
        conn.execute(
            organizations.insert().values(
                name="Mine", created_at=text("CURRENT_TIMESTAMP"), updated_at=text("CURRENT_TIMESTAMP")
            )
        )
    assert seed_if_empty(database) is False
    assert count(database) == 1


def test_data_survives_a_new_engine(tmp_path, monkeypatch):
    """A new engine on the same file stands in for a restart."""
    path = tmp_path / "keep.db"
    monkeypatch.setenv("ACCOUNTABLE_DB", str(path))
    db.use_engine(None)
    with TestClient(app) as client:
        created = client.post("/api/organizations", json={"name": "Kept Ltd"}).json()
    db.use_engine(None)
    restarted = db.make_engine(path)
    with restarted.connect() as conn:
        names = conn.execute(select(organizations.c.name)).scalars().all()
    restarted.dispose()
    assert "Kept Ltd" in names and created["id"]


def test_seed_resets_while_another_connection_is_open(database):
    seed_if_empty(database)
    with database.begin() as conn:
        conn.execute(
            organizations.insert().values(
                name="Extra", created_at=text("CURRENT_TIMESTAMP"), updated_at=text("CURRENT_TIMESTAMP")
            )
        )
    other = db.make_engine(db.database_path())
    with other.connect() as reader:
        reader.execute(select(organizations)).all()  # an open connection, like the running app
        with database.begin() as conn:
            seed(conn)
        assert count(database) == 15
        names = reader.execute(select(organizations.c.name)).scalars().all()
        assert "Extra" not in names
    other.dispose()


def test_foreign_keys_are_on(database):
    with database.connect() as conn:
        assert conn.execute(text("PRAGMA foreign_keys")).scalar_one() == 1

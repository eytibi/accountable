"""Engine, settings and table creation.

The database path comes from ACCOUNTABLE_DB, default data/accountable.db.
A relative path is resolved from the repo root, not the working directory.
"""

import os
from collections.abc import Generator
from contextlib import contextmanager
from pathlib import Path

from sqlalchemy import Connection, Engine, Table, create_engine, event

from app.core.tables import metadata

REPO_ROOT = Path(__file__).resolve().parents[3]
DEFAULT_DB = "data/accountable.db"

_engine: Engine | None = None


def database_path() -> Path:
    path = Path(os.environ.get("ACCOUNTABLE_DB", DEFAULT_DB))
    return path if path.is_absolute() else REPO_ROOT / path


def make_engine(path: Path) -> Engine:
    path.parent.mkdir(parents=True, exist_ok=True)
    engine = create_engine(f"sqlite:///{path}", connect_args={"timeout": 15, "check_same_thread": False})

    @event.listens_for(engine, "connect")
    def _on_connect(dbapi_connection, _record):
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA foreign_keys = ON")
        cursor.execute("PRAGMA journal_mode = WAL")
        cursor.execute("PRAGMA busy_timeout = 15000")
        cursor.close()

    return engine


def get_engine() -> Engine:
    global _engine
    if _engine is None:
        _engine = make_engine(database_path())
    return _engine


def use_engine(engine: Engine | None) -> None:
    """Swap the engine, for tests. None makes the next call build it from settings."""
    global _engine
    if _engine is not None and _engine is not engine:
        _engine.dispose()
    _engine = engine


def create_all(engine: Engine | None = None) -> None:
    metadata.create_all(engine or get_engine())


@contextmanager
def transaction() -> Generator[Connection]:
    """One transaction, committed before the caller returns (R-DATA-1)."""
    with get_engine().begin() as conn:
        yield conn


def insert_row(conn: Connection, table: Table, **values: object) -> int:
    """Add a row and return its id."""
    return conn.execute(table.insert().values(**values).returning(table.c.id)).scalar_one()

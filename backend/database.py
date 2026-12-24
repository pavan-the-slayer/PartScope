"""PartsScope database layer.

Supports PostgreSQL (main app DB) and SQLite (local offline cache).
MongoDB is intentionally NOT wired in for the initial prototype.
"""

import sqlite3
import os
from contextlib import contextmanager

try:
    import psycopg2
    from psycopg2.extras import RealDictCursor
    HAS_POSTGRES = True
except Exception:  # pragma: no cover - psycopg2 optional
    psycopg2 = None
    RealDictCursor = None
    HAS_POSTGRES = False

from config import config


class Database:
    """Thin wrapper around PostgreSQL (preferred) with SQLite fallback."""

    def __init__(self, database_url=None, sqlite_path=None):
        self.database_url = database_url or config.DATABASE_URL
        self.sqlite_path = sqlite_path or config.SQLITE_CACHE_PATH
        self.use_postgres = HAS_POSTGRES and self.database_url.startswith("postgresql")
        self._conn = None

    def connect(self):
        if self.use_postgres:
            self._conn = psycopg2.connect(self.database_url)
            self._conn.autocommit = False
        else:
            os.makedirs(os.path.dirname(self.sqlite_path) or ".", exist_ok=True)
            self._conn = sqlite3.connect(self.sqlite_path)
            self._conn.row_factory = sqlite3.Row
        return self._conn

    def close(self):
        if self._conn:
            self._conn.close()
            self._conn = None

    @contextmanager
    def cursor(self):
        conn = self._conn or self.connect()
        cur = conn.cursor(cursor_factory=RealDictCursor) if self.use_postgres else conn.cursor()
        try:
            yield cur
            conn.commit()
        except Exception:
            conn.rollback()
            raise
        finally:
            cur.close()

    def execute(self, sql, params=None):
        with self.cursor() as cur:
            cur.execute(sql, params or ())
            return cur

    def fetchall(self, sql, params=None):
        with self.cursor() as cur:
            cur.execute(sql, params or ())
            return cur.fetchall()

    def fetchone(self, sql, params=None):
        with self.cursor() as cur:
            cur.execute(sql, params or ())
            return cur.fetchone()


# Module-level singleton
db = Database()


def init_db(seed=False):
    """Initialize the database schema. No demo data is seeded."""
    schema_path = os.path.join(os.path.dirname(__file__), "schema.sql")
    with open(schema_path, "r", encoding="utf-8") as f:
        schema = f.read()

    conn = db.connect()
    try:
        cur = conn.cursor()
        # Split schema into individual statements
        for statement in [s.strip() for s in schema.split(";") if s.strip()]:
            cur.execute(statement)
        conn.commit()
    finally:
        cur.close()
        db.close()


if __name__ == "__main__":
    init_db(seed=False)
    print("Database initialized (no demo data).")

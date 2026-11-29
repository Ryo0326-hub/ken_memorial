"""Verify PostgreSQL fixture preflight without opening any network connection."""

from contextlib import contextmanager
from types import SimpleNamespace

import pytest

from tests.integration import migrated_postgres


def test_postgres_fixture_rejects_populated_public_schema_before_writes(monkeypatch):
    monkeypatch.setenv("TEST_DATABASE_URL", "postgresql://ken_test:ken_test@127.0.0.1:55432/ken_memorial_test")
    statements = []

    class FakeEngine:
        @contextmanager
        def begin(self):
            yield self

        def execute(self, statement):
            sql = str(statement)
            statements.append(sql)
            assert sql.lstrip().startswith("SELECT"), "Preflight must reject before any write"
            return SimpleNamespace(scalars=lambda: SimpleNamespace(all=lambda: ["alembic_version", "tributes"]))

        def dispose(self):
            pass

    monkeypatch.setattr(migrated_postgres, "create_engine", lambda *args, **kwargs: FakeEngine())
    with pytest.raises(ValueError, match="public"), migrated_postgres.migrated_postgres(monkeypatch):
        pytest.fail("A populated database must not be handed to the caller")
    assert len(statements) == 1

"""Provision a migrated schema on the guarded, disposable PostgreSQL target."""

import os
import uuid
from contextlib import contextmanager
from pathlib import Path

from alembic import command
from alembic.config import Config
from sqlalchemy import create_engine, text

from tests.integration.database import test_database_url


@contextmanager
def migrated_postgres(monkeypatch):
    """Migrate a unique schema, then remove that schema even when a test fails."""
    # Configuration mistakes fail this explicit suite rather than silently skipping it.
    url = test_database_url(os.getenv("TEST_DATABASE_URL"))
    for name in tuple(os.environ):
        if name.startswith("PG"):
            monkeypatch.delenv(name)
    # Alembic uses the application env.py; libpq receives the same explicit address.
    hostaddr = "::1" if url.host == "::1" else "127.0.0.1"
    monkeypatch.setenv("PGHOSTADDR", hostaddr)
    schema = "phase0_" + uuid.uuid4().hex
    admin = create_engine(url, connect_args={"connect_timeout": 5, "hostaddr": hostaddr})
    engine = None
    created = False
    try:
        with admin.begin() as conn:
            public_relations = conn.execute(text(
                "SELECT c.relname FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace "
                "WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p', 'v', 'm', 'f')"
            )).scalars().all()
            if public_relations:
                raise ValueError("Refusing populated public schema; use a fresh disposable test database")
            conn.execute(text("CREATE EXTENSION IF NOT EXISTS vector WITH SCHEMA public"))
            conn.execute(text(f'CREATE SCHEMA "{schema}"'))
        created = True
        # Keep encoded '%' URL parameters out of Alembic's ConfigParser. libpq
        # passes these options to every migration connection instead.
        options = f"-csearch_path={schema},public -clock_timeout=5000 -cstatement_timeout=15000"
        monkeypatch.setenv("DATABASE_URL", url.render_as_string(hide_password=False))
        monkeypatch.setenv("PGOPTIONS", options)
        config = Config(str(Path(__file__).resolve().parents[2] / "alembic.ini"))
        config.set_main_option("script_location", str(Path(__file__).resolve().parents[2] / "alembic"))
        command.upgrade(config, "head")
        engine = create_engine(url, connect_args={"options": options, "hostaddr": hostaddr, "connect_timeout": 5})
        with engine.connect() as conn:
            # Prevent search_path fallback from silently exercising public tables.
            for table in ("alembic_version", "tributes", "persona_profiles", "memory_chunks"):
                owner = conn.scalar(text(
                    "SELECT n.nspname FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace "
                    "WHERE c.oid = to_regclass(:table)"
                ), {"table": table})
                assert owner == schema, f"{table} resolved outside the isolated schema"
        yield engine
    finally:
        if engine is not None:
            engine.dispose()
        if created:
            with admin.begin() as conn:
                conn.execute(text(f'DROP SCHEMA IF EXISTS "{schema}" CASCADE'))
        admin.dispose()

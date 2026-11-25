"""Real migration/vector checks. Run explicitly against compose.test.yml only."""

import os
import uuid
from pathlib import Path

import pytest
from alembic import command
from alembic.config import Config
from sqlalchemy import create_engine, text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.models.ai import MemoryChunkModel, PersonaProfileModel
from app.models.tribute import TributeModel
from app.services.ai.memory import retrieve_memories
from tests.integration.database import test_database_url

pytestmark = [pytest.mark.postgres, pytest.mark.enable_socket]


@pytest.fixture
def postgres_engine(monkeypatch):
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
        options = f"-csearch_path={schema},public"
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


def test_full_migration_chain_and_single_active_profile_constraint(postgres_engine):
    with postgres_engine.connect() as conn:
        assert conn.scalar(text("SELECT version_num FROM alembic_version")) == "0009_expand_tribute_type"
        assert conn.scalar(text("SELECT extversion FROM pg_extension WHERE extname='vector'"))
    with Session(postgres_engine) as db:
        # Migration 0007 already inserts draft version 1. Distinct versions
        # ensure the failure below proves the partial active-status index.
        db.add(PersonaProfileModel(version=2, status="active", profile={}, change_note="Synthetic profile", created_by="Test admin"))
        db.commit()
        db.add(PersonaProfileModel(version=3, status="active", profile={}, change_note="Second synthetic profile", created_by="Test admin"))
        with pytest.raises(IntegrityError) as error:
            db.commit()
        assert error.value.orig.diag.constraint_name == "uq_persona_one_active"
        db.rollback()


def test_postgres_vector_ranking_and_consent_withdrawal(postgres_engine):
    with Session(postgres_engine) as db:
        ids = []
        for index, vector in enumerate(([1.0, 0.0], [0.8, 0.6])):
            tribute = TributeModel(
                type="message", content="A synthetic approved memory for vector testing.",
                display_mode="anonymous", public_display_name="Anonymous", sticky_note_color="mint",
                pen_style="classic", paper_theme="plain", decorations=[], status="approved", visibility="public",
                ai_consent=True, ai_consent_basis="submitter_opt_in", ai_consent_policy_version="test-v1",
                ai_use_status="included", ai_redacted_content="Synthetic sanitized text.",
            )
            db.add(tribute)
            db.flush()
            ids.append(tribute.id)
            db.add(MemoryChunkModel(
                tribute_id=tribute.id, chunk_index=0, content=f"Synthetic snippet {index}",
                content_hash=f"synthetic-hash-{index}", embedding=vector + [0.0] * 1534,
                embedding_model="text-embedding-3-small",
            ))
        db.commit()
        query = [1.0] + [0.0] * 1535
        assert [item.tribute.id for item in retrieve_memories(db, query)] == ids
        # Reverse the nearest neighbor on the same rows: insertion order cannot pass both.
        reverse_query = [0.6, 0.8] + [0.0] * 1534
        assert [item.tribute.id for item in retrieve_memories(db, reverse_query)] == ids[::-1]
        first = db.get(TributeModel, ids[0])
        first.ai_consent = False
        db.commit()
        # The chunk still exists, so this checks query-time eligibility rather than cleanup.
        assert [item.tribute.id for item in retrieve_memories(db, query)] == [ids[1]]

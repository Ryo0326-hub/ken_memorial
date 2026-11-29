"""Real migration/vector checks. Run explicitly against compose.test.yml only."""

import os
import uuid
from concurrent.futures import ThreadPoolExecutor
from dataclasses import replace
from threading import Barrier, Event
from pathlib import Path

import pytest
from alembic import command
from alembic.config import Config
from sqlalchemy import create_engine, func, select, text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.models.ai import ChatRateEventModel, MemoryChunkModel, PersonaProfileModel
from app.models.tribute import TributeModel
from app.schemas.admin import AdminAIIncludeRequest
from app.schemas.persona import PersonaCreate, PersonaProfileContent
from app.services import abuse_control
from app.services.ai import rate_limit
from app.services.ai.governance import exclude_tribute_memory, include_tribute_memory
from app.services.ai.memory import retrieve_memories
from app.services.ai.persona import activate_persona_by_id, create_persona
from app.services.errors import RateLimitedError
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


def test_full_migration_chain_and_single_active_profile_constraint(postgres_engine):
    with postgres_engine.connect() as conn:
        assert conn.scalar(text("SELECT version_num FROM alembic_version")) == "0010_ai_index_revision"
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


def test_parallel_persona_creation_and_activation(postgres_engine):
    count = 6
    barrier = Barrier(count, timeout=10)

    def create_draft(index):
        with Session(postgres_engine, autoflush=False) as db:
            payload = PersonaCreate(
                profile=PersonaProfileContent(values=[f"Synthetic value {index}"]),
                change_note=f"Synthetic draft {index}",
            )
            barrier.wait()
            draft = create_persona(db, payload, "Test administrator")
            return draft.id, draft.version

    with ThreadPoolExecutor(max_workers=count) as pool:
        created = list(pool.map(create_draft, range(count)))
        assert sorted(version for _, version in created) == list(range(2, count + 2))
        ids = [profile_id for profile_id, _ in created]

        def activate_profile(profile_id):
            with Session(postgres_engine, autoflush=False) as db:
                barrier.wait()
                activate_persona_by_id(db, profile_id, "Test administrator")

        list(pool.map(activate_profile, ids))

    with Session(postgres_engine) as db:
        rows = list(db.scalars(select(PersonaProfileModel).where(PersonaProfileModel.id.in_(ids))))
        assert sum(row.status == "active" for row in rows) == 1
        assert sum(row.status == "archived" for row in rows) == count - 1


@pytest.mark.parametrize("shared_key", ["session", "network"])
def test_concurrent_rate_limit_consumes_one_allowance(postgres_engine, monkeypatch, shared_key):
    monkeypatch.setattr(rate_limit, "settings", replace(
        rate_limit.settings,
        ai_chat_burst_limit=1 if shared_key == "session" else 50,
        ai_chat_daily_limit=1 if shared_key == "network" else 50,
    ))
    count = 6
    barrier = Barrier(count, timeout=10)

    def admit(index):
        session_id = "common-session" if shared_key == "session" else f"session-{index}"
        host = "common-host" if shared_key == "network" else f"host-{index}"
        with Session(postgres_engine, autoflush=False) as db:
            barrier.wait()
            try:
                rate_limit.enforce_rate_limit(db, session_id, host)
                return True
            except rate_limit.RateLimitExceeded:
                assert not db.in_transaction()
                return False

    with ThreadPoolExecutor(max_workers=count) as pool:
        assert sum(pool.map(admit, range(count))) == 1
    with Session(postgres_engine) as db:
        assert db.scalar(select(func.count(ChatRateEventModel.id))) == 2


def test_exclusion_can_commit_during_embedding(postgres_engine):
    with Session(postgres_engine) as db:
        tribute = TributeModel(
            type="message", content="A synthetic approved memory for concurrency testing.",
            display_mode="anonymous", public_display_name="Anonymous",
            status="approved", visibility="public", ai_consent=True,
            ai_consent_basis="submitter_opt_in", ai_consent_policy_version="test",
            ai_use_status="excluded",
        )
        db.add(tribute)
        db.commit()
        tribute_id = tribute.id

    embedding_started = Event()
    exclusion_committed = Event()

    class WaitingEmbedder:
        def embed(self, texts):
            embedding_started.set()
            if not exclusion_committed.wait(timeout=10):
                raise TimeoutError("Test did not commit exclusion before the deadline")
            return [[1.0] + [0.0] * 1535 for _ in texts]

    def include():
        with Session(postgres_engine, autoflush=False) as db:
            result = include_tribute_memory(
                db, tribute_id, AdminAIIncludeRequest(ai_redacted_content="Reviewed synthetic text."),
                WaitingEmbedder,
            )
            return result.ai_use_status

    with ThreadPoolExecutor(max_workers=1) as pool:
        pending = pool.submit(include)
        try:
            assert embedding_started.wait(timeout=10)
            with Session(postgres_engine, autoflush=False) as db:
                assert db.get(TributeModel, tribute_id).ai_use_status == "pending_review"
                exclude_tribute_memory(db, tribute_id)
        finally:
            exclusion_committed.set()
        assert pending.result(timeout=10) == "excluded"

    with Session(postgres_engine) as db:
        assert db.scalar(select(func.count(MemoryChunkModel.id))) == 0
        assert retrieve_memories(db, [1.0] + [0.0] * 1535) == []



@pytest.mark.parametrize(("scope", "policy", "limit_field"), [
    ("login", abuse_control.admit_login_attempt, "admin_login_limit"),
    ("submission", abuse_control.admit_submission_attempt, "submission_limit"),
])
def test_concurrent_public_requests_share_allowance(postgres_engine, monkeypatch, scope, policy, limit_field):
    monkeypatch.setattr(abuse_control, "settings", replace(abuse_control.settings, **{limit_field: 1}))
    count = 6
    barrier = Barrier(count, timeout=10)

    def admit(_index):
        with Session(postgres_engine, autoflush=False) as db:
            barrier.wait()
            try:
                policy(db, "198.51.100.92")
            except RateLimitedError:
                assert not db.in_transaction()
                return False
            return True

    with ThreadPoolExecutor(max_workers=count) as pool:
        assert sum(pool.map(admit, range(count))) == 1
    with Session(postgres_engine) as db:
        events = list(db.scalars(select(ChatRateEventModel)))
        assert len(events) == 1 and events[0].scope == scope
        assert len(events[0].rate_key) == 64

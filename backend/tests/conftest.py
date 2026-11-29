"""Isolated test configuration; never inherit deployment credentials or data."""

import os
from collections.abc import Iterator

# libpq environment values can redirect an otherwise explicit localhost URL.
# PostgreSQL tests supply their own schema options after this root setup.
for name in tuple(os.environ):
    if name.startswith("PG"):
        os.environ.pop(name)

# This runs before test modules import app.config and create the global engine.
# Explicit assignment (not setdefault) prevents a developer's real .env winning.
os.environ.update(
    PYTHON_DOTENV_DISABLED="1",
    APP_ENV="test",
    ADMIN_PASSWORD_HASH="",
    CORS_ALLOW_ORIGINS="http://localhost:5173,http://127.0.0.1:5173",
    CORS_ALLOW_ORIGIN_REGEX="",
    ADMIN_LOGIN_LIMIT="10",
    SUBMISSION_LIMIT="20",
    RATE_LIMIT_HMAC_SECRET="test-rate-limit-secret-for-synthetic-data",
    DATABASE_URL="sqlite+pysqlite:///:memory:",
    OPENAI_API_KEY="",
    OPENAI_CHAT_MODEL="phase0-fake-chat-model",
    OPENAI_EMBEDDING_MODEL="text-embedding-3-small",
    OPENAI_MODERATION_MODEL="phase0-fake-moderation-model",
    AI_CHAT_ENABLED="false",
    AI_SAFETY_HMAC_SECRET="phase0-test-hmac-secret",
    AI_CHAT_DAILY_LIMIT="50",
    AI_CHAT_BURST_LIMIT="10",
    AI_RETRIEVAL_THRESHOLD="0.28",
    AI_REQUEST_TIMEOUT_SECONDS="30",
    AI_NOTICE_VERSION="phase0-test-notice",
    AI_CONSENT_POLICY_VERSION="phase0-test-consent",
    ADMIN_EMAIL="admin@example.test",
    ADMIN_PASSWORD="test-password-only",
    ADMIN_JWT_SECRET="phase0-test-signing-secret-at-least-32-bytes",
)

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from app.db import Base, get_db
from app.main import app
from app.models.tribute import TributeModel
from app.integrations.openai_gateway import OpenAIGateway


@pytest.fixture(autouse=True)
def forbid_live_ai(monkeypatch):
    """Fail even if application code catches an accidental provider invocation."""
    attempts = []

    def reject_provider(*args, **kwargs):
        attempts.append(True)
        raise AssertionError("Tests must inject a fake AI gateway")

    monkeypatch.setattr(OpenAIGateway, "__init__", reject_provider)
    yield
    assert not attempts, "A test attempted to construct the live AI gateway"


@pytest.fixture
def db_session() -> Iterator[Session]:
    """Provide one disposable DB shared by the test and HTTP dependency."""
    engine = create_engine(
        "sqlite+pysqlite:///:memory:",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    Base.metadata.create_all(engine)
    with Session(engine) as session:
        yield session
    engine.dispose()


@pytest.fixture
def api_client(db_session) -> Iterator[TestClient]:
    """Replace persistence only; retain real routing, validation, and auth."""
    def override_db():
        yield db_session

    previous = app.dependency_overrides.copy()
    app.dependency_overrides[get_db] = override_db
    try:
        with TestClient(app) as client:
            yield client
    finally:
        app.dependency_overrides.clear()
        app.dependency_overrides.update(previous)


@pytest.fixture
def tribute_factory(db_session):
    """Seed synthetic records with explicit private/public attributes."""
    def create(**overrides):
        values = dict(
            type="message",
            title="A synthetic memory",
            content="A synthetic tribute long enough for submission validation.",
            display_mode="anonymous",
            submitted_name="Private test contributor",
            public_display_name="Anonymous",
            sticky_note_color="mint",
            pen_style="classic",
            paper_theme="plain",
            decorations=[],
            status="approved",
            visibility="public",
            moderation_notes="Private moderator note",
            ai_consent=False,
            ai_use_status="excluded",
        )
        values.update(overrides)
        tribute = TributeModel(**values)
        db_session.add(tribute)
        db_session.commit()
        db_session.refresh(tribute)
        return tribute

    return create

"""Regression checks for startup, admin credentials, and public allowances."""

import os
import subprocess
import sys
from pathlib import Path

import pytest
from sqlalchemy import select

from app.models.ai import ChatRateEventModel

LOGIN = {"email": "admin@example.test", "password": "test-password-only"}
SUBMISSION = {"type": "message", "content": "A synthetic tribute for admission testing.", "display_mode": "anonymous"}


@pytest.mark.parametrize("prefix", ["/api", "/api/v1"])
def test_login_attempts_across_aliases_are_counted(api_client, db_session, prefix):
    for _ in range(10):
        response = api_client.post(f"{prefix}/admin/login", json={**LOGIN, "password": "wrong"})
        assert response.status_code == 401
    alternate = "/api/v1" if prefix == "/api" else "/api"
    blocked = api_client.post(f"{alternate}/admin/login", json=LOGIN)
    assert blocked.status_code == 429
    rows = list(db_session.scalars(select(ChatRateEventModel)))
    assert len(rows) == 10
    assert all(row.scope == "login" and len(row.rate_key) == 64 for row in rows)


def test_submission_allowance_is_shared_across_aliases(api_client):
    for _ in range(20):
        assert api_client.post("/api/tributes", json=SUBMISSION).status_code == 201
    assert api_client.post("/api/v1/submissions", json=SUBMISSION).status_code == 429
    assert api_client.post("/api/admin/login", json=LOGIN).status_code == 200


def test_production_startup_fails_closed_without_printing_secret_values():
    env = dict(
        os.environ, APP_ENV="production", ADMIN_JWT_SECRET="synthetic-short-secret",
        DATABASE_URL="postgresql://ken_user:synthetic-password@db.example.test/ken",
    )
    command = [sys.executable, "-c", "import app.main"]
    result = subprocess.run(command, cwd=Path(__file__).resolve().parents[1], env=env, capture_output=True, text=True, check=False)
    assert result.returncode != 0
    assert "Configuration error: ADMIN_JWT_SECRET" in result.stderr
    assert "synthetic-short-secret" not in result.stderr


@pytest.fixture(scope="module")
def production_env():
    from app.passwords import hash_password

    return {
        "APP_ENV": "production",
        "DATABASE_URL": "postgresql+psycopg://ken_user:synthetic-db-password@db.example.test/ken",
        "ADMIN_EMAIL": LOGIN["email"],
        "ADMIN_PASSWORD_HASH": hash_password("synthetic-new-admin-password"),
        "ADMIN_JWT_SECRET": "synthetic-signing-key-471f9d1366fcc2bd31c0",
        "RATE_LIMIT_HMAC_SECRET": "synthetic-allowance-key-a082f119770c21e63775",
    }


def test_production_hash_login_rehearsal(production_env, api_client, monkeypatch):
    from app import security
    from app.config import Settings

    # Rehearse credential switching with actual HTTP wiring and a disposable DB.
    configured = Settings.from_environment(dict(production_env, ADMIN_PASSWORD="old-plain-text"))
    monkeypatch.setattr(security, "settings", configured)
    email = LOGIN["email"]
    for password in ("wrong", "old-plain-text"):
        response = api_client.post("/api/admin/login", json={"email": email, "password": password})
        assert response.status_code == 401
    accepted = api_client.post("/api/v1/admin/login", json={
        "email": email, "password": "synthetic-new-admin-password",
    })
    assert accepted.status_code == 200
    credentials = {"Authorization": f"Bearer {accepted.json()['access_token']}"}
    assert api_client.get("/api/admin/tributes", headers=credentials).status_code == 200
    assert configured.admin_password == ""
    assert "synthetic-db-password" not in repr(configured)


@pytest.mark.parametrize(("name", "value"), [
    ("ADMIN_EMAIL", "admin@kenmemorial.local"),
    ("ADMIN_EMAIL", "admin@@example.test"),
    ("ADMIN_EMAIL", "admin@"),
    ("ADMIN_EMAIL", "@example.test"),
    ("ADMIN_JWT_SECRET", "change-this-admin-jwt-secret"),
    ("ADMIN_PASSWORD_HASH", ""),
    ("ADMIN_PASSWORD_HASH", "malformed-hash"),
    ("RATE_LIMIT_HMAC_SECRET", "replace-with-a-long-placeholder-rate-limit-secret"),
    ("DATABASE_URL", "postgresql+psycopg://postgres:postgres@localhost/ken"),
])
def test_production_rejects_demo_or_invalid_values(production_env, name, value):
    from app.config import ConfigurationError, Settings

    with pytest.raises(ConfigurationError, match=name):
        Settings.from_environment(production_env | {name: value})


def test_production_rejects_hash_of_demo_password(production_env):
    from app.config import ConfigurationError, Settings
    from app.passwords import hash_password

    with pytest.raises(ConfigurationError, match="ADMIN_PASSWORD_HASH"):
        Settings.from_environment(production_env | {"ADMIN_PASSWORD_HASH": hash_password("change-me")})


def test_login_allowance_resets_after_its_window(api_client, db_session, monkeypatch):
    from dataclasses import replace
    from datetime import datetime, timedelta, timezone

    from app.services import abuse_control

    monkeypatch.setattr(abuse_control, "settings", replace(abuse_control.settings, admin_login_limit=1))
    assert api_client.post("/api/admin/login", json=LOGIN).status_code == 200
    assert api_client.post(
        "/api/v1/admin/login", json=LOGIN, headers={"X-Forwarded-For": "198.51.100.92"},
    ).status_code == 429
    event = db_session.scalars(select(ChatRateEventModel)).one()
    event.created_at = datetime.now(timezone.utc) - timedelta(minutes=16)
    db_session.commit()
    assert api_client.post("/api/v1/admin/login", json=LOGIN).status_code == 200


@pytest.mark.parametrize("slot", ["ADMIN_JWT_SECRET", "RATE_LIMIT_HMAC_SECRET", "AI_SAFETY_HMAC_SECRET"])
def test_production_rejects_bundled_development_key_in_every_slot(production_env, slot):
    from app.config import ConfigurationError, LOCAL_RATE_SECRET, Settings

    env = production_env | {
        "AI_CHAT_ENABLED": "true",
        "AI_SAFETY_HMAC_SECRET": "synthetic-ai-key-18b038030c9715d450cf",
        "OPENAI_API_KEY": "synthetic-provider-key",
        slot: LOCAL_RATE_SECRET,
    }
    with pytest.raises(ConfigurationError, match=slot):
        Settings.from_environment(env)

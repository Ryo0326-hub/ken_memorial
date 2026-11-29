"""Load validated settings for the API and migration runner."""

from __future__ import annotations

import os
from collections.abc import Mapping
from dataclasses import dataclass, field
from pathlib import Path

from dotenv import load_dotenv
from sqlalchemy.engine import make_url
from sqlalchemy.exc import ArgumentError

from app.passwords import DEMO_PASSWORDS, is_password_hash, verify_password

BACKEND_DIR = Path(__file__).resolve().parents[1]
PROJECT_DIR = BACKEND_DIR.parent
LOCAL_DATABASE = "postgresql+psycopg://postgres:postgres@localhost:5432/ken_memorial"
LOCAL_ADMIN = "admin@kenmemorial.local"
LOCAL_SIGNING_SECRET = "change-this-admin-jwt-secret"
LOCAL_RATE_SECRET = "kenmemory-development-rate-limits"
_LOCAL_SECRETS = frozenset({LOCAL_SIGNING_SECRET, LOCAL_RATE_SECRET})
_PLACEHOLDER_SECRETS = (
    "change-", "replace-", "example-", "your-", "placeholder", "test-", "development-",
)


class ConfigurationError(RuntimeError):
    """Report settings by variable name without exposing their values."""


def _boolean(env: Mapping[str, str], name: str, default: bool) -> bool:
    value = env.get(name, str(default)).strip().lower()
    if value in {"1", "true", "yes", "on"}:
        return True
    if value in {"0", "false", "no", "off"}:
        return False
    raise ConfigurationError(f"Configuration error: {name} must be a boolean")


def _positive_int(env: Mapping[str, str], name: str, default: int) -> int:
    try:
        value = int(env.get(name, str(default)))
        if value > 0:
            return value
    except ValueError:
        pass
    raise ConfigurationError(f"Configuration error: {name} must be a positive integer")


def _threshold(env: Mapping[str, str]) -> float:
    try:
        value = float(env.get("AI_RETRIEVAL_THRESHOLD", "0.28"))
        if -1 <= value <= 1:
            return value
    except ValueError:
        pass
    raise ConfigurationError("Configuration error: AI_RETRIEVAL_THRESHOLD must be between -1 and 1")


def _production_secret(name: str, value: str) -> None:
    normalized = value.strip().lower()
    if (
        len(normalized.encode("utf-8")) < 32
        or normalized in _LOCAL_SECRETS
        or normalized.startswith(_PLACEHOLDER_SECRETS)
    ):
        raise ConfigurationError(f"Configuration error: {name} needs a dedicated random secret of at least 32 bytes")


def _validate_database(database_url: str, production: bool) -> None:
    try:
        url = make_url(database_url)
    except (ArgumentError, ValueError):
        raise ConfigurationError("Configuration error: DATABASE_URL is invalid") from None
    if production and (
        url.drivername not in {"postgresql", "postgresql+psycopg", "postgres"}
        or not url.database
        or (url.username == "postgres" and url.password == "postgres")
    ):
        raise ConfigurationError("Configuration error: DATABASE_URL needs a production PostgreSQL connection")


@dataclass(frozen=True)
class Settings:
    app_env: str
    database_url: str = field(repr=False)
    admin_email: str = field(repr=False)
    admin_password: str = field(repr=False)
    admin_password_hash: str = field(repr=False)
    admin_jwt_secret: str = field(repr=False)
    rate_limit_hmac_secret: str = field(repr=False)
    admin_login_limit: int
    submission_limit: int
    openai_api_key: str = field(repr=False)
    openai_chat_model: str
    openai_embedding_model: str
    openai_moderation_model: str
    ai_chat_enabled: bool
    ai_chat_daily_limit: int
    ai_chat_burst_limit: int
    ai_safety_hmac_secret: str = field(repr=False)
    ai_retrieval_threshold: float
    ai_request_timeout_seconds: int
    ai_notice_version: str
    ai_consent_policy_version: str

    @classmethod
    def from_environment(cls, env: Mapping[str, str]) -> Settings:
        """Default to production and require an explicit local or test opt-in."""
        mode = env.get("APP_ENV", "production").strip().lower()
        if mode not in {"production", "development", "test"}:
            raise ConfigurationError("Configuration error: APP_ENV must be production, development, or test")
        production = mode == "production"

        database = env.get("DATABASE_URL", "").strip() or ("" if production else LOCAL_DATABASE)
        admin_email = env.get("ADMIN_EMAIL", "" if production else LOCAL_ADMIN).strip()
        password_hash = env.get("ADMIN_PASSWORD_HASH", "").strip()
        signing_secret = env.get("ADMIN_JWT_SECRET", "" if production else LOCAL_SIGNING_SECRET)
        rate_secret = env.get("RATE_LIMIT_HMAC_SECRET", "" if production else LOCAL_RATE_SECRET)
        ai_secret = env.get("AI_SAFETY_HMAC_SECRET", "")
        api_key = env.get("OPENAI_API_KEY", "").strip()
        ai_enabled = _boolean(env, "AI_CHAT_ENABLED", False)

        _validate_database(database, production)
        if password_hash and not is_password_hash(password_hash):
            raise ConfigurationError("Configuration error: ADMIN_PASSWORD_HASH has an invalid format")
        if production:
            local_part, _, domain = admin_email.partition("@")
            if (
                not local_part or not domain or "@" in domain
                or any(char.isspace() for char in admin_email) or admin_email.lower() == LOCAL_ADMIN
            ):
                raise ConfigurationError("Configuration error: ADMIN_EMAIL needs a production administrator email")
            _production_secret("ADMIN_JWT_SECRET", signing_secret)
            _production_secret("RATE_LIMIT_HMAC_SECRET", rate_secret)
            if not password_hash or any(verify_password(candidate, password_hash) for candidate in DEMO_PASSWORDS):
                raise ConfigurationError("Configuration error: ADMIN_PASSWORD_HASH needs a non-demo password")
            if ai_enabled:
                _production_secret("AI_SAFETY_HMAC_SECRET", ai_secret)
                if not api_key or api_key.lower().startswith(_PLACEHOLDER_SECRETS):
                    raise ConfigurationError("Configuration error: OPENAI_API_KEY is required when AI chat is enabled")
            active_secrets = [signing_secret, rate_secret] + ([ai_secret] if ai_secret else [])
            if len(set(active_secrets)) != len(active_secrets):
                raise ConfigurationError("Configuration error: signing and rate-limit secrets must be distinct")

        return cls(
            app_env=mode,
            database_url=database,
            admin_email=admin_email,
            admin_password="" if production else env.get("ADMIN_PASSWORD", "change-me"),
            admin_password_hash=password_hash,
            admin_jwt_secret=signing_secret,
            rate_limit_hmac_secret=rate_secret,
            admin_login_limit=_positive_int(env, "ADMIN_LOGIN_LIMIT", 10),
            submission_limit=_positive_int(env, "SUBMISSION_LIMIT", 20),
            openai_api_key=api_key,
            openai_chat_model=env.get("OPENAI_CHAT_MODEL", "gpt-5.6-terra"),
            openai_embedding_model=env.get("OPENAI_EMBEDDING_MODEL", "text-embedding-3-small"),
            openai_moderation_model=env.get("OPENAI_MODERATION_MODEL", "omni-moderation-latest"),
            ai_chat_enabled=ai_enabled,
            ai_chat_daily_limit=_positive_int(env, "AI_CHAT_DAILY_LIMIT", 50),
            ai_chat_burst_limit=_positive_int(env, "AI_CHAT_BURST_LIMIT", 10),
            ai_safety_hmac_secret=ai_secret,
            ai_retrieval_threshold=_threshold(env),
            ai_request_timeout_seconds=_positive_int(env, "AI_REQUEST_TIMEOUT_SECONDS", 30),
            ai_notice_version=env.get("AI_NOTICE_VERSION", "2026-07-21-ask-about-ken-v1"),
            ai_consent_policy_version=env.get("AI_CONSENT_POLICY_VERSION", "2026-07-21-ask-about-ken-v1"),
        )


# Environment values take precedence over the root and backend dotenv files.
load_dotenv(PROJECT_DIR / ".env", override=False)
load_dotenv(BACKEND_DIR / ".env", override=False)
settings = Settings.from_environment(os.environ)

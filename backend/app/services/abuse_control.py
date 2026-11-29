"""Consume short rolling allowances before public write or login attempts."""

from datetime import datetime, timedelta, timezone
from hmac import digest

from sqlalchemy.orm import Session

from app.config import settings
from app.models.ai import ChatRateEventModel
from app.repositories.rate_limits import RateLimitRepository
from app.services.errors import RateLimitedError
from app.services.transactions import commit_on_success


def admit_login_attempt(db: Session, client_host: str) -> None:
    """Count successful and unsuccessful attempts in a fifteen-minute window."""
    _consume(db, client_host, "login", settings.admin_login_limit, timedelta(minutes=15))


def admit_submission_attempt(db: Session, client_host: str) -> None:
    """Count valid-body submission attempts in an hourly window."""
    _consume(db, client_host, "submission", settings.submission_limit, timedelta(hours=1))


def _consume(db: Session, client_host: str, scope: str, limit: int, window: timedelta) -> None:
    network = f"{scope}:{client_host or 'unknown'}".encode()
    key = digest(settings.rate_limit_hmac_secret.encode(), network, "sha256").hex()
    repository = RateLimitRepository(db)
    with commit_on_success(db):
        repository.lock_keys(key)
        now = datetime.now(timezone.utc)
        if repository.count_since(key, scope, now - window) >= limit:
            raise RateLimitedError("Too many attempts. Please try again later.")
        repository.stage_events([ChatRateEventModel(rate_key=key, scope=scope, created_at=now)])
        repository.delete_before(now - timedelta(days=2))

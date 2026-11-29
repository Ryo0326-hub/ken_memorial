"""Rate allowance policy and hashed identifiers; repositories own event queries."""

from __future__ import annotations

import hashlib
import hmac
from datetime import datetime, timedelta, timezone

from sqlalchemy.orm import Session

from app.config import settings
from app.models.ai import ChatRateEventModel
from app.repositories.rate_limits import RateLimitRepository
from app.services.transactions import commit_on_success


class RateLimitExceeded(Exception):
    pass


def privacy_hash(value: str) -> str:
    """Derive a keyed identifier without persisting the raw input."""
    secret = settings.ai_safety_hmac_secret.encode("utf-8")
    return hmac.new(secret, value.encode("utf-8"), hashlib.sha256).hexdigest()


def enforce_rate_limit(db: Session, session_id: str, client_host: str) -> str:
    """Check both windows and commit allowance consumption together."""
    session_key = privacy_hash(f"session:{session_id}")
    network_key = privacy_hash(f"network:{client_host or 'unknown'}")
    repository = RateLimitRepository(db)

    with commit_on_success(db):
        repository.lock_keys(session_key, network_key)
        now = datetime.now(timezone.utc)
        burst_count = repository.count_since(session_key, "burst", now - timedelta(minutes=10))
        daily_count = repository.count_since(network_key, "daily", now - timedelta(days=1))
        if burst_count >= settings.ai_chat_burst_limit or daily_count >= settings.ai_chat_daily_limit:
            raise RateLimitExceeded

        repository.stage_events([
            ChatRateEventModel(rate_key=session_key, scope="burst", created_at=now),
            ChatRateEventModel(rate_key=network_key, scope="daily", created_at=now),
        ])
        repository.delete_before(now - timedelta(days=2))
    return session_key

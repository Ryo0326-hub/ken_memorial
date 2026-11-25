"""Persistence for hashed rate-limit events; windows and limits are service policy."""

from datetime import datetime

from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session

from app.models.ai import ChatRateEventModel


class RateLimitRepository:
    """Read and stage rate-limit events without committing."""

    def __init__(self, db: Session):
        self._db = db

    def count_since(self, rate_key: str, scope: str, since: datetime) -> int:
        """Count one hashed identifier's events within the requested window."""
        return self._db.scalar(select(func.count(ChatRateEventModel.id)).where(
            ChatRateEventModel.rate_key == rate_key,
            ChatRateEventModel.scope == scope,
            ChatRateEventModel.created_at >= since,
        )) or 0

    def stage_events(self, events: list[ChatRateEventModel]) -> None:
        """Register rate events in the current service transaction."""
        self._db.add_all(events)

    def delete_before(self, cutoff: datetime) -> None:
        """Stage removal of expired events."""
        self._db.execute(delete(ChatRateEventModel).where(ChatRateEventModel.created_at < cutoff))

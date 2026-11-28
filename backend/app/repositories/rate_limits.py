"""Persistence for hashed rate-limit events; windows and limits are service policy."""

from datetime import datetime

from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session

from app.models.ai import ChatRateEventModel


class RateLimitRepository:
    """Read and stage rate-limit events without committing."""

    def __init__(self, db: Session):
        self._db = db

    def lock_keys(self, *keys: str) -> None:
        """Serialize requests sharing either hashed key in a stable lock order."""
        if self._db.get_bind().dialect.name != "postgresql":
            return
        # Advisory lock IDs are signed 64-bit values. Sort those IDs, not the
        # source digests, so even a truncation collision keeps the same order.
        lock_ids = {int.from_bytes(bytes.fromhex(key[:16]), "big", signed=True) for key in keys}
        for lock_id in sorted(lock_ids):
            self._db.execute(select(func.pg_advisory_xact_lock(lock_id)))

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

"""Memory chunk persistence and dialect-specific candidate retrieval."""

import math
from dataclasses import dataclass

from sqlalchemy import delete, select
from sqlalchemy.orm import Session, load_only

from app.models.ai import MemoryChunkModel
from app.models.tribute import TributeModel
from app.schemas.tribute import AIUseStatus, TributeStatus, Visibility


@dataclass
class RetrievedMemory:
    """Ranked candidate and its associated currently eligible tribute."""

    chunk: MemoryChunkModel
    tribute: TributeModel
    similarity: float


def _cosine_similarity(left: list[float], right: list[float]) -> float:
    """Match pgvector cosine ordering on the disposable SQLite test path."""
    if not left or not right or len(left) != len(right):
        return 0.0
    numerator = sum(a * b for a, b in zip(left, right, strict=True))
    denominator = math.sqrt(sum(a * a for a in left)) * math.sqrt(sum(b * b for b in right))
    return numerator / denominator if denominator else 0.0


class MemoryRepository:
    """Use the caller's session without owning a transaction or provider call."""

    def __init__(self, db: Session):
        self._db = db

    def list_chunks(self, tribute_id: str) -> list[MemoryChunkModel]:
        """Read chunks in order for indexing idempotency checks."""
        return list(self._db.scalars(
            select(MemoryChunkModel).where(MemoryChunkModel.tribute_id == tribute_id)
            .order_by(MemoryChunkModel.chunk_index)
        ))

    def delete_chunks(self, tribute_id: str) -> None:
        """Stage deletion of all chunks for this tribute."""
        self._db.execute(delete(MemoryChunkModel).where(MemoryChunkModel.tribute_id == tribute_id))

    def stage_chunk(self, chunk: MemoryChunkModel) -> None:
        """Register a new chunk in the service's current transaction."""
        self._db.add(chunk)

    def ranked_candidates(
        self, query_embedding: list[float], embedding_model: str, candidate_limit: int
    ) -> list[RetrievedMemory]:
        """Read only currently eligible records; use pgvector or SQLite cosine fallback."""
        eligibility = (
            TributeModel.status == TributeStatus.approved,
            TributeModel.visibility == Visibility.public,
            TributeModel.ai_consent.is_(True),
            TributeModel.ai_consent_basis.is_not(None),
            TributeModel.ai_consent_policy_version.is_not(None),
            TributeModel.ai_use_status == AIUseStatus.included,
            TributeModel.ai_redacted_content.is_not(None),
            MemoryChunkModel.embedding_model == embedding_model,
        )

        # Source cards only need these fields. Never transfer attached photos or
        # unredacted tribute text with each of the ranked chunks.
        source_fields = load_only(TributeModel.id, TributeModel.title, TributeModel.public_display_name)
        if self._db.bind is not None and self._db.bind.dialect.name == "postgresql":
            distance = MemoryChunkModel.embedding.cosine_distance(query_embedding)
            statement = (
                select(MemoryChunkModel, TributeModel, distance.label("distance"))
                .join(TributeModel, TributeModel.id == MemoryChunkModel.tribute_id)
                .where(*eligibility)
                .options(source_fields, load_only(MemoryChunkModel.content))
                .order_by(distance)
                .limit(candidate_limit)
            )
            candidates = [
                RetrievedMemory(chunk=chunk, tribute=tribute, similarity=1.0 - float(distance_value))
                for chunk, tribute, distance_value in self._db.execute(statement).all()
            ]
        else:
            statement = (
                select(MemoryChunkModel, TributeModel)
                .options(source_fields, load_only(MemoryChunkModel.content, MemoryChunkModel.embedding))
                .join(TributeModel, TributeModel.id == MemoryChunkModel.tribute_id)
                .where(*eligibility)
            )
            candidates = [
                RetrievedMemory(
                    chunk=chunk,
                    tribute=tribute,
                    similarity=_cosine_similarity(list(chunk.embedding), query_embedding),
                )
                for chunk, tribute in self._db.execute(statement).all()
            ]
            candidates.sort(key=lambda item: item.similarity, reverse=True)
            candidates = candidates[:candidate_limit]

        return candidates

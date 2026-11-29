"""Memory eligibility, indexing and retrieval orchestration; repositories own queries."""

from __future__ import annotations

import hashlib
from dataclasses import dataclass
from datetime import datetime, timezone
from math import isfinite

from sqlalchemy.orm import Session

from app.config import settings
from app.models.ai import EMBEDDING_DIMENSIONS, MemoryChunkModel
from app.models.tribute import TributeModel
from app.repositories.memories import MemoryRepository, RetrievedMemory
from app.repositories.tributes import TributeRepository
from app.schemas.tribute import AI_INDEX_RETRY_MESSAGE, AIUseStatus, TributeStatus, Visibility
from app.services.ai.gateway import EmbedderFactory
from app.services.errors import ConflictError, NotFoundError
from app.services.transactions import commit_on_success


@dataclass(frozen=True)
class IndexOperation:
    """Snapshot of an accepted index operation with no session-bound values."""

    tribute_id: str
    revision: int
    texts: tuple[str, ...]
    content_hashes: tuple[str, ...]
    embedding_model: str


def has_ai_consent(tribute: TributeModel) -> bool:
    """Require explicit consent, its source and the policy it was recorded under."""
    return bool(tribute.ai_consent and tribute.ai_consent_basis and tribute.ai_consent_policy_version)


def validate_index_request(tribute: TributeModel, text: str, *, action: str) -> None:
    """Check consent, publication and reviewed text before persisting a request."""
    if not has_ai_consent(tribute):
        raise ConflictError("Valid contributor AI consent is required")
    if tribute.status != TributeStatus.approved or tribute.visibility != Visibility.public:
        raise ConflictError(f"Only approved, public tributes can be {action}")
    if not text:
        raise ConflictError("Sanitized AI memory text is required")


def _can_index(tribute: TributeModel) -> bool:
    return bool(
        tribute.status == TributeStatus.approved
        and tribute.visibility == Visibility.public
        and has_ai_consent(tribute)
        and (tribute.ai_redacted_content or "").strip()
    )


def is_eligible_for_ai(tribute: TributeModel) -> bool:
    """Check the existing full AI retrieval eligibility rule."""
    return _can_index(tribute) and tribute.ai_use_status == AIUseStatus.included


def prepare_approved_tribute_for_indexing(tribute: TributeModel) -> None:
    """Complete the AI-review handoff when an opted-in tribute is approved.

    Public approval is the human review boundary. A pending-review tribute can
    therefore use its reviewed public content as the initial sanitized text.
    Explicitly excluded tributes are intentionally left untouched.
    """
    ready_for_review_handoff = bool(
        tribute.status == TributeStatus.approved
        and tribute.visibility == Visibility.public
        and has_ai_consent(tribute)
        and tribute.ai_use_status in {AIUseStatus.pending_review, AIUseStatus.included}
    )
    if not ready_for_review_handoff:
        return

    if not (tribute.ai_redacted_content or "").strip():
        tribute.ai_redacted_content = tribute.content.strip()
    tribute.ai_use_status = AIUseStatus.included


def chunk_memory_text(text: str, target_chars: int = 1600, overlap_chars: int = 180) -> list[str]:
    """Partition reviewed text on paragraph boundaries with limited overlap."""
    paragraphs = [part.strip() for part in text.replace("\r\n", "\n").split("\n\n") if part.strip()]
    if not paragraphs:
        return []
    chunks: list[str] = []
    current = ""
    for paragraph in paragraphs:
        candidate = f"{current}\n\n{paragraph}".strip()
        if current and len(candidate) > target_chars:
            chunks.append(current)
            overlap = current[-overlap_chars:].lstrip()
            current = f"{overlap}\n\n{paragraph}".strip()
        else:
            current = candidate
    if current:
        chunks.append(current)
    return chunks


def stage_memory_index(db: Session, tribute: TributeModel) -> IndexOperation | None:
    """Invalidate prior operations and stage an index change under the tribute lock."""
    repository = MemoryRepository(db)
    tribute.ai_index_revision += 1
    if is_eligible_for_ai(tribute):
        texts = tuple(chunk_memory_text(tribute.ai_redacted_content or ""))
        hashes = tuple(hashlib.sha256(content.encode("utf-8")).hexdigest() for content in texts)
        model = settings.openai_embedding_model
        existing = repository.list_chunks(tribute.id)
        if len(existing) == len(texts) and all(
            chunk.chunk_index == index
            and chunk.content_hash == hashes[index]
            and chunk.embedding_model == model
            for index, chunk in enumerate(existing)
        ):
            tribute.ai_indexed_at = tribute.ai_indexed_at or datetime.now(timezone.utc)
            tribute.ai_index_error = None
            return None

        _clear_index(repository, tribute)
        tribute.ai_use_status = AIUseStatus.pending_review
        return IndexOperation(tribute.id, tribute.ai_index_revision, texts, hashes, model)

    _clear_index(repository, tribute)
    return None


def _clear_index(repository: MemoryRepository, tribute: TributeModel) -> None:
    repository.delete_chunks(tribute.id)
    tribute.ai_indexed_at = None
    tribute.ai_index_error = None


def finish_memory_index(
    db: Session, tribute: TributeModel, operation: IndexOperation | None, gateway_factory: EmbedderFactory
) -> TributeModel:
    """Embed outside the transaction, then commit only the still-current operation."""
    if operation is None:
        return tribute

    try:
        vectors = gateway_factory().embed(list(operation.texts))
        if len(vectors) != len(operation.texts) or any(
            len(vector) != EMBEDDING_DIMENSIONS or not all(isfinite(value) for value in vector)
            for vector in vectors
        ):
            raise ValueError("Invalid embedding vectors")
    except Exception:
        # Provider exceptions can contain input text or credentials.
        vectors = None

    repository = TributeRepository(db)
    with commit_on_success(db):
        current = repository.get_by_id(operation.tribute_id, for_update=True)
        if current is None:
            raise NotFoundError("Tribute not found")
        if (
            current.ai_index_revision == operation.revision
            and current.ai_use_status == AIUseStatus.pending_review
            and _can_index(current)
        ):
            if vectors is None:
                current.ai_use_status = AIUseStatus.index_error
                current.ai_index_error = AI_INDEX_RETRY_MESSAGE
            else:
                _write_memory_index(db, current, operation, vectors)
    return current


def _write_memory_index(
    db: Session, tribute: TributeModel, operation: IndexOperation, vectors: list[list[float]]
) -> None:
    repository = MemoryRepository(db)
    for index, (content, content_hash, vector) in enumerate(
        zip(operation.texts, operation.content_hashes, vectors, strict=True)
    ):
        repository.stage_chunk(
            MemoryChunkModel(
                tribute_id=operation.tribute_id,
                chunk_index=index,
                content=content,
                content_hash=content_hash,
                embedding=vector,
                embedding_model=operation.embedding_model,
            )
        )
    tribute.ai_use_status = AIUseStatus.included
    tribute.ai_indexed_at = datetime.now(timezone.utc)
    tribute.ai_index_error = None


def retrieve_memories(
    db: Session,
    query_embedding: list[float],
    *,
    limit: int = 5,
    candidate_limit: int = 8,
) -> list[RetrievedMemory]:
    """Apply the existing similarity cutoff and per-tribute diversity after repository retrieval."""
    candidates = MemoryRepository(db).ranked_candidates(
        query_embedding, settings.openai_embedding_model, candidate_limit
    )

    diverse: list[RetrievedMemory] = []
    seen_tributes: set[str] = set()
    for candidate in candidates:
        if candidate.similarity < settings.ai_retrieval_threshold:
            continue
        if candidate.tribute.id in seen_tributes:
            continue
        seen_tributes.add(candidate.tribute.id)
        diverse.append(candidate)
        if len(diverse) >= limit:
            break
    return diverse

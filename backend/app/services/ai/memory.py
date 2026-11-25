"""Memory eligibility, indexing and retrieval orchestration; repositories own queries."""

from __future__ import annotations

import hashlib
from datetime import datetime, timezone

from sqlalchemy.orm import Session

from app.config import settings
from app.models.ai import MemoryChunkModel
from app.models.tribute import TributeModel
from app.repositories.memories import MemoryRepository, RetrievedMemory
from app.repositories.tributes import TributeRepository
from app.schemas.tribute import AIUseStatus, TributeStatus, Visibility
from app.services.ai.openai_gateway import OpenAIGateway


def is_eligible_for_ai(tribute: TributeModel) -> bool:
    """Check the existing full AI retrieval eligibility rule."""
    return bool(
        tribute.status == TributeStatus.approved
        and tribute.visibility == Visibility.public
        and tribute.ai_consent
        and tribute.ai_consent_basis is not None
        and tribute.ai_consent_policy_version
        and tribute.ai_use_status == AIUseStatus.included
        and (tribute.ai_redacted_content or "").strip()
    )


def prepare_approved_tribute_for_indexing(tribute: TributeModel) -> TributeModel:
    """Complete the AI-review handoff when an opted-in tribute is approved.

    Public approval is the human review boundary. A pending-review tribute can
    therefore use its reviewed public content as the initial sanitized text.
    Explicitly excluded tributes are intentionally left untouched.
    """
    ready_for_review_handoff = bool(
        tribute.status == TributeStatus.approved
        and tribute.visibility == Visibility.public
        and tribute.ai_consent
        and tribute.ai_consent_basis is not None
        and tribute.ai_consent_policy_version
        and tribute.ai_use_status in {AIUseStatus.pending_review, AIUseStatus.included}
    )
    if not ready_for_review_handoff:
        return tribute

    if not (tribute.ai_redacted_content or "").strip():
        tribute.ai_redacted_content = tribute.content.strip()
    tribute.ai_use_status = AIUseStatus.included
    return tribute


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


def remove_memory_chunks(db: Session, tribute: TributeModel) -> None:
    """Remove indexed chunks and commit the accompanying index metadata."""
    MemoryRepository(db).delete_chunks(tribute.id)
    tribute.ai_indexed_at = None
    tribute.ai_index_error = None
    TributeRepository(db).stage(tribute)
    db.commit()


def sync_tribute_memory(
    db: Session,
    tribute: TributeModel,
    gateway: OpenAIGateway | None = None,
) -> TributeModel:
    """Preserve current index commit/rollback sequencing; atomic indexing is Phase 4."""
    prepare_approved_tribute_for_indexing(tribute)
    if not is_eligible_for_ai(tribute):
        remove_memory_chunks(db, tribute)
        return tribute

    texts = chunk_memory_text((tribute.ai_redacted_content or "").strip())
    content_hashes = [hashlib.sha256(content.encode("utf-8")).hexdigest() for content in texts]
    memory_repository = MemoryRepository(db)
    tribute_repository = TributeRepository(db)
    existing = memory_repository.list_chunks(tribute.id)
    if (
        len(existing) == len(texts)
        and all(
            item.chunk_index == index
            and item.content_hash == content_hashes[index]
            and item.embedding_model == settings.openai_embedding_model
            for index, item in enumerate(existing)
        )
    ):
        tribute.ai_indexed_at = tribute.ai_indexed_at or datetime.now(timezone.utc)
        tribute.ai_index_error = None
        tribute_repository.stage(tribute)
        db.commit()
        tribute_repository.refresh(tribute)
        return tribute

    try:
        gateway = gateway or OpenAIGateway()
        embeddings = gateway.embed(texts)
        if len(embeddings) != len(texts):
            raise RuntimeError("Embedding provider returned an unexpected number of vectors")

        memory_repository.delete_chunks(tribute.id)
        for index, (content, embedding) in enumerate(zip(texts, embeddings, strict=True)):
            memory_repository.stage_chunk(
                MemoryChunkModel(
                    tribute_id=tribute.id,
                    chunk_index=index,
                    content=content,
                    content_hash=content_hashes[index],
                    embedding=embedding,
                    embedding_model=settings.openai_embedding_model,
                )
            )
        tribute.ai_use_status = AIUseStatus.included
        tribute.ai_indexed_at = datetime.now(timezone.utc)
        tribute.ai_index_error = None
        tribute_repository.stage(tribute)
        db.commit()
        tribute_repository.refresh(tribute)
        return tribute
    except Exception as exc:
        db.rollback()
        current = tribute_repository.get_by_primary_key(tribute.id)
        if current is None:
            raise
        prepare_approved_tribute_for_indexing(current)
        current.ai_use_status = AIUseStatus.index_error
        current.ai_index_error = f"{type(exc).__name__}: {str(exc)[:500]}"
        current.ai_indexed_at = None
        tribute_repository.stage(current)
        db.commit()
        tribute_repository.refresh(current)
        return current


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

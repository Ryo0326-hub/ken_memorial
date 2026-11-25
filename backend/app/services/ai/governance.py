"""AI memory governance commands; Phase 4 will change legacy commit sequencing."""

from sqlalchemy.orm import Session

from app.models.tribute import TributeModel
from app.repositories.tributes import TributeRepository
from app.schemas.admin import AdminAIIncludeRequest
from app.schemas.tribute import AIUseStatus, TributeStatus, Visibility
from app.services.ai.memory import remove_memory_chunks, sync_tribute_memory
from app.services.errors import ConflictError
from app.services.moderation import require_tribute


def include_tribute_memory(db: Session, tribute_id: str, payload: AdminAIIncludeRequest) -> TributeModel:
    """Preserve current include/index orchestration for this structural phase.

    The existing intermediate commits are deliberately still service-owned. The
    atomic validation and indexing revision work is tracked separately in RF-07.
    """
    tribute = require_tribute(db, tribute_id)
    repository = TributeRepository(db)
    tribute.ai_redacted_content = payload.ai_redacted_content.strip()
    tribute.ai_use_status = AIUseStatus.included
    tribute.ai_index_error = None
    repository.stage(tribute)
    db.commit()
    repository.refresh(tribute)
    if not tribute.ai_consent or tribute.ai_consent_basis is None:
        tribute.ai_use_status = AIUseStatus.pending_review if tribute.ai_consent else AIUseStatus.excluded
        repository.stage(tribute)
        db.commit()
        raise ConflictError("Valid contributor AI consent is required")
    if tribute.status != TributeStatus.approved or tribute.visibility != Visibility.public:
        tribute.ai_use_status = AIUseStatus.pending_review
        repository.stage(tribute)
        db.commit()
        raise ConflictError("Only approved, public tributes can be included")
    return sync_tribute_memory(db, tribute)


def exclude_tribute_memory(db: Session, tribute_id: str) -> TributeModel:
    """Mark the record excluded, delete its chunks, and return the refreshed record."""
    tribute = require_tribute(db, tribute_id)
    tribute.ai_use_status = AIUseStatus.excluded
    remove_memory_chunks(db, tribute)
    TributeRepository(db).refresh(tribute)
    return tribute


def reindex_tribute_memory(db: Session, tribute_id: str) -> TributeModel:
    """Check the existing consent, visibility and text rules, then reindex."""
    tribute = require_tribute(db, tribute_id)
    if not tribute.ai_consent or tribute.ai_consent_basis is None:
        raise ConflictError("Valid contributor AI consent is required")
    if tribute.status != TributeStatus.approved or tribute.visibility != Visibility.public:
        raise ConflictError("Only approved, public tributes can be indexed")
    if not (tribute.ai_redacted_content or "").strip():
        raise ConflictError("Sanitized AI memory text is required")
    tribute.ai_use_status = AIUseStatus.included
    return sync_tribute_memory(db, tribute)

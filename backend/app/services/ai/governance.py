"""Validate, stage, and finish explicit AI memory governance commands."""

from sqlalchemy.orm import Session

from app.models.tribute import TributeModel
from app.schemas.admin import AdminAIIncludeRequest
from app.schemas.tribute import AIUseStatus, TributeStatus, Visibility
from app.services.ai.gateway import EmbedderFactory
from app.services.ai.memory import finish_memory_index, has_ai_consent, stage_memory_index
from app.services.errors import ConflictError
from app.services.moderation import require_tribute
from app.services.transactions import commit_on_success


def _validate_index_request(tribute: TributeModel, text: str, *, action: str) -> None:
    """Check current permission and sanitized text before writing any field."""
    if not has_ai_consent(tribute):
        raise ConflictError("Valid contributor AI consent is required")
    if tribute.status != TributeStatus.approved or tribute.visibility != Visibility.public:
        raise ConflictError(f"Only approved, public tributes can be {action}")
    if not text:
        raise ConflictError("Sanitized AI memory text is required")


def include_tribute_memory(
    db: Session, tribute_id: str, payload: AdminAIIncludeRequest, gateway_factory: EmbedderFactory
) -> TributeModel:
    """Accept reviewed text only when the tribute is currently authorized."""
    text = payload.ai_redacted_content.strip()
    with commit_on_success(db):
        tribute = require_tribute(db, tribute_id, for_update=True)
        _validate_index_request(tribute, text, action="included")
        tribute.ai_redacted_content = text
        tribute.ai_use_status = AIUseStatus.included
        operation = stage_memory_index(db, tribute)
    return finish_memory_index(db, tribute, operation, gateway_factory)


def exclude_tribute_memory(db: Session, tribute_id: str) -> TributeModel:
    """Revoke retrieval and invalidate pending work within the same commit."""
    with commit_on_success(db):
        tribute = require_tribute(db, tribute_id, for_update=True)
        tribute.ai_use_status = AIUseStatus.excluded
        stage_memory_index(db, tribute)
    return tribute


def reindex_tribute_memory(
    db: Session, tribute_id: str, gateway_factory: EmbedderFactory
) -> TributeModel:
    """Reindex the current sanitized text after rechecking its authorization."""
    with commit_on_success(db):
        tribute = require_tribute(db, tribute_id, for_update=True)
        text = (tribute.ai_redacted_content or "").strip()
        _validate_index_request(tribute, text, action="indexed")
        if tribute.ai_use_status == AIUseStatus.excluded:
            raise ConflictError("Use Include & index to include an excluded tribute")
        tribute.ai_use_status = AIUseStatus.included
        operation = stage_memory_index(db, tribute)
    return finish_memory_index(db, tribute, operation, gateway_factory)

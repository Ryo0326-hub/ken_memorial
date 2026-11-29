"""Protected tribute commands and their memory-index handoff."""

from datetime import datetime, timezone

from sqlalchemy.orm import Session

from app.models.tribute import TributeModel
from app.repositories.tributes import TributeRepository
from app.schemas.admin import AdminTributePatch
from app.schemas.tribute import AIUseStatus, TributeStatus
from app.services.ai.gateway import EmbedderFactory
from app.services.ai.memory import (
    finish_memory_index,
    prepare_approved_tribute_for_indexing,
    stage_memory_index,
    validate_index_request,
)
from app.services.errors import NotFoundError
from app.services.transactions import commit_on_success
from app.services.tributes import apply_admin_patch, apply_status


def require_tribute(db: Session, tribute_id: str, *, for_update: bool = False) -> TributeModel:
    """Read a protected record, locking it when a command will mutate it."""
    tribute = TributeRepository(db).get_by_id(tribute_id, for_update=for_update)
    if tribute is None:
        raise NotFoundError("Tribute not found")
    return tribute


def patch_tribute(
    db: Session, tribute_id: str, payload: AdminTributePatch, gateway_factory: EmbedderFactory
) -> TributeModel:
    """Commit the patch and index invalidation together before embedding."""
    with commit_on_success(db):
        tribute = require_tribute(db, tribute_id, for_update=True)
        previous_text = (tribute.ai_redacted_content or "").strip()
        apply_admin_patch(tribute, payload)
        reviewed_text = (tribute.ai_redacted_content or "").strip()
        if payload.ai_use_status == AIUseStatus.included:
            validate_index_request(tribute, reviewed_text, action="included")
        if previous_text and not reviewed_text:
            # Clearing a redaction revokes the reviewed text. Only initial
            # approval may seed an index from the public tribute content.
            tribute.ai_use_status = AIUseStatus.excluded
        prepare_approved_tribute_for_indexing(tribute)
        operation = stage_memory_index(db, tribute)
    return finish_memory_index(db, tribute, operation, gateway_factory)


def change_status(
    db: Session, tribute_id: str, status: TributeStatus, gateway_factory: EmbedderFactory
) -> TributeModel:
    """Commit the status change and index eligibility together."""
    with commit_on_success(db):
        tribute = require_tribute(db, tribute_id, for_update=True)
        apply_status(tribute, status)
        prepare_approved_tribute_for_indexing(tribute)
        operation = stage_memory_index(db, tribute)
    return finish_memory_index(db, tribute, operation, gateway_factory)


def change_featured(db: Session, tribute_id: str, featured: bool) -> TributeModel:
    """Commit a pin or unpin without invalidating the index."""
    with commit_on_success(db):
        tribute = require_tribute(db, tribute_id, for_update=True)
        tribute.is_featured = featured
        tribute.updated_at = datetime.now(timezone.utc)
    return tribute

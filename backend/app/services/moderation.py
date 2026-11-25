"""Protected tribute commands: look up records, apply rules, synchronize memory."""

from sqlalchemy.orm import Session

from app.models.tribute import TributeModel
from app.schemas.admin import AdminTributePatch
from app.schemas.tribute import TributeStatus
from app.services.ai.memory import sync_tribute_memory
from app.services.errors import ConflictError, NotFoundError
from app.services.tributes import apply_admin_patch, get_by_id, set_featured, set_status


def require_tribute(db: Session, tribute_id: str) -> TributeModel:
    """Read a protected record or raise the shared missing-record failure."""
    tribute = get_by_id(db, tribute_id)
    if tribute is None:
        raise NotFoundError("Tribute not found")
    return tribute


def patch_tribute(db: Session, tribute_id: str, payload: AdminTributePatch) -> TributeModel:
    """Commit moderation fields, then perform the existing memory synchronization."""
    tribute = require_tribute(db, tribute_id)
    try:
        tribute = apply_admin_patch(db, tribute, payload)
    except ValueError as exc:
        raise ConflictError(str(exc)) from exc
    return sync_tribute_memory(db, tribute)


def change_status(db: Session, tribute_id: str, status: TributeStatus) -> TributeModel:
    """Commit the status transition, then perform memory synchronization."""
    tribute = require_tribute(db, tribute_id)
    return sync_tribute_memory(db, set_status(db, tribute, status))


def change_featured(db: Session, tribute_id: str, featured: bool) -> TributeModel:
    """Commit a pin/unpin operation without reindexing."""
    return set_featured(db, require_tribute(db, tribute_id), featured)

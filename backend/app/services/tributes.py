"""Tribute business rules and transaction boundaries."""

from datetime import datetime, timezone
from typing import Any

from sqlalchemy.orm import Session

from app.config import settings
from app.media import decode_image_data_url
from app.models.tribute import TributeModel
from app.repositories.tributes import TributeRepository
from app.schemas.admin import AdminTributePatch
from app.schemas.tribute import (
    DisplayMode,
    SubmissionCreate,
    TributeStatus,
    TributeType,
    Visibility,
    AIConsentBasis,
    AIUseStatus,
    PaperTheme,
)
from app.services.errors import BadRequestError, ConflictError


def create_submission(db: Session, payload: SubmissionCreate) -> TributeModel:
    """Create a pending submission and commit its existing consent metadata."""
    if payload.display_mode == DisplayMode.named and not (payload.submitted_name or "").strip():
        raise BadRequestError("submitted_name is required for named submissions")
    if payload.display_mode == DisplayMode.anonymous:
        display_name = "Anonymous"
    else:
        display_name = payload.submitted_name.strip() if payload.submitted_name else "A Friend"

    tribute = TributeModel(
        type=payload.type,
        title=payload.title.strip() if payload.title else None,
        content=payload.content.strip(),
        submitted_name=payload.submitted_name.strip() if payload.submitted_name else None,
        display_mode=payload.display_mode,
        relationship_to_ken=(
            payload.relationship_to_ken.strip() if payload.relationship_to_ken else None
        ),
        year_tag=payload.year_tag,
        occasion_date=payload.occasion_date,
        image_data_url=payload.image_data_url,
        sticky_note_color=payload.sticky_note_color,
        pen_style=payload.pen_style,
        paper_theme=payload.paper_theme,
        decorations=[item.model_dump(mode="json") for item in payload.decorations],
        public_display_name=display_name,
        status=TributeStatus.pending,
        visibility=Visibility.public,
        ai_consent=payload.ai_consent,
        ai_consent_policy_version=(
            settings.ai_consent_policy_version if payload.ai_consent else None
        ),
        ai_consent_at=datetime.now(timezone.utc) if payload.ai_consent else None,
        ai_consent_basis=(AIConsentBasis.submitter_opt_in if payload.ai_consent else None),
        ai_use_status=(AIUseStatus.pending_review if payload.ai_consent else AIUseStatus.excluded),
    )

    repository = TributeRepository(db)
    repository.stage(tribute)
    db.commit()
    repository.refresh(tribute)
    return tribute


def list_public_tributes(
    db: Session,
    tribute_type: TributeType | None = None,
    year_tag: int | None = None,
    anonymous: bool | None = None,
    featured_only: bool = False,
    page: int = 1,
    page_size: int = 20,
    include_images: bool = True,
) -> list[TributeModel | dict[str, Any]]:
    """Read the public wall; the API applies the explicit public response schema."""
    return TributeRepository(db).list_public_tributes(
        tribute_type, year_tag, anonymous, featured_only, page, page_size, include_images
    )


def list_tributes_by_status(
    db: Session, status: TributeStatus | None = None, page: int = 1, page_size: int = 50
) -> list[TributeModel]:
    """Read the moderation queue with the existing page limits."""
    return TributeRepository(db).list_tributes_by_status(status, page, page_size)


def get_by_id(db: Session, tribute_id: str) -> TributeModel | None:
    """Read a record for a protected use case."""
    return TributeRepository(db).get_by_id(tribute_id)


def get_public_by_id(db: Session, tribute_id: str) -> TributeModel | None:
    """Read a record only when currently approved and public."""
    return TributeRepository(db).get_public_by_id(tribute_id)


def get_public_image_data(db: Session, tribute_id: str) -> tuple[str, bytes] | None:
    """Decode an image only after its public visibility is checked."""
    image_data_url = TributeRepository(db).get_public_image_url(tribute_id)
    return decode_image_data_url(image_data_url) if image_data_url else None


def set_status(db: Session, tribute: TributeModel, status: TributeStatus) -> TributeModel:
    """Commit a moderation status transition; indexing is orchestrated separately."""
    tribute.status = status
    tribute.reviewed_at = datetime.now(timezone.utc)
    if status == TributeStatus.approved:
        now = datetime.now(timezone.utc)
        tribute.published_at = now
        tribute.approved_at = now
    tribute.updated_at = datetime.now(timezone.utc)

    repository = TributeRepository(db)
    repository.stage(tribute)
    db.commit()
    repository.refresh(tribute)
    return tribute


def set_featured(db: Session, tribute: TributeModel, is_featured: bool) -> TributeModel:
    """Commit the featured flag without changing index eligibility."""
    tribute.is_featured = is_featured
    tribute.updated_at = datetime.now(timezone.utc)
    repository = TributeRepository(db)
    repository.stage(tribute)
    db.commit()
    repository.refresh(tribute)
    return tribute


def apply_admin_patch(db: Session, tribute: TributeModel, payload: AdminTributePatch) -> TributeModel:
    """Validate and commit the existing nullable-field and consent patch rules."""
    candidate_content = payload.content.strip() if payload.content is not None else tribute.content
    candidate_title = payload.title if payload.title is not None else tribute.title
    candidate_theme = payload.paper_theme or tribute.paper_theme
    candidate_decorations = (
        [item.model_dump(mode="json") for item in payload.decorations]
        if payload.decorations is not None
        else tribute.decorations
    )
    if tribute.type == TributeType.message and len(candidate_content) > 1500:
        raise ConflictError("messages must be 1500 characters or fewer")
    if tribute.type == TributeType.message and (
        candidate_theme != PaperTheme.plain or candidate_decorations
    ):
        raise ConflictError("memory paper styling is only available for memory recollections")
    if tribute.type == TributeType.memory_recollection and (candidate_title or "").strip():
        raise ConflictError("memory recollections do not use a separate title")

    if payload.title is not None:
        tribute.title = payload.title.strip() or None
    if payload.content is not None:
        tribute.content = payload.content.strip()
    if payload.relationship_to_ken is not None:
        tribute.relationship_to_ken = payload.relationship_to_ken.strip() or None
    if payload.year_tag is not None:
        tribute.year_tag = payload.year_tag

    # `occasion_date` needs explicit update even when null is intended.
    if "occasion_date" in payload.model_fields_set:
        tribute.occasion_date = payload.occasion_date
    if "image_data_url" in payload.model_fields_set:
        tribute.image_data_url = payload.image_data_url
    if payload.paper_theme is not None:
        tribute.paper_theme = payload.paper_theme
    if payload.decorations is not None:
        tribute.decorations = [item.model_dump(mode="json") for item in payload.decorations]

    if payload.moderation_notes is not None:
        tribute.moderation_notes = payload.moderation_notes.strip() or None
    if payload.visibility is not None:
        tribute.visibility = payload.visibility
    if payload.featured is not None:
        tribute.is_featured = payload.featured
    if payload.moderation_status is not None:
        tribute.status = payload.moderation_status
        tribute.reviewed_at = datetime.now(timezone.utc)
        if payload.moderation_status == TributeStatus.approved:
            now = datetime.now(timezone.utc)
            tribute.published_at = now
            tribute.approved_at = now

    if "ai_consent" in payload.model_fields_set:
        tribute.ai_consent = bool(payload.ai_consent)
        if not tribute.ai_consent:
            tribute.ai_consent_basis = None
            tribute.ai_consent_policy_version = None
            tribute.ai_consent_at = None
            tribute.ai_use_status = AIUseStatus.excluded
        else:
            if payload.ai_consent_basis is None and tribute.ai_consent_basis is None:
                raise ConflictError("An AI consent basis is required when recording consent")
            tribute.ai_consent_basis = payload.ai_consent_basis or tribute.ai_consent_basis
            tribute.ai_consent_policy_version = settings.ai_consent_policy_version
            tribute.ai_consent_at = tribute.ai_consent_at or datetime.now(timezone.utc)
            if tribute.ai_use_status == AIUseStatus.excluded:
                tribute.ai_use_status = AIUseStatus.pending_review
    elif payload.ai_consent_basis is not None:
        tribute.ai_consent_basis = payload.ai_consent_basis

    if "ai_redacted_content" in payload.model_fields_set:
        tribute.ai_redacted_content = (
            payload.ai_redacted_content.strip() if payload.ai_redacted_content else None
        )
    if payload.ai_use_status is not None:
        tribute.ai_use_status = payload.ai_use_status

    tribute.updated_at = datetime.now(timezone.utc)

    repository = TributeRepository(db)
    repository.stage(tribute)
    db.commit()
    repository.refresh(tribute)
    return tribute

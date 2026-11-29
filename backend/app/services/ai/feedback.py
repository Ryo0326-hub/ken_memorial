"""Accept explicit response feedback and administer its review state."""

from datetime import datetime, timezone

from sqlalchemy.orm import Session

from app.models.ai import ChatFeedbackModel
from app.repositories.chat import ChatRepository
from app.schemas.admin import AdminFeedbackPatch
from app.schemas.chat import FeedbackCreate
from app.services.errors import NotFoundError


def submit_feedback(db: Session, payload: FeedbackCreate) -> None:
    """Commit a report with authoritative generation metadata and opt-in exchange only."""
    repository = ChatRepository(db)
    generation = repository.get_generation(payload.request_id)
    if generation is None:
        raise NotFoundError("Chat response not found")
    feedback = ChatFeedbackModel(
        request_id=generation.request_id,
        rating=payload.rating,
        comment=payload.comment.strip() if payload.comment else None,
        reported_exchange=(
            payload.reported_exchange.model_dump(mode="json")
            if payload.attach_exchange and payload.reported_exchange
            else None
        ),
        source_tribute_ids=generation.source_tribute_ids,
        persona_version=generation.persona_version,
        generation_model=generation.generation_model,
    )
    repository.stage_feedback(feedback)
    db.commit()


def list_feedback(db: Session) -> list[ChatFeedbackModel]:
    """Read the protected feedback queue."""
    return ChatRepository(db).list_feedback()


def review_feedback(db: Session, feedback_id: str, payload: AdminFeedbackPatch) -> ChatFeedbackModel:
    """Commit a feedback review timestamp and nullable resolution notes."""
    repository = ChatRepository(db)
    feedback = repository.get_feedback(feedback_id)
    if feedback is None:
        raise NotFoundError("Feedback not found")
    feedback.reviewed_at = datetime.now(timezone.utc) if payload.reviewed else None
    feedback.resolution_notes = payload.resolution_notes.strip() if payload.resolution_notes else None
    repository.stage_feedback(feedback)
    db.commit()
    repository.refresh_feedback(feedback)
    return feedback

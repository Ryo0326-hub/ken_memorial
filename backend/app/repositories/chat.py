"""Chat generation metadata and explicit feedback persistence, never routine transcripts."""

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.ai import ChatFeedbackModel, ChatGenerationModel


class ChatRepository:
    """Persist related response provenance and feedback on the caller's session."""

    def __init__(self, db: Session):
        self._db = db

    def stage_generation(self, generation: ChatGenerationModel) -> None:
        """Register source/persona provenance without committing."""
        self._db.add(generation)

    def get_generation(self, request_id: str) -> ChatGenerationModel | None:
        """Find the recorded response to which feedback refers."""
        return self._db.get(ChatGenerationModel, request_id)

    def list_feedback(self) -> list[ChatFeedbackModel]:
        """Return the protected feedback queue newest-first."""
        return list(self._db.scalars(select(ChatFeedbackModel).order_by(ChatFeedbackModel.created_at.desc())))

    def get_feedback(self, feedback_id: str) -> ChatFeedbackModel | None:
        """Read a feedback item by identity."""
        return self._db.get(ChatFeedbackModel, feedback_id)

    def stage_feedback(self, feedback: ChatFeedbackModel) -> None:
        """Register a new report or review update without committing."""
        self._db.add(feedback)

    def refresh_feedback(self, feedback: ChatFeedbackModel) -> None:
        """Refresh the returned item after the service commits."""
        self._db.refresh(feedback)

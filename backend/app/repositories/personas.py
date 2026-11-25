"""Persona queries and staging operations; services own version/activation policy."""

from datetime import datetime

from sqlalchemy import func, select, update
from sqlalchemy.orm import Session

from app.models.ai import PersonaProfileModel
from app.schemas.persona import PersonaStatus


class PersonaRepository:
    """Read and stage profile versions on the caller's session."""

    def __init__(self, db: Session):
        self._db = db

    def list(self, *, ascending: bool = False) -> list[PersonaProfileModel]:
        """Read versions in the requested deterministic version order."""
        order = PersonaProfileModel.version.asc() if ascending else PersonaProfileModel.version.desc()
        return list(self._db.scalars(select(PersonaProfileModel).order_by(order)))

    def get(self, persona_id: str) -> PersonaProfileModel | None:
        """Read a specific version by identity."""
        return self._db.get(PersonaProfileModel, persona_id)

    def get_active(self) -> PersonaProfileModel | None:
        """Read the currently active version."""
        return self._db.scalars(
            select(PersonaProfileModel).where(PersonaProfileModel.status == PersonaStatus.active)
        ).first()

    def highest_version(self) -> int:
        """Return zero when the database contains no profile versions."""
        return self._db.scalar(select(func.max(PersonaProfileModel.version))) or 0

    def archive_other_active(self, persona_id: str, now: datetime) -> None:
        """Stage archival of active versions other than the selected version."""
        self._db.execute(
            update(PersonaProfileModel)
            .where(PersonaProfileModel.status == PersonaStatus.active, PersonaProfileModel.id != persona_id)
            .values(status=PersonaStatus.archived, updated_at=now)
        )

    def stage(self, persona: PersonaProfileModel) -> None:
        """Register profile changes without committing."""
        self._db.add(persona)

    def refresh(self, persona: PersonaProfileModel) -> None:
        """Refresh persisted fields after the service commits."""
        self._db.refresh(persona)

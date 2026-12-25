"""Persona queries and staging operations; services own version/activation policy."""

from datetime import datetime

from sqlalchemy import func, select, update
from sqlalchemy.orm import Session, load_only

from app.models.ai import PersonaProfileModel
from app.schemas.persona import PersonaStatus


# Two-key advisory locks occupy a separate key space from rate-limit bigint locks.
_PERSONA_LOCK_NAMESPACE = 184736


class PersonaRepository:
    """Read and stage profile versions on the caller's session."""

    def __init__(self, db: Session):
        self._db = db

    def lock_writes(self) -> None:
        """Serialize profile writes for the active PostgreSQL schema until commit."""
        if self._db.get_bind().dialect.name == "postgresql":
            self._db.execute(select(func.pg_advisory_xact_lock(
                _PERSONA_LOCK_NAMESPACE, func.hashtext(func.current_schema())
            )))

    def list(self, *, ascending: bool = False) -> list[PersonaProfileModel]:
        """Read versions in the requested deterministic version order."""
        order = PersonaProfileModel.version.asc() if ascending else PersonaProfileModel.version.desc()
        statement = select(PersonaProfileModel).order_by(order).execution_options(populate_existing=True)
        return list(self._db.scalars(statement))

    def get(self, persona_id: str, *, refresh: bool = False) -> PersonaProfileModel | None:
        """Read a specific version by identity."""
        return self._db.get(PersonaProfileModel, persona_id, populate_existing=refresh)

    def get_active(self) -> PersonaProfileModel | None:
        """Read the currently active version."""
        return self._db.scalars(
            select(PersonaProfileModel)
            .options(load_only(PersonaProfileModel.id, PersonaProfileModel.version))
            .where(PersonaProfileModel.status == PersonaStatus.active)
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

    def flush_new_profile(self) -> None:
        """Allocate the new profile identity before an optional activation."""
        self._db.flush()

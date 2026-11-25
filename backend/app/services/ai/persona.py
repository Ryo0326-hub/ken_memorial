"""Versioned profile creation, review, activation and import workflows."""

from __future__ import annotations

from datetime import datetime, timezone

from sqlalchemy.orm import Session

from app.models.ai import PersonaProfileModel
from app.repositories.personas import PersonaRepository
from app.services.errors import ConflictError, NotFoundError
from app.schemas.persona import PersonaCreate, PersonaPatch, PersonaProfileContent, PersonaStatus


def list_personas(db: Session) -> list[PersonaProfileModel]:
    """Return profile versions newest-first for governance."""
    return PersonaRepository(db).list()


def get_active_persona(db: Session) -> PersonaProfileModel | None:
    """Read the active profile used for chat admission."""
    return PersonaRepository(db).get_active()


def create_persona(db: Session, payload: PersonaCreate, created_by: str) -> PersonaProfileModel:
    """Create a new draft and commit its allocated version (locking is Phase 4)."""
    repository = PersonaRepository(db)
    next_version = repository.highest_version() + 1
    persona = PersonaProfileModel(
        version=next_version,
        status=PersonaStatus.draft,
        profile=payload.profile.model_dump(mode="json"),
        change_note=payload.change_note.strip(),
        created_by=created_by,
    )
    repository.stage(persona)
    db.commit()
    repository.refresh(persona)
    return persona


def patch_persona(
    db: Session, persona: PersonaProfileModel, payload: PersonaPatch
) -> PersonaProfileModel:
    """Edit only a draft; commit the accepted fields together."""
    if persona.status != PersonaStatus.draft:
        raise ConflictError("Active or archived Ken Profile versions are immutable; create a new draft instead")
    if payload.profile is not None:
        persona.profile = payload.profile.model_dump(mode="json")
    if payload.change_note is not None:
        persona.change_note = payload.change_note.strip()
    persona.updated_at = datetime.now(timezone.utc)
    repository = PersonaRepository(db)
    repository.stage(persona)
    db.commit()
    repository.refresh(persona)
    return persona


def activate_persona(
    db: Session, persona: PersonaProfileModel, activated_by: str
) -> PersonaProfileModel:
    """Archive other active versions and activate the chosen version in one commit."""
    now = datetime.now(timezone.utc)
    repository = PersonaRepository(db)
    repository.archive_other_active(persona.id, now)
    persona.status = PersonaStatus.active
    persona.activated_by = activated_by
    persona.activated_at = now
    persona.updated_at = now
    repository.stage(persona)
    db.commit()
    repository.refresh(persona)
    return persona


def require_persona(db: Session, persona_id: str) -> PersonaProfileModel:
    """Return the selected profile or a typed missing-record error."""
    persona = PersonaRepository(db).get(persona_id)
    if persona is None:
        raise NotFoundError("Ken Profile not found")
    return persona


def update_persona_by_id(db: Session, persona_id: str, payload: PersonaPatch) -> PersonaProfileModel:
    """Resolve the selected version and apply draft-only edits."""
    return patch_persona(db, require_persona(db, persona_id), payload)


def activate_persona_by_id(db: Session, persona_id: str, activated_by: str) -> PersonaProfileModel:
    """Resolve and activate a selected version, including rollback to an archived one."""
    return activate_persona(db, require_persona(db, persona_id), activated_by)


def import_persona_profile(db: Session, profile: PersonaProfileContent, change_note: str, created_by: str, *, activate: bool = False) -> PersonaProfileModel:
    """Reuse a matching profile or replace the migration placeholder; optionally activate.

    As in the original private CLI, new imports start as drafts. Creation/import and
    optional activation retain their existing separate commits.
    """
    repository = PersonaRepository(db)
    profile_data = profile.model_dump(mode="json")
    personas = repository.list(ascending=True)
    matching = next((item for item in personas if item.profile == profile_data), None)
    placeholder = next(
        (
            item for item in personas
            if item.version == 1 and item.status == PersonaStatus.draft and item.created_by == "migration"
        ),
        None,
    )
    if matching is not None:
        persona = matching
    elif placeholder is not None:
        placeholder.profile = profile_data
        placeholder.change_note = change_note
        placeholder.created_by = created_by
        repository.stage(placeholder)
        db.commit()
        repository.refresh(placeholder)
        persona = placeholder
    else:
        persona = create_persona(db, PersonaCreate(profile=profile, change_note=change_note), created_by)
    return activate_persona(db, persona, created_by) if activate else persona

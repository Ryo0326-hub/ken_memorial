"""Versioned profile creation, review, activation and import workflows."""

from __future__ import annotations

from datetime import datetime, timezone

from sqlalchemy.orm import Session

from app.models.ai import PersonaProfileModel
from app.repositories.personas import PersonaRepository
from app.schemas.persona import PersonaCreate, PersonaPatch, PersonaProfileContent, PersonaStatus
from app.services.errors import ConflictError, NotFoundError
from app.services.transactions import commit_on_success


def list_personas(db: Session) -> list[PersonaProfileModel]:
    """Return profile versions newest-first for governance."""
    return PersonaRepository(db).list()


def get_active_persona(db: Session) -> PersonaProfileModel | None:
    """Read the active profile used for chat admission."""
    return PersonaRepository(db).get_active()


def create_persona(db: Session, payload: PersonaCreate, created_by: str) -> PersonaProfileModel:
    """Allocate a draft version under the same lock used by all profile writes."""
    repository = PersonaRepository(db)
    with commit_on_success(db):
        repository.lock_writes()
        persona = _stage_draft(repository, payload, created_by)
    return persona


def _stage_draft(repository: PersonaRepository, payload: PersonaCreate, created_by: str) -> PersonaProfileModel:
    persona = PersonaProfileModel(
        version=repository.highest_version() + 1,
        status=PersonaStatus.draft,
        profile=payload.profile.model_dump(mode="json"),
        change_note=payload.change_note.strip(),
        created_by=created_by,
    )
    repository.stage(persona)
    return persona


def require_persona(db: Session, persona_id: str) -> PersonaProfileModel:
    """Return the selected version, including archived versions pinned by chat."""
    return _require_persona(PersonaRepository(db), persona_id)


def _require_persona(
    repository: PersonaRepository, persona_id: str, *, refresh: bool = False
) -> PersonaProfileModel:
    persona = repository.get(persona_id, refresh=refresh)
    if persona is None:
        raise NotFoundError("Ken Profile not found")
    return persona


def update_persona_by_id(db: Session, persona_id: str, payload: PersonaPatch) -> PersonaProfileModel:
    """Re-read draft status under the write lock before applying changes."""
    repository = PersonaRepository(db)
    with commit_on_success(db):
        repository.lock_writes()
        persona = _require_persona(repository, persona_id, refresh=True)
        if persona.status != PersonaStatus.draft:
            raise ConflictError("Active or archived Ken Profile versions are immutable; create a new draft instead")
        if payload.profile is not None:
            persona.profile = payload.profile.model_dump(mode="json")
        if payload.change_note is not None:
            persona.change_note = payload.change_note.strip()
        persona.updated_at = datetime.now(timezone.utc)
    return persona


def activate_persona_by_id(db: Session, persona_id: str, activated_by: str) -> PersonaProfileModel:
    """Archive other active versions and activate the selection in one transaction."""
    repository = PersonaRepository(db)
    with commit_on_success(db):
        repository.lock_writes()
        persona = _require_persona(repository, persona_id, refresh=True)
        _stage_activation(repository, persona, activated_by)
    return persona


def _stage_activation(repository: PersonaRepository, persona: PersonaProfileModel, activated_by: str) -> None:
    now = datetime.now(timezone.utc)
    repository.archive_other_active(persona.id, now)
    persona.status = PersonaStatus.active
    persona.activated_by = activated_by
    persona.activated_at = now
    persona.updated_at = now


def import_persona_profile(
    db: Session, profile: PersonaProfileContent, change_note: str, created_by: str, *, activate: bool = False
) -> PersonaProfileModel:
    """Match, replace the migration placeholder or create under one write lock."""
    repository = PersonaRepository(db)
    profile_data = profile.model_dump(mode="json")
    with commit_on_success(db):
        repository.lock_writes()
        profiles = repository.list(ascending=True)
        matching = next((item for item in profiles if item.profile == profile_data), None)
        placeholder = next((
            item for item in profiles
            if item.version == 1 and item.status == PersonaStatus.draft and item.created_by == "migration"
        ), None)

        if matching is not None:
            persona = matching
        elif placeholder is not None:
            persona = placeholder
            persona.profile = profile_data
            persona.change_note = change_note
            persona.created_by = created_by
        else:
            persona = _stage_draft(repository, PersonaCreate(profile=profile, change_note=change_note), created_by)
            if activate:
                repository.flush_new_profile()

        if activate:
            _stage_activation(repository, persona, created_by)
    return persona

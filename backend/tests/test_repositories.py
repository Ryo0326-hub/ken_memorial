"""Exercise repository staging on a disposable session without implicit commits."""

from datetime import datetime, timezone

from sqlalchemy import select

from app.models.ai import ChatRateEventModel, MemoryChunkModel, PersonaProfileModel
from app.repositories.memories import MemoryRepository
from app.repositories.personas import PersonaRepository
from app.repositories.rate_limits import RateLimitRepository
from app.repositories.tributes import TributeRepository
from app.schemas.persona import PersonaProfileContent, PersonaStatus
from app.services.ai.persona import import_persona_profile


def test_repository_changes_share_the_callers_transaction(db_session, tribute_factory):
    tribute = tribute_factory()
    tribute_id = tribute.id
    memory = MemoryRepository(db_session)
    chunk = MemoryChunkModel(
        tribute_id=tribute_id, chunk_index=0, content="Synthetic indexed text",
        content_hash="synthetic-content-hash", embedding=[1.0] + [0.0] * 1535, embedding_model="synthetic-model",
    )
    memory.stage_chunk(chunk)
    db_session.commit()

    # Stage changes spanning different repository classes and roll them all back.
    tribute.title = "Staged synthetic title"
    TributeRepository(db_session).stage(tribute)
    memory.delete_chunks(tribute_id)
    persona = PersonaProfileModel(version=1, status=PersonaStatus.draft, profile={},
                                  change_note="Synthetic draft", created_by="Test admin")
    PersonaRepository(db_session).stage(persona)
    RateLimitRepository(db_session).stage_events([
        ChatRateEventModel(rate_key="synthetic-hash", scope="burst", created_at=datetime.now(timezone.utc))
    ])
    db_session.flush()
    db_session.rollback()

    assert TributeRepository(db_session).get_by_id(tribute_id).title == "A synthetic memory"
    assert len(memory.list_chunks(tribute_id)) == 1
    assert PersonaRepository(db_session).list() == []
    assert list(db_session.scalars(select(ChatRateEventModel))) == []


def test_persona_import_reuses_placeholder_and_matching_profile(db_session):
    placeholder = PersonaProfileModel(
        version=1, status=PersonaStatus.draft, profile={}, change_note="Placeholder", created_by="migration"
    )
    repository = PersonaRepository(db_session)
    repository.stage(placeholder)
    db_session.commit()
    placeholder_id = placeholder.id

    first = PersonaProfileContent(values=["Synthetic reviewed evidence"])
    imported = import_persona_profile(db_session, first, "Synthetic import", "Test importer")
    assert imported.id == placeholder_id and imported.version == 1 and imported.status == PersonaStatus.draft
    reused = import_persona_profile(db_session, first, "Unchanged profile", "Test importer")
    assert reused.id == placeholder_id and reused.change_note == "Synthetic import"
    second = PersonaProfileContent(values=["Different synthetic evidence"])
    activated = import_persona_profile(db_session, second, "New profile", "Test importer", activate=True)
    assert activated.version == 2 and activated.status == PersonaStatus.active
    assert repository.get_active().id == activated.id
    assert [item.version for item in repository.list()] == [2, 1]

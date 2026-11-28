"""Check commit boundaries with synthetic provider work and separate sessions."""

import pytest
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.ai import MemoryChunkModel
from app.models.tribute import TributeModel
from app.repositories.memories import MemoryRepository
from app.schemas.admin import AdminAIIncludeRequest, AdminTributePatch
from app.schemas.tribute import TributeStatus
from app.services.ai.governance import (
    exclude_tribute_memory,
    include_tribute_memory,
    reindex_tribute_memory,
)
from app.services.ai.memory import retrieve_memories
from app.services.moderation import change_status, patch_tribute

ORIGINAL = "A synthetic memory for the first operation."
REVISED = "The edited synthetic memory, with approved revisions."
VECTOR = [1.0] + [0.0] * 1535
NEW_VECTOR = [0.9] + [0.0] * 1535


class Embedder:
    def embed(self, texts):
        return [NEW_VECTOR for _ in texts]


@pytest.fixture
def indexable_id(tribute_factory):
    return tribute_factory(
        ai_consent=True, ai_consent_basis="submitter_opt_in", ai_consent_policy_version="test",
    ).id


@pytest.mark.parametrize("mutation", ["exclude", "hide", "withdraw", "withdraw_restore", "clear_text", "edit", "reindex"])
@pytest.mark.parametrize("provider_fails", [False, True])
def test_only_current_revision_can_complete(
    db_session, indexable_id, mutation, provider_fails,
):
    observed = []

    class InterleavedEmbedding:
        def embed(self, texts):
            # Inspect the committed pending state from a separate unit of work.
            observed.append(db_session.in_transaction())
            with Session(db_session.bind) as later:
                pending = later.get(TributeModel, indexable_id)
                observed.append((pending.ai_use_status.value, retrieve_memories(later, VECTOR)))
                if mutation == "exclude":
                    exclude_tribute_memory(later, indexable_id)
                elif mutation == "hide":
                    change_status(later, indexable_id, TributeStatus.hidden, Embedder)
                elif mutation in {"withdraw", "withdraw_restore"}:
                    patch_tribute(later, indexable_id, AdminTributePatch(ai_consent=False), Embedder)
                    if mutation == "withdraw_restore":
                        patch_tribute(later, indexable_id, AdminTributePatch(
                            ai_consent=True, ai_consent_basis="contributor_confirmed",
                        ), Embedder)
                elif mutation == "clear_text":
                    patch_tribute(later, indexable_id, AdminTributePatch(ai_redacted_content=None), Embedder)
                elif mutation == "edit":
                    patch_tribute(later, indexable_id, AdminTributePatch(ai_redacted_content=REVISED), Embedder)
                else:
                    reindex_tribute_memory(later, indexable_id, Embedder)
            if provider_fails:
                raise TimeoutError("Old attempt failed after a newer operation")
            return [VECTOR for _ in texts]

    result = include_tribute_memory(
        db_session, indexable_id, AdminAIIncludeRequest(ai_redacted_content=ORIGINAL), InterleavedEmbedding,
    )
    assert observed == [False, ("pending_review", [])]
    assert result.ai_index_revision >= 2
    assert result.ai_index_error is None
    chunks = list(db_session.scalars(select(MemoryChunkModel)))
    if mutation in {"exclude", "hide", "withdraw", "clear_text"}:
        assert chunks == []
        assert retrieve_memories(db_session, VECTOR) == []
        if mutation != "hide":
            assert result.ai_use_status == "excluded"
    else:
        assert result.ai_use_status == "included"
        assert len(chunks) == 1
        assert chunks[0].embedding[0] == pytest.approx(NEW_VECTOR[0])
        assert chunks[0].content == (REVISED if mutation == "edit" else ORIGINAL)


def test_failure_in_first_transaction_preserves_existing_index(db_session, indexable_id, monkeypatch):
    include_tribute_memory(
        db_session, indexable_id, AdminAIIncludeRequest(ai_redacted_content=ORIGINAL), Embedder,
    )
    initial_revision = db_session.get(TributeModel, indexable_id).ai_index_revision
    delete_chunks = MemoryRepository.delete_chunks

    def delete_then_fail(self, tribute_id):
        delete_chunks(self, tribute_id)
        raise RuntimeError("Synthetic failure within the initial transaction")

    monkeypatch.setattr(MemoryRepository, "delete_chunks", delete_then_fail)
    with pytest.raises(RuntimeError, match="initial transaction"):
        exclude_tribute_memory(db_session, indexable_id)
    assert not db_session.in_transaction()
    current = db_session.get(TributeModel, indexable_id)
    assert current.ai_index_revision == initial_revision and current.ai_use_status == "included"
    assert [item.chunk.content for item in retrieve_memories(db_session, VECTOR)] == [ORIGINAL]


def test_failure_in_second_transaction_leaves_pending_retry(db_session, indexable_id, monkeypatch):
    include_tribute_memory(
        db_session, indexable_id, AdminAIIncludeRequest(ai_redacted_content=ORIGINAL), Embedder,
    )
    stage_chunk = MemoryRepository.stage_chunk

    def stage_then_fail(self, chunk):
        stage_chunk(self, chunk)
        raise RuntimeError("Synthetic failure within the final transaction")

    with monkeypatch.context() as patch:
        patch.setattr(MemoryRepository, "stage_chunk", stage_then_fail)
        with pytest.raises(RuntimeError, match="final transaction"):
            include_tribute_memory(
                db_session, indexable_id, AdminAIIncludeRequest(ai_redacted_content=REVISED), Embedder,
            )
    assert not db_session.in_transaction()
    current = db_session.get(TributeModel, indexable_id)
    assert current.ai_use_status == "pending_review" and current.ai_indexed_at is None
    assert current.ai_redacted_content == REVISED
    assert list(db_session.scalars(select(MemoryChunkModel))) == []
    assert reindex_tribute_memory(db_session, indexable_id, Embedder).ai_use_status == "included"
    assert [item.chunk.content for item in retrieve_memories(db_session, VECTOR)] == [REVISED]

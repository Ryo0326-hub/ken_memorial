"""Characterize existing use cases through real HTTP adapters and fake providers."""

import json
from dataclasses import replace

import pytest
from sqlalchemy import func, select
from sqlalchemy.orm import Session, sessionmaker

from app.api.dependencies import get_stream_session_factory
from app.main import app
from app.config import settings
from app.models.ai import ChatFeedbackModel, ChatGenerationModel, MemoryChunkModel
from app.schemas.chat import GroundingMode, ModelChatOutput
from app.services.ai import chat as generation, chat_workflow, memory, rate_limit

PREFIXES = ("/api", "/api/v1")


class FakeGateway:
    """Deterministic synthetic model; never opens a provider connection."""

    def __init__(self):
        self.embedded = []
        self.fail = False

    def moderate(self, text):
        return False

    def embed(self, texts):
        self.embedded.extend(texts)
        return [[1.0] + [0.0] * 1535 for _ in texts]

    def generate(self, **kwargs):
        if self.fail:
            raise TimeoutError("Synthetic internal provider detail")
        return ModelChatOutput(message="Synthetic checked answer.", grounding_mode=GroundingMode.profile,
                               source_ids=[], safety_mode=False)


@pytest.fixture
def gateway(monkeypatch):
    fake = FakeGateway()
    monkeypatch.setattr(memory, "OpenAIGateway", lambda: fake)
    monkeypatch.setattr(generation, "OpenAIGateway", lambda: fake)
    return fake


@pytest.fixture
def admin_headers(api_client):
    result = api_client.post("/api/admin/login", json={"email": "admin@example.test", "password": "test-password-only"})
    assert result.status_code == 200
    return {"Authorization": f"Bearer {result.json()['access_token']}"}


@pytest.fixture
def ready_chat(monkeypatch, db_session, gateway):
    configured = replace(settings, ai_chat_enabled=True, openai_api_key="synthetic-fake-key", ai_chat_burst_limit=3)
    monkeypatch.setattr(chat_workflow, "settings", configured)
    monkeypatch.setattr(rate_limit, "settings", configured)
    class StreamSession(Session):
        def close(self):
            self.closed_by_stream = True
            super().close()

    sessions = []
    factory = sessionmaker(bind=db_session.bind, class_=StreamSession, autoflush=False)

    def create_stream_session():
        session = factory()
        session.closed_by_stream = False
        sessions.append(session)
        return session

    gateway.stream_sessions = sessions
    monkeypatch.setitem(app.dependency_overrides, get_stream_session_factory, lambda: create_stream_session)
    return gateway


def make_profile(api_client, prefix, headers, label):
    result = api_client.post(f"{prefix}/admin/ai/personas", headers=headers,
                             json={"profile": {"values": [label]}, "change_note": label})
    assert result.status_code == 201
    return result.json()


@pytest.mark.parametrize("prefix", PREFIXES)
def test_named_submission_and_invalid_type_errors(api_client, prefix):
    submitted = api_client.post(f"{prefix}/submissions", json={"type": "message", "content": "A synthetic memory long enough.", "display_mode": "named"})
    assert (submitted.status_code, submitted.json()) == (400, {"detail": "submitted_name is required for named submissions"})
    unknown = api_client.get(f"{prefix}/tributes?type=unknown")
    assert (unknown.status_code, unknown.json()) == (422, {"detail": "Unknown tribute type"})


@pytest.mark.parametrize("prefix", PREFIXES)
def test_persona_workflow_retains_versions_and_conflict_contracts(api_client, admin_headers, prefix):
    url = f"{prefix}/admin/ai/personas"
    first = make_profile(api_client, prefix, admin_headers, "Synthetic first draft")
    second = make_profile(api_client, prefix, admin_headers, "Synthetic second draft")
    assert [first["version"], second["version"]] == [1, 2]
    updated = api_client.patch(f"{url}/{second['id']}", headers=admin_headers, json={"change_note": " Revised draft "})
    assert updated.json()["change_note"] == "Revised draft"
    for persona in (first, second, first):
        active = api_client.post(f"{url}/{persona['id']}/activate", headers=admin_headers)
        assert active.status_code == 200 and active.json()["status"] == "active"
    rows = api_client.get(url, headers=admin_headers).json()
    assert [(row["version"], row["status"]) for row in rows] == [(2, "archived"), (1, "active")]
    conflict = api_client.patch(f"{url}/{first['id']}", headers=admin_headers, json={"change_note": "Not a draft"})
    assert conflict.status_code == 409
    assert conflict.json()["detail"] == "Active or archived Ken Profile versions are immutable; create a new draft instead"
    assert api_client.post(f"{url}/missing/activate", headers=admin_headers).json() == {"detail": "Ken Profile not found"}


@pytest.mark.parametrize("prefix", PREFIXES)
def test_consent_and_index_workflow(api_client, db_session, tribute_factory, admin_headers, gateway, prefix):
    tribute = tribute_factory(status="pending", ai_consent=True, ai_consent_basis="submitter_opt_in",
                               ai_consent_policy_version="synthetic-policy", ai_use_status="pending_review")
    url = f"{prefix}/admin/tributes/{tribute.id}"
    approved = api_client.post(f"{url}/approve", headers=admin_headers)
    assert approved.status_code == 200 and approved.json()["ai_use_status"] == "included"
    assert db_session.scalar(select(func.count(MemoryChunkModel.id))) == 1
    edited = api_client.post(f"{url}/ai-include", headers=admin_headers, json={"ai_redacted_content": "A synthetic sanitized memory."})
    assert edited.status_code == 200 and edited.json()["ai_redacted_content"] == "A synthetic sanitized memory."
    count = len(gateway.embedded)
    assert api_client.post(f"{url}/ai-reindex", headers=admin_headers).status_code == 200
    assert len(gateway.embedded) == count
    excluded = api_client.post(f"{url}/ai-exclude", headers=admin_headers)
    assert excluded.status_code == 200 and excluded.json()["ai_use_status"] == "excluded"
    assert db_session.scalar(select(func.count(MemoryChunkModel.id))) == 0


@pytest.mark.parametrize("prefix", PREFIXES)
def test_chat_stream_and_feedback_use_the_same_contract(api_client, db_session, admin_headers, ready_chat, prefix):
    persona = make_profile(api_client, prefix, admin_headers, "Synthetic profile evidence")
    api_client.post(f"{prefix}/admin/ai/personas/{persona['id']}/activate", headers=admin_headers)
    config = api_client.get(f"{prefix}/ai-chat/config").json()
    assert config["enabled"] and config["persona_version"] == 1
    payload = {"session_id": "synthetic-session-1", "message": "What activities are documented?"}
    reply = api_client.post(f"{prefix}/ai-chat/messages", json=payload)
    assert reply.status_code == 200 and reply.json()["message"] == "Synthetic checked answer."
    streamed = api_client.post(f"{prefix}/ai-chat/messages/stream", json=payload)
    assert streamed.status_code == 200 and streamed.headers["content-type"].startswith("application/x-ndjson")
    assert streamed.headers["x-accel-buffering"] == "no"
    events = [json.loads(line) for line in streamed.text.splitlines()]
    assert events[0]["type"] == "status" and events[-1]["type"] == "final"
    assert "".join(event["text"] for event in events if event["type"] == "delta") == reply.json()["message"]
    assert events[-1]["grounding_mode"] == "profile" and events[-1]["sources"] == []
    request_id = events[-1]["request_id"]
    assert db_session.get(ChatGenerationModel, request_id) is not None
    sent = api_client.post(f"{prefix}/ai-chat/feedback", json={"request_id": request_id, "rating": "helpful"})
    assert (sent.status_code, sent.json()) == (201, {"status": "received"})
    feedback = db_session.scalars(select(ChatFeedbackModel)).one()
    assert feedback.reported_exchange is None and feedback.persona_version == 1
    report = api_client.post(f"{prefix}/ai-chat/feedback", json={"request_id": request_id, "rating": "inappropriate", "attach_exchange": True,
        "reported_exchange": {"user_message": "Synthetic question", "assistant_message": "Synthetic answer"}})
    assert report.status_code == 201
    rows = api_client.get(f"{prefix}/admin/ai/feedback", headers=admin_headers).json()
    assert len(rows) == 2 and rows[0]["reported_exchange"]["user_message"] == "Synthetic question"
    reviewed = api_client.patch(f"{prefix}/admin/ai/feedback/{rows[0]['id']}", headers=admin_headers,
                                json={"reviewed": True, "resolution_notes": " Reviewed synthetic report "})
    assert reviewed.status_code == 200 and reviewed.json()["resolution_notes"] == "Reviewed synthetic report"
    assert reviewed.json()["reviewed_at"] is not None
    ready_chat.fail = True
    failed = api_client.post(f"{prefix}/ai-chat/messages/stream", json=payload)
    error_events = [json.loads(line) for line in failed.text.splitlines()]
    assert failed.status_code == 200 and error_events[-1]["type"] == "error"
    assert all(event["type"] not in {"delta", "final"} for event in error_events)
    assert "Synthetic internal provider detail" not in failed.text
    limited = api_client.post(f"{prefix}/ai-chat/messages/stream", json=payload)
    assert limited.status_code == 429
    assert db_session.scalar(select(func.count(ChatGenerationModel.request_id))) == 2
    # Admission rejection creates no stream session; both generated attempts close their own.
    assert len(ready_chat.stream_sessions) == 2
    assert all(session is not db_session and session.closed_by_stream for session in ready_chat.stream_sessions)


@pytest.mark.parametrize("prefix", PREFIXES)
def test_json_generation_failure_has_safe_http_detail(api_client, db_session, admin_headers, ready_chat, prefix):
    persona = make_profile(api_client, prefix, admin_headers, "Synthetic profile")
    api_client.post(f"{prefix}/admin/ai/personas/{persona['id']}/activate", headers=admin_headers)
    ready_chat.fail = True
    reply = api_client.post(f"{prefix}/ai-chat/messages",
                            json={"session_id": "synthetic-session-2", "message": "What activities are documented?"})
    assert (reply.status_code, reply.json()) == (
        503, {"detail": "The memory guide couldn't reach the approved sources just now. Please try again later."}
    )
    assert ready_chat.stream_sessions == []
    assert db_session.scalar(select(func.count(ChatGenerationModel.request_id))) == 0


@pytest.mark.parametrize("prefix", PREFIXES)
def test_expected_missing_record_and_moderation_conflict_details(api_client, tribute_factory, admin_headers, prefix):
    assert api_client.get(f"{prefix}/admin/tributes/missing", headers=admin_headers).json() == {"detail": "Tribute not found"}
    missing_feedback = api_client.post(f"{prefix}/ai-chat/feedback", json={"request_id": "missing", "rating": "helpful"})
    assert (missing_feedback.status_code, missing_feedback.json()) == (404, {"detail": "Chat response not found"})
    missing_review = api_client.patch(f"{prefix}/admin/ai/feedback/missing", headers=admin_headers, json={"reviewed": True})
    assert (missing_review.status_code, missing_review.json()) == (404, {"detail": "Feedback not found"})

    tribute = tribute_factory()
    invalid = api_client.patch(f"{prefix}/admin/tributes/{tribute.id}", headers=admin_headers,
                               json={"paper_theme": "wildflower_corners"})
    assert (invalid.status_code, invalid.json()) == (
        409, {"detail": "memory paper styling is only available for memory recollections"}
    )


def test_unexpected_persistence_failure_is_not_a_business_conflict(api_client, tribute_factory, admin_headers, monkeypatch):
    from fastapi.testclient import TestClient
    from app.repositories.tributes import TributeRepository

    tribute_id = tribute_factory().id

    def unavailable_stage(self, tribute):
        raise ValueError("Synthetic internal persistence detail")

    monkeypatch.setattr(TributeRepository, "stage", unavailable_stage)
    # The normal fixture raises application exceptions; observe actual HTTP behavior here.
    with TestClient(app, raise_server_exceptions=False) as client:
        response = client.patch(f"/api/admin/tributes/{tribute_id}", headers=admin_headers,
                                json={"content": "A synthetic revised memory."})
    assert response.status_code == 500
    assert "Synthetic internal persistence detail" not in response.text


@pytest.mark.parametrize(
    ("record", "patch", "detail"),
    [
        ({}, {"content": "x" * 1501}, "messages must be 1500 characters or fewer"),
        ({}, {"paper_theme": "wildflower_corners"}, "memory paper styling is only available for memory recollections"),
        ({"type": "memory_recollection", "title": None}, {"title": "Synthetic title"},
         "memory recollections do not use a separate title"),
        ({}, {"ai_consent": True}, "An AI consent basis is required when recording consent"),
    ],
)
def test_expected_patch_rules_remain_business_conflicts(api_client, tribute_factory, admin_headers, record, patch, detail):
    tribute_id = tribute_factory(**record).id
    response = api_client.patch(f"/api/admin/tributes/{tribute_id}", headers=admin_headers, json=patch)
    assert (response.status_code, response.json()) == (409, {"detail": detail})

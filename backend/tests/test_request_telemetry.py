"""Verify privacy-safe records on actual application routes."""

import json
import logging
from uuid import UUID

from app.repositories.tributes import TributeRepository


def test_logs_use_only_allowlisted_metadata(api_client, caplog, monkeypatch):
    logger = logging.getLogger("kenmemory.requests")
    monkeypatch.setattr(logger, "handlers", [caplog.handler])
    caplog.set_level(logging.INFO, logger.name)
    headers = {"X-Request-ID": "untrusted-id", "X-Forwarded-For": "198.51.100.72"}
    submit = api_client.post("/api/submissions", json={
        "type": "message", "content": "Synthetic private tribute text.",
        "display_mode": "named", "submitted_name": "Synthetic private contributor",
    }, headers=headers)
    login = api_client.post("/api/admin/login", json={
        "email": "synthetic-private-email@example.test", "password": "synthetic-private-password",
    }, headers=headers)
    chat = api_client.post("/api/ai-chat/messages", json={
        "session_id": "private-synthetic-session", "message": "Synthetic private prompt.",
    })

    def fail(*args, **kwargs):
        raise ValueError("Private unhandled exception details")

    monkeypatch.setattr(TributeRepository, "get_public_by_id", fail)
    failure = api_client.get(
        "/api/tributes/synthetic-private-id?key=private-query",
        headers={"Origin": "http://localhost:5173"},
    )
    denied = api_client.get(
        "/api/v1/admin/tributes", headers={"Authorization": "Bearer private-token-value"},
    )
    missing = api_client.get("/synthetic-private-path")
    assert failure.status_code == 500 and failure.json() == {"detail": "Internal server error"}
    assert failure.headers["access-control-allow-origin"] == "http://localhost:5173"
    records = [json.loads(record.message) for record in caplog.records if record.name == logger.name]
    assert [(row["route"], row["status"], row["error_code"]) for row in records] == [
        ("/api/submissions", 201, None),
        ("/api/admin/login", 401, "authentication_failed"),
        ("/api/ai-chat/messages", 503, "service_unavailable"),
        ("/api/tributes/{tribute_id}", 500, "internal_error"),
        ("/api/v1/admin/tributes", 401, "authentication_failed"),
        ("unmatched", 404, "not_found"),
    ]
    for response, row in zip((submit, login, chat, failure, denied, missing), records, strict=True):
        assert str(UUID(response.headers["x-request-id"])) == row["request_id"]
        assert row["duration_ms"] >= 0
    for value in (
        "untrusted-id", "198.51.100.72", "Synthetic private tribute text", "Synthetic private contributor",
        "synthetic-private-email", "synthetic-private-password", "Synthetic private prompt",
        "Private unhandled exception details", "synthetic-private-id", "private-query", "private-token-value", "synthetic-private-path",
    ):
        assert value not in caplog.text

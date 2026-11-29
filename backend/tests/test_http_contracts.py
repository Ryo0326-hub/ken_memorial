"""Characterize consumer-visible API contracts before moving implementations."""

import base64
from datetime import date

import pytest
from sqlalchemy import event

from app.models.tribute import TributeModel
from app.security import create_access_token

PREFIXES = ("/api", "/api/v1")
PUBLIC_FIELDS = {
    "id", "type", "title", "content", "display_mode", "relationship_to_ken",
    "year_tag", "occasion_date", "image_data_url", "sticky_note_color", "pen_style",
    "paper_theme", "decorations", "public_display_name", "submitted_at",
    "is_featured", "created_at", "approved_at", "has_image", "is_anonymous",
    "public_author_label",
}


@pytest.fixture
def admin_headers(api_client):
    response = api_client.post(
        "/api/admin/login",
        json={"email": "admin@example.test", "password": "test-password-only"},
    )
    assert response.status_code == 200
    return {"Authorization": f"Bearer {response.json()['access_token']}"}


@pytest.mark.parametrize("prefix", PREFIXES)
@pytest.mark.parametrize("endpoint", ("submissions", "tributes"))
def test_submission_aliases_are_pending_with_ai_consent_off(api_client, db_session, prefix, endpoint):
    response = api_client.post(
        f"{prefix}/{endpoint}",
        json={"type": "message", "content": "A synthetic memory shared by a friend.", "display_mode": "anonymous"},
    )
    assert response.status_code == 201
    tribute = db_session.get(TributeModel, response.json()["id"])
    assert tribute.status.value == "pending"
    assert tribute.public_display_name == "Anonymous"
    assert tribute.ai_consent is False
    assert tribute.ai_consent_at is None
    assert tribute.ai_consent_basis is None
    assert api_client.get(f"{prefix}/tributes").json() == []


@pytest.mark.parametrize("prefix", PREFIXES)
def test_public_http_responses_allowlist_fields_and_visibility(api_client, tribute_factory, prefix):
    visible = tribute_factory()
    for change in ({"status": "pending"}, {"status": "rejected"}, {"status": "hidden"}, {"visibility": "private"}):
        hidden = tribute_factory(**change)
        assert api_client.get(f"{prefix}/tributes/{hidden.id}").status_code == 404

    for suffix in ("?include_images=false", "?include_images=true", f"/{visible.id}"):
        response = api_client.get(f"{prefix}/tributes{suffix}")
        assert response.status_code == 200
        payload = response.json()
        item = payload[0] if isinstance(payload, list) else payload
        if isinstance(payload, list):
            assert len(payload) == 1
        assert item["id"] == visible.id
        assert item["public_author_label"] == "Anonymous"
        assert item["is_anonymous"] is True
        assert set(item) == PUBLIC_FIELDS
        assert not {"submitted_name", "moderation_notes", "ai_redacted_content", "ai_consent", "ai_index_error"} & item.keys()
        assert "Private test contributor" not in response.text
        assert "Private moderator note" not in response.text


@pytest.mark.parametrize("prefix", PREFIXES)
def test_public_filters_featured_order_and_pagination(api_client, tribute_factory, prefix):
    normal = tribute_factory(display_mode="named", public_display_name="Test friend", year_tag=2024)
    pinned = tribute_factory(is_featured=True, year_tag=2025)
    assert api_client.get(f"{prefix}/tributes?page_size=1").json()[0]["id"] == pinned.id
    assert api_client.get(f"{prefix}/tributes?page=2&page_size=1").json()[0]["id"] == normal.id
    assert [x["id"] for x in api_client.get(f"{prefix}/tributes?anonymous=false&year=2024").json()] == [normal.id]
    assert [x["id"] for x in api_client.get(f"{prefix}/tributes?featured=true").json()] == [pinned.id]


@pytest.mark.parametrize("prefix", PREFIXES)
def test_public_images_require_current_public_approval(api_client, tribute_factory, prefix):
    raw = b"synthetic-image-bytes"
    image = "data:image/png;base64," + base64.b64encode(raw).decode()
    visible = tribute_factory(image_data_url=image)
    response = api_client.get(f"{prefix}/tributes/{visible.id}/image")
    assert response.status_code == 200
    assert response.content == raw
    assert response.headers["content-type"] == "image/png"
    listing = api_client.get(f"{prefix}/tributes?include_images=false").json()
    assert listing[0]["has_image"] is True
    assert listing[0]["image_data_url"] is None
    for change in ({"status": "hidden"}, {"visibility": "private"}):
        hidden = tribute_factory(image_data_url=image, **change)
        assert api_client.get(f"{prefix}/tributes/{hidden.id}/image").status_code == 404


@pytest.mark.parametrize("prefix", PREFIXES)
def test_admin_endpoints_require_valid_unexpired_credentials(api_client, tribute_factory, prefix):
    tribute = tribute_factory()
    assert api_client.get(f"{prefix}/admin/tributes").status_code == 401
    assert api_client.post(f"{prefix}/admin/tributes/{tribute.id}/hide").status_code == 401
    expired = create_access_token("admin@example.test", expires_in_hours=-1)
    assert api_client.get(f"{prefix}/admin/tributes", headers={"Authorization": f"Bearer {expired}"}).status_code == 401
    assert api_client.post(f"{prefix}/admin/login", json={"email": "admin@example.test", "password": "wrong"}).status_code == 401


@pytest.mark.parametrize("prefix", PREFIXES)
def test_admin_moderation_transitions_and_explicit_null_patch(api_client, tribute_factory, admin_headers, prefix):
    tribute = tribute_factory(status="pending", occasion_date=date(2024, 1, 1))
    url = f"{prefix}/admin/tributes/{tribute.id}"
    for action, expected in (("approve", "approved"), ("hide", "hidden"), ("unhide", "approved"), ("reject", "rejected")):
        response = api_client.post(f"{url}/{action}", headers=admin_headers)
        assert response.status_code == 200
        assert response.json()["status"] == expected
        assert (api_client.get(f"{prefix}/tributes/{tribute.id}").status_code == 200) == (expected == "approved")
    for action, expected in (("pin", True), ("unpin", False)):
        assert api_client.post(f"{url}/{action}", headers=admin_headers).json()["is_featured"] is expected
    unchanged = api_client.patch(url, headers=admin_headers, json={"content": "A revised synthetic tribute of sufficient length."})
    assert unchanged.status_code == 200
    assert unchanged.json()["occasion_date"] == "2024-01-01"
    cleared = api_client.patch(url, headers=admin_headers, json={"occasion_date": None})
    assert cleared.status_code == 200
    assert cleared.json()["occasion_date"] is None


@pytest.mark.parametrize("prefix", PREFIXES)
def test_disabled_chat_and_invalid_input_do_not_call_provider(api_client, prefix):
    config = api_client.get(f"{prefix}/ai-chat/config")
    assert config.status_code == 200
    assert config.json()["enabled"] is False
    for suffix in ("messages", "messages/stream"):
        url = f"{prefix}/ai-chat/{suffix}"
        assert api_client.post(url, json={"session_id": "test-session-123456", "message": "What did Ken enjoy?"}).status_code == 503
        assert api_client.post(url, json={"session_id": "test-session-123456", "message": "   "}).status_code == 422


@pytest.mark.parametrize("prefix", PREFIXES)
@pytest.mark.parametrize("endpoint", ("submissions", "tributes"))
def test_submission_receipt_is_distinct_from_public_wall_json(api_client, prefix, endpoint):
    response = api_client.post(f"{prefix}/{endpoint}", json={
        "type": "message", "content": "A synthetic receipt contract example.",
        "display_mode": "named", "submitted_name": "Synthetic submitter",
    })
    assert response.status_code == 201
    receipt = response.json()
    assert receipt["submitted_name"] == "Synthetic submitter"
    assert receipt["status"] == "pending"
    assert receipt["ai_consent"] is False
    for field in ("moderation_notes", "ai_redacted_content", "ai_index_error"):
        assert receipt[field] is None
    assert api_client.get(f"{prefix}/tributes/{receipt['id']}").status_code == 404


@pytest.mark.parametrize("suffix", ["?include_images=false", "", "/{id}"])
def test_public_reads_select_only_public_response_fields(api_client, db_session, tribute_factory, suffix):
    tribute = tribute_factory(image_data_url="data:image/png;base64,eA==")
    fields = []

    def capture_columns(_connection, cursor, _statement, _parameters, _context, _many):
        if cursor.description:
            fields.append({column[0] for column in cursor.description})

    engine = db_session.get_bind()
    event.listen(engine, "after_cursor_execute", capture_columns)
    try:
        response = api_client.get("/api/tributes" + suffix.format(id=tribute.id))
    finally:
        event.remove(engine, "after_cursor_execute", capture_columns)
    assert response.status_code == 200
    expected = PUBLIC_FIELDS - {"is_anonymous", "public_author_label"}
    if suffix == "?include_images=false":
        expected -= {"image_data_url"}
    assert fields == [expected]


@pytest.mark.parametrize("image", ["", None, "data:image/png;base64,eA=="])
def test_public_has_image_preserves_legacy_null_and_empty_behavior(api_client, tribute_factory, image):
    tribute = tribute_factory(image_data_url=image)
    light = api_client.get("/api/tributes?include_images=false").json()[0]
    inline = api_client.get("/api/tributes").json()[0]
    detail = api_client.get(f"/api/tributes/{tribute.id}").json()
    assert light["image_data_url"] is None and light["has_image"] == (image is not None)
    for response in (inline, detail):
        assert response["image_data_url"] == image and response["has_image"] == bool(image)

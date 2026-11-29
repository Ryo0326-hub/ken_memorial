"""NDJSON framing for a complete checked chat answer; no persistence or provider access."""

import json
import re
from collections.abc import Callable, Iterator

from app.schemas.chat import ChatMessageResponse
from app.services.ai.chat_workflow import ANSWER_UNAVAILABLE


def encode_stream_event(event: dict) -> str:
    """Encode exactly one newline-terminated UTF-8 JSON record."""
    return json.dumps(event, ensure_ascii=False, separators=(",", ":")) + "\n"


def iter_answer_chunks(message: str) -> Iterator[str]:
    """Yield complete words while preserving the answer's original spacing."""
    yield from re.findall(r"\S+\s*|\s+", message)


def chat_stream_events(
    generate_answer: Callable[[], ChatMessageResponse],
    *,
    on_error: Callable[[], None] | None = None,
) -> Iterator[str]:
    """Emit the existing wire protocol; never emit answer text until generation succeeds."""
    yield encode_stream_event(
        {"type": "status", "message": "Looking through Ken's profile and shared memories..."}
    )
    try:
        result = generate_answer()
        yield encode_stream_event({"type": "status", "message": "Preparing the answer..."})
        for chunk in iter_answer_chunks(result.message):
            yield encode_stream_event({"type": "delta", "text": chunk})
        yield encode_stream_event(
            {
                "type": "final",
                "request_id": result.request_id,
                "grounding_mode": result.grounding_mode.value,
                "sources": [source.model_dump(mode="json") for source in result.sources],
            }
        )
    except Exception:
        if on_error is not None:
            on_error()
        yield encode_stream_event({"type": "error", "message": ANSWER_UNAVAILABLE})

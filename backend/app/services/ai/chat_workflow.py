"""Chat readiness, admission and generation use cases independent of HTTP."""

from collections.abc import Callable
from dataclasses import dataclass

from sqlalchemy.orm import Session

from app.config import settings
from app.schemas.chat import AI_MEMORIAL_NOTICE, ChatConfig, ChatMessageRequest, ChatMessageResponse
from app.services.ai.chat import create_chat_response
from app.services.ai.gateway import ChatGatewayFactory
from app.services.ai.persona import get_active_persona, require_persona
from app.services.ai.rate_limit import RateLimitExceeded, enforce_rate_limit
from app.services.errors import RateLimitedError, ServiceError, UnavailableError

STARTER_PROMPTS = [
    "What sports did Ken enjoy?",
    "What kind of friend was Ken?",
    "Where did Ken live and go to school?",
    "What’s a favorite memory someone shared about Ken?",
    "What made Ken laugh?",
    "How did Ken spend time with his friends?",
    "What little things remind people of Ken?",
    "What was Ken like as a classmate?",
    "What did Ken enjoy doing in his free time?",
    "What do people miss about Ken?",
    "Is there a story about Ken that makes someone smile?",
    "How do people describe Ken’s sense of humor?",
    "What places bring back memories of Ken?",
    "What did Ken love talking about?",
    "Has anyone shared a moment when Ken helped them?",
    "What do people remember about first meeting Ken?",
]
ANSWER_UNAVAILABLE = (
    "The memory guide couldn't reach the approved sources just now. Please try again later."
)


@dataclass(frozen=True)
class PreparedStreamReply:
    """Admission result containing no request-scoped session or ORM instance."""

    persona_id: str
    payload: ChatMessageRequest
    safety_identifier: str


def chat_config(db: Session) -> ChatConfig:
    """Describe readiness using the same configuration and active profile requirements."""
    active = get_active_persona(db)
    ready = bool(
        settings.ai_chat_enabled
        and settings.openai_api_key
        and settings.ai_safety_hmac_secret
        and active
    )
    return ChatConfig(
        enabled=ready,
        persona_version=active.version if active else None,
        notice_version=settings.ai_notice_version,
        notice=AI_MEMORIAL_NOTICE,
        starter_prompts=STARTER_PROMPTS,
    )


def _admit_chat(db: Session, payload: ChatMessageRequest, client_host: str) -> tuple[str, str]:
    """Check readiness and commit rate events before either answer delivery mode."""
    if not settings.ai_chat_enabled:
        raise UnavailableError("The memory guide is resting right now. Please visit the tribute wall.")
    active = get_active_persona(db)
    if not active or not settings.openai_api_key or not settings.ai_safety_hmac_secret:
        raise UnavailableError("The memory guide is not ready yet.")
    # The rate-limit commit expires ORM objects. Reading active.id afterwards
    # would open a second transaction for the lifetime of the response stream.
    persona_id = active.id
    try:
        safety_identifier = enforce_rate_limit(db, payload.session_id, client_host)
    except RateLimitExceeded as exc:
        raise RateLimitedError(
            "Let's pause here for a little while. The memory guide has reached its message limit."
        ) from exc
    return persona_id, safety_identifier


def answer_chat(
    db: Session, payload: ChatMessageRequest, client_host: str, gateway_factory: ChatGatewayFactory
) -> ChatMessageResponse:
    """Admit and generate a fully checked JSON answer; hide unexpected provider errors."""
    persona_id, identifier = _admit_chat(db, payload, client_host)
    try:
        persona = require_persona(db, persona_id)
        return create_chat_response(db, payload, persona, identifier, gateway_factory)
    except ServiceError:
        raise
    except Exception as exc:
        raise UnavailableError(ANSWER_UNAVAILABLE) from exc


def prepare_stream_reply(db: Session, payload: ChatMessageRequest, client_host: str) -> PreparedStreamReply:
    """Complete admission before HTTP streaming headers are sent."""
    persona_id, identifier = _admit_chat(db, payload, client_host)
    return PreparedStreamReply(persona_id, payload, identifier)


def complete_stream_reply(
    prepared: PreparedStreamReply, session_factory: Callable[[], Session], gateway_factory: ChatGatewayFactory
) -> ChatMessageResponse:
    """Generate inside a separate owned session, closing it before emitting deltas.

    The turn uses the version selected at admission, including if a newer
    version is activated before generation starts.
    """
    with session_factory() as db:
        persona = require_persona(db, prepared.persona_id)
        return create_chat_response(db, prepared.payload, persona, prepared.safety_identifier, gateway_factory)

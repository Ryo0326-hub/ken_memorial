"""Compose request sessions, stream sessions, and the lazy provider factory."""

from collections.abc import Callable
from functools import lru_cache
from typing import Annotated

from fastapi import Depends, Request
from sqlalchemy.orm import Session

from app.db import SessionLocal, get_db
from app.integrations.openai_gateway import OpenAIGateway
from app.services.ai.gateway import ChatGatewayFactory

DatabaseSession = Annotated[Session, Depends(get_db)]


def get_stream_session_factory() -> Callable[[], Session]:
    """Return a factory, not a request session, for long-lived stream generation."""
    return SessionLocal


StreamSessionFactory = Annotated[Callable[[], Session], Depends(get_stream_session_factory)]


@lru_cache(maxsize=1)
def _shared_gateway() -> OpenAIGateway:
    """Reuse the SDK connection pool per worker. No conversation data is cached."""
    return OpenAIGateway()


def get_ai_gateway_factory() -> ChatGatewayFactory:
    """Defer SDK construction until a use case needs the provider."""
    return _shared_gateway


AiGatewayFactory = Annotated[ChatGatewayFactory, Depends(get_ai_gateway_factory)]


def get_client_host(request: Request) -> str:
    """Use the ASGI address established by the server's trusted proxy policy."""
    return request.client.host if request.client else "unknown"


ClientNetwork = Annotated[str, Depends(get_client_host)]

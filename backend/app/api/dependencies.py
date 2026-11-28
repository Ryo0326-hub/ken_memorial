"""Compose request sessions, stream sessions, and the lazy provider factory."""

from collections.abc import Callable
from typing import Annotated

from fastapi import Depends
from sqlalchemy.orm import Session

from app.db import SessionLocal, get_db
from app.integrations.openai_gateway import OpenAIGateway
from app.services.ai.gateway import ChatGatewayFactory

DatabaseSession = Annotated[Session, Depends(get_db)]


def get_stream_session_factory() -> Callable[[], Session]:
    """Return a factory, not a request session, for long-lived stream generation."""
    return SessionLocal


StreamSessionFactory = Annotated[Callable[[], Session], Depends(get_stream_session_factory)]


def get_ai_gateway_factory() -> ChatGatewayFactory:
    """Defer SDK construction until a use case needs the provider."""
    return OpenAIGateway


AiGatewayFactory = Annotated[ChatGatewayFactory, Depends(get_ai_gateway_factory)]

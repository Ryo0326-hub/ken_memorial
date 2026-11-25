"""Wire request-scoped sessions and the independent stream-session factory."""

from collections.abc import Callable
from typing import Annotated

from fastapi import Depends
from sqlalchemy.orm import Session

from app.db import SessionLocal, get_db

DatabaseSession = Annotated[Session, Depends(get_db)]


def get_stream_session_factory() -> Callable[[], Session]:
    """Return a factory, not a request session, for long-lived stream generation."""
    return SessionLocal


StreamSessionFactory = Annotated[Callable[[], Session], Depends(get_stream_session_factory)]

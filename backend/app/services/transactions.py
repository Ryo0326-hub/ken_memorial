"""Commit or roll back all staged work in a service-owned transaction."""

from collections.abc import Iterator
from contextlib import contextmanager

from sqlalchemy.orm import Session


@contextmanager
def commit_on_success(db: Session) -> Iterator[None]:
    """Finish an implicitly started transaction, including on commit failure."""
    try:
        yield
        db.commit()
    except BaseException:
        db.rollback()
        raise

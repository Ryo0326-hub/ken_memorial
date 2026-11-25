"""Validate the explicit disposable test target before any database connection."""

from sqlalchemy.engine import URL, make_url


def test_database_url(raw: str | None) -> URL:
    """Refuse absent, remote, or non-test URLs; never fall back to DATABASE_URL."""
    if not raw:
        raise ValueError("Set TEST_DATABASE_URL to the disposable local test database")
    url = make_url(raw)
    if (
        url.drivername not in {"postgresql", "postgresql+psycopg"}
        or url.host not in {"localhost", "127.0.0.1", "::1"}
        or url.port != 55432
        or url.database != "ken_memorial_test"
        or url.username != "ken_test"
        or url.password != "ken_test"
        or url.query
    ):
        raise ValueError("Only the dedicated localhost:55432 ken_memorial_test target is allowed")
    return url.set(drivername="postgresql+psycopg")


# This helper is not a pytest test despite the descriptive function name.
test_database_url.__test__ = False

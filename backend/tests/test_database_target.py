import pytest

from tests.integration.database import test_database_url


@pytest.mark.parametrize("raw", [
    None,
    "postgresql://ken_test:ken_test@db.example.com:55432/ken_memorial_test",
    "postgresql://ken_test:ken_test@localhost:5432/ken_memorial_test",
    "postgresql://ken_test:ken_test@localhost:55432/production",
    "postgresql://postgres:ken_test@localhost:55432/ken_memorial_test",
    "postgresql://ken_test:ken_test@localhost:55432/ken_memorial_test?host=remote.example.com",
])
def test_integration_target_rejects_unsafe_or_implicit_database(raw):
    with pytest.raises(ValueError):
        test_database_url(raw)


def test_integration_target_accepts_only_explicit_disposable_database():
    url = test_database_url("postgresql://ken_test:ken_test@127.0.0.1:55432/ken_memorial_test")
    assert url.drivername == "postgresql+psycopg"
    assert url.host == "127.0.0.1"
    assert url.database == "ken_memorial_test"

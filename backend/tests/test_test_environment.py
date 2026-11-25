"""Guard against tests touching real services through ambient configuration."""

import socket
import os

import pytest
from pytest_socket import SocketBlockedError

from app.config import settings


def test_application_uses_disposable_database_and_no_provider_key():
    assert settings.database_url == "sqlite+pysqlite:///:memory:"
    assert settings.openai_api_key == ""
    assert settings.admin_email == "admin@example.test"


def test_offline_suite_blocks_network_sockets():
    with pytest.raises(SocketBlockedError):
        socket.socket(socket.AF_INET, socket.SOCK_STREAM)


def test_ambient_libpq_connection_overrides_are_removed():
    # PGHOSTADDR can override the resolved address despite an explicit URL host.
    assert not {name for name in os.environ if name.startswith("PG")}

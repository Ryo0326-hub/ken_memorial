"""Guard against tests touching real services through ambient configuration."""

import socket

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

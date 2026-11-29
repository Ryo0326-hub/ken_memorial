"""Versioned scrypt password hashes for the single administrator."""

from hashlib import scrypt
from hmac import compare_digest
from secrets import token_bytes

_SCHEME = "scrypt-v1"
_SALT_BYTES = 16
_DIGEST_BYTES = 32
MAX_PASSWORD_BYTES = 1024
DEMO_PASSWORDS = ("", "admin", "password", "change-me", "changeme", "test-password-only")


def _derive(raw: bytes, salt: bytes) -> bytes:
    # OWASP's 32 MiB scrypt profile. Keep the cost fixed by the version.
    return scrypt(raw, salt=salt, n=2**15, r=8, p=3, maxmem=64 * 1024**2, dklen=_DIGEST_BYTES)


def _parse(encoded: str) -> tuple[bytes, bytes] | None:
    scheme, *parts = encoded.split("$")
    if scheme != _SCHEME or len(parts) != 2:
        return None
    salt_hex, digest_hex = parts
    if len(salt_hex) != 2 * _SALT_BYTES or len(digest_hex) != 2 * _DIGEST_BYTES:
        return None
    try:
        salt = bytes.fromhex(salt_hex)
        digest = bytes.fromhex(digest_hex)
    except ValueError:
        return None
    if len(salt) != _SALT_BYTES or len(digest) != _DIGEST_BYTES:
        return None
    return salt, digest


def hash_password(password: str) -> str:
    """Generate a hash with a fresh random salt for use in server configuration."""
    raw = password.encode("utf-8")
    if len(raw) > MAX_PASSWORD_BYTES:
        raise ValueError("Password is too long")
    salt = token_bytes(_SALT_BYTES)
    return f"{_SCHEME}${salt.hex()}${_derive(raw, salt).hex()}"


def is_password_hash(value: str) -> bool:
    """Validate the encoded format before accepting it at startup."""
    return _parse(value) is not None


def verify_password(password: str, encoded: str) -> bool:
    """Verify an input against the fixed-cost digest and compare in constant time."""
    raw = password.encode("utf-8")
    parsed = _parse(encoded)
    if parsed is None or len(raw) > MAX_PASSWORD_BYTES:
        return False
    salt, expected = parsed
    return compare_digest(_derive(raw, salt), expected)

"""Admin credential verification and bearer-token checks."""

from datetime import datetime, timedelta, timezone
from hmac import compare_digest
from threading import BoundedSemaphore

import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.config import settings
from app.passwords import verify_password
from app.services.errors import UnavailableError

JWT_ALGORITHM = "HS256"
# Bound concurrent scrypt work independently of each client's allowance.
_password_slots = BoundedSemaphore(2)

security_scheme = HTTPBearer(auto_error=False)


def authenticate_admin(email: str, password: str) -> bool:
    """Verify credentials, with the same hashing path for unknown email addresses."""
    email_matches = compare_digest(email.encode(), settings.admin_email.encode())
    if settings.admin_password_hash:
        if not _password_slots.acquire(blocking=False):
            raise UnavailableError("Admin sign-in is busy. Please try again shortly.")
        try:
            password_matches = verify_password(password, settings.admin_password_hash)
        finally:
            _password_slots.release()
    else:
        password_matches = settings.app_env != "production" and compare_digest(
            password.encode(), settings.admin_password.encode()
        )
    return email_matches and password_matches


def create_access_token(subject: str, expires_in_hours: int = 12) -> str:
    payload = {
        "sub": subject,
        "role": "admin",
        "exp": datetime.now(timezone.utc) + timedelta(hours=expires_in_hours),
    }
    return jwt.encode(payload, settings.admin_jwt_secret, algorithm=JWT_ALGORITHM)


def decode_access_token(token: str) -> dict:
    try:
        return jwt.decode(
            token, settings.admin_jwt_secret, algorithms=[JWT_ALGORITHM],
            options={"require": ["exp", "sub"]},
        )
    except jwt.PyJWTError as exc:  # pragma: no cover - defensive branch
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired token",
        ) from exc


def require_admin(
    credentials: HTTPAuthorizationCredentials | None = Depends(security_scheme),
) -> dict:
    if not credentials or credentials.scheme.lower() != "bearer":
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Admin authentication required",
        )

    payload = decode_access_token(credentials.credentials)
    if payload.get("role") != "admin" or payload["sub"] != settings.admin_email:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Insufficient permissions",
        )

    return payload

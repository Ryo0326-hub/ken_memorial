"""Authenticate the administrator within the shared login allowance."""

from fastapi import APIRouter, HTTPException, status

from app.api.dependencies import ClientNetwork, DatabaseSession
from app.schemas.admin import AdminLoginRequest, AdminLoginResponse
from app.security import authenticate_admin, create_access_token
from app.services.abuse_control import admit_login_attempt

router = APIRouter(tags=["admin-auth"])


@router.post("/login", response_model=AdminLoginResponse)
def admin_login(payload: AdminLoginRequest, db: DatabaseSession, client_host: ClientNetwork) -> AdminLoginResponse:
    admit_login_attempt(db, client_host)
    if not authenticate_admin(payload.email, payload.password):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid credentials")

    return AdminLoginResponse(access_token=create_access_token(payload.email))

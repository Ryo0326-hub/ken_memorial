"""Translate expected application failures into the existing HTTP detail contract."""

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse

from app.services.errors import (
    BadRequestError,
    ConflictError,
    NotFoundError,
    RateLimitedError,
    ServiceError,
    UnavailableError,
)

STATUS_CODES: dict[type[ServiceError], int] = {
    BadRequestError: 400,
    NotFoundError: 404,
    ConflictError: 409,
    RateLimitedError: 429,
    UnavailableError: 503,
}


def register_service_error_handlers(app: FastAPI) -> None:
    """Install one mapping for both existing API prefixes."""
    @app.exception_handler(ServiceError)
    async def service_error_handler(_request: Request, exc: ServiceError) -> JSONResponse:
        code = STATUS_CODES.get(type(exc), 500)
        return JSONResponse(
            status_code=code,
            content={"detail": str(exc) if code != 500 else "Internal server error"},
        )

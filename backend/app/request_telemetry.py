"""Record request outcomes using generated IDs and static route metadata."""

import json
import logging
from time import perf_counter_ns
from uuid import uuid4

from starlette.responses import JSONResponse
from starlette.types import ASGIApp, Message, Receive, Scope, Send

logger = logging.getLogger("kenmemory.requests")
_REQUEST_ID = b"x-request-id"
_API_PREFIXES = ("/api/v1/admin", "/api/admin", "/api/v1", "/api")
_METHODS = frozenset({"GET", "HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"})
_ERROR_CODES = {
    400: "bad_request",
    401: "authentication_failed",
    403: "forbidden",
    404: "not_found",
    405: "method_not_allowed",
    409: "conflict",
    413: "payload_too_large",
    422: "validation_error",
    429: "rate_limited",
    500: "internal_error",
    503: "service_unavailable",
}


def configure_request_logging() -> None:
    """Emit one JSON record per request without an inherited message formatter."""
    if not logger.handlers:
        logger.addHandler(logging.StreamHandler())
    logger.setLevel(logging.INFO)
    logger.propagate = False


def _error_code(status: int | None) -> str | None:
    if status is None:
        return "response_not_started"
    if status < 400:
        return None
    return _ERROR_CODES.get(status, "server_error" if status >= 500 else "client_error")


def note_stream_failure(scope: Scope) -> None:
    """Record a failed streaming outcome without storing its error details."""
    scope.setdefault("state", {})["stream_failed"] = True


def _route_template(scope: Scope) -> str:
    template = getattr(scope.get("route"), "path", None)
    if not template:
        return "unmatched"
    if template.startswith("/api/"):
        return template
    # FastAPI may expose the router-local template. Recover only one of
    # the application's fixed prefixes and never emit a request path.
    path = scope["path"]
    mount = scope.get("root_path", "").rstrip("/")
    if mount and path.startswith(f"{mount}/"):
        path = path[len(mount):]
    prefix = next((item for item in _API_PREFIXES if path.startswith(f"{item}/")), "")
    return f"{prefix}{template}"


class RequestTelemetryMiddleware:
    """Observe ASGI responses without reading request bodies or buffering streams."""

    def __init__(self, app: ASGIApp) -> None:
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return

        request_id = str(uuid4())
        scope.setdefault("state", {})["request_id"] = request_id
        started_at = perf_counter_ns()
        status = None
        failed = False

        async def observe(message: Message) -> None:
            nonlocal status
            if message["type"] == "http.response.start":
                status = message["status"]
                headers = [
                    (name, value) for name, value in message.get("headers", [])
                    if name.lower() != _REQUEST_ID
                ]
                headers.append((_REQUEST_ID, request_id.encode("ascii")))
                message = {**message, "headers": headers}
            await send(message)

        try:
            await self.app(scope, receive, observe)
        except Exception:
            failed = True
            if status is not None:
                # A started response keeps its status. End the transport
                # with a generic diagnostic that omits the original exception.
                raise RuntimeError("HTTP response interrupted") from None
            response = JSONResponse({"detail": "Internal server error"}, status_code=500)
            await response(scope, receive, observe)
        finally:
            method = scope.get("method")
            error_code = _error_code(status)
            if failed:
                error_code = "internal_error"
            elif scope["state"].get("stream_failed"):
                error_code = "stream_failed"
            record = {
                "event": "http_request",
                "request_id": request_id,
                "method": method if method in _METHODS else "other",
                "route": _route_template(scope),
                "status": status,
                "duration_ms": round((perf_counter_ns() - started_at) / 1_000_000, 2),
                "error_code": error_code,
            }
            logger.info(json.dumps(record, separators=(",", ":")))

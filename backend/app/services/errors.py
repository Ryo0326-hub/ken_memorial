"""Expected application failures, independent of HTTP and SQLAlchemy."""


class ServiceError(Exception):
    """A service rejected an operation with a safe, consumer-visible message."""


class NotFoundError(ServiceError):
    """The requested record is unavailable."""


class BadRequestError(ServiceError):
    """A request violates an application input rule."""


class ConflictError(ServiceError):
    """The current record state does not allow the operation."""


class UnavailableError(ServiceError):
    """The application cannot safely complete a request now."""


class RateLimitedError(ServiceError):
    """A request exceeds a configured rate allowance."""

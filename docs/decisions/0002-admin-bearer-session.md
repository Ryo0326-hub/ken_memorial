# ADR 0002 — Retain the admin bearer session

Status is accepted for the refactoring scope. Recorded November 29, 2026.

The existing React administration flow stores a bearer token in local storage. FastAPI authenticates protected routes using a signed token with an expiration, the configured administrator subject and the admin role. Phase 5 adds hash-only production password verification, login throttling and mandatory signing configuration.

Retain this contract for the current release. Admin login and its existing consumers can upgrade together without moving session state across the frontend and API origins. Same-origin scripts can access tokens in local storage. The frontend should continue to avoid unsafe script injection and minimize dependencies with access to that origin.

An HttpOnly cookie or server-managed session would change login, cross-origin credential delivery, CSRF handling and logout behavior. Evaluate those together as a separate authentication change. Use the [Phase 5 recovery procedure](../refactoring/PHASE5.md#rollout-and-recovery) during rollout.

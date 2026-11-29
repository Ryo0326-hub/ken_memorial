# Phase 5 verification

| Check | Result |
| --- | --- |
| Startup and admin recovery | Production config rejects default or malformed credentials. A synthetic password-hash transition signs in through both real auth wiring and the protected read path. |
| HTTP limits | Tests cover failed login attempts, alias sharing, window resets, ignoring untrusted forwarding headers and separate submission allowances. |
| Request telemetry | HTTP tests cover route templates, generated IDs, credential and content redaction, and safe 500 responses with CORS. Existing checked chat stream tests pass. |
| Backend | 171 tests pass. OpenAPI matches the Phase 3 baseline exactly. Migration `0010` generates SQL with a percent-encoded synthetic DSN. |
| Frontend | Clean npm lockfile install, 83 tests and the production build pass. |
| PostgreSQL | Eight tests collect, including isolated migration and vector checks and the two new concurrent allowance cases. Docker socket access and native PostgreSQL shared-memory initialization are restricted in this session. |
| Browser | The preview server starts. Chromium fails at Mach port registration before the four browser tests execute. |
| Images | Docker socket access blocks local image builds. The CI job builds and checks both images. |

## Decisions

- Ruling: Default to production, require a hashed password there, and preserve the bearer-token API. Rollout requires prepared secrets and a preview login. A local environment opts in explicitly.
- Ruling: Reuse the rate-event table with distinct scoped digest keys. An alias shares its operation's allowance and the API delegates trusted address resolution to Uvicorn.
- Ruling: Emit only allowlisted request metadata. Use request IDs and a safe code for unexpected failures. Configure ingress logs separately.
- Ruling: Use the verified CPython and Node versions in Docker and CI. Version pins cover Python dependencies and the registry supplies matching distribution archives.

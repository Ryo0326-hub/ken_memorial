# Phase 3: backend boundaries and data service layer

Date: 2026-11-25. Implements RF-06 and the backend portion of RF-12, building on Phase 2 fb08d7b. The existing modular monolith now separates HTTP transport, service workflows and database access. There is no deployment split, schema change, migration change or new dependency.

## Architecture

~~~mermaid
flowchart TD
  R["FastAPI routes"] --> S["Application services"]
  S --> P["Focused repositories"]
  S --> G["Existing AI gateway"]
  P --> O["SQLAlchemy models"]
  O --> D["PostgreSQL / pgvector"]
~~~

[Backend PlantUML source](diagrams/phase3-backend.puml) and [checked stream sequence](diagrams/phase3-chat-sequence.puml).

| Module | Responsibility |
| --- | --- |
| app/api/routes | Request/response schemas, HTTP auth dependencies, service delegation, transport-specific status/headers. |
| app/api/dependencies.py | Request session dependency and separately owned stream session factory. |
| app/api/errors.py | Typed expected service failures mapped to the existing detail/status contract for both prefixes. |
| app/api/streaming.py | Wire framing of completed checked answers (status, word deltas, final or safe error). |
| app/services/tributes.py, moderation.py | Pending/default consent rules, moderation patches and transitions, index synchronization orchestration. |
| app/services/ai/chat_workflow.py, chat.py | Shared readiness/rate admission, separate stream generation lifetime, existing moderation/grounding/output validation. |
| app/services/ai/{memory,governance,persona,feedback,rate_limit}.py | Feature policy, record changes, transaction ownership, feedback consent and profile versioning. |
| app/repositories/tributes.py | Public wall filters/order/image projection, admin queue, record lookup and staging. |
| app/repositories/memories.py | Chunk staging/deletion, pgvector-ranked eligible candidates and SQLite fallback. |
| app/repositories/personas.py | Version lookup, active profile queries, archival/staging. |
| app/repositories/chat.py | Generation provenance and feedback records. |
| app/repositories/rate_limits.py | Hashed event windows, staging and expiry deletion. |
| app/media.py | Pure stored-image data URL decoding. |
| scripts/import_persona.py | CLI input parsing; service owns draft import and optional activation. |

Route modules decreased from 564 to 264 lines. Routes use an injected session handle only to delegate to services; they have no direct ORM models, SQLAlchemy imports, queries, mutations or commits. Services retain function-level domain contracts and caller-owned sessions. Repository classes expose named reads/staged writes, never commit or roll back. The automated architecture check enforces import direction and common direct persistence/transaction calls; it is a maintainability test, not a security sandbox.

## Compatibility and transaction ownership

- Both API prefixes, submission aliases and all OpenAPI paths/schemas/status declarations remain unchanged. Public reads explicitly construct PublicTribute at the HTTP boundary. Admin/receipt DTOs retain their established broader fields, and the image-light query is preserved.
- Preserve existing moderation/indexing commit sequence, including approval handoff, consent/visibility eligibility, ranking and chunk idempotency. Repositories stage changes on the same Session; services decide when to commit or roll back. The rollback test covers multiple repositories sharing one transaction.
- Chat admission happens before streaming headers (disabled/not-ready/rate errors remain normal JSON HTTP errors). The prepared stream contains profile identity, payload and safety identifier, not a request-bound ORM instance or session. A distinct injected factory opens/closes the generation session before checked text is emitted. Unexpected failures preserve the safe public error contract.
- Profile creation, archive/activation/rollback, draft-only edit rules, feedback opt-in and administrative review retain existing behavior. The private importer delegates its reuse/placeholder/new-draft logic; only synthetic fixtures were used.
- Named submissions are now validated by the service rather than duplicated route logic; HTTP 400/status detail is unchanged. Explicit response DTO construction makes annotations truthful without changing public JSON. Read-only code and API errors do not require a separate transaction abstraction.

**Important scope boundary:** Phase 4 still owns RF-07/RF-08 transaction changes, including rejected-command atomicity, index revision/concurrency and provider dependency composition. This extraction does not claim those fixes. Existing permission and complete-output rules have not been relaxed.

## Verification

| Check | Result |
| --- | --- |
| Offline backend tests | 121 passed, 2 PostgreSQL tests deselected |
| Architecture guard | Four layer checks and three guard regression cases pass |
| OpenAPI before/after | Exact equality (canonical sorted JSON SHA256: 33603e1c1d7948affb6a762bf6e850059fd921d010c74c4de7ecf1a21ffc9052) |
| Frontend suite/build | 83 passed; TypeScript, production and baseline builds, browser-config type-check passed |
| PostgreSQL integration / browser / hosted CI | Existing environment gates open; no live-service execution |

The eight initial characterization cases passed on Phase 2 before extraction. They cover both prefixes, profile lifecycle, memory indexing, checked chat and NDJSON/feedback plus safe stream failure and rate admission. Further tests cover safe JSON failure, missing-record/patch conflicts, stream session closure, repository rollback and profile import reuse. The independent review found a broad conflict-error translation and gaps in nested/typed boundary detection; these were reproduced by failing tests and corrected. All four expected patch-rule messages remain 409, while unexpected persistence failure returns a generic 500. The baseline test fixtures prohibit network sockets and live-provider construction.

## Handoff

The original checkout is cloud-evicted. Phase 3 uses recovered history based on fb08d7b and will be saved as .worktrees/phase3. The incremental phase3.patch is relative to Phase 2; phase0-phase3.patch combines the implementation phases relative to recovered baseline af2eeda. Both must be reconciled against restored original source before adoption. Previous phase snapshots are retained.

Next: Phase 4 — transaction integrity, governance and provider composition. Real PostgreSQL concurrency evidence requires a permitted disposable database runtime. The local Docker and browser gates remain blocked by the current execution environment; the [Phase 0 runbook](PHASE0.md) documents the dedicated test stack and browser commands. Restoring the original cloud-only project files and enabling these local capabilities (or executing those gates in the user's normal terminal) will allow full verification. No production credentials are necessary. No production database, profile, migration, deployment, or paid provider call was touched.

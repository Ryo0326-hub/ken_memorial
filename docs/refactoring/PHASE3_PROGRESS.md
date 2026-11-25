# Execution ledger — docs/superpowers/plans/2026-11-25-phase3.md

Base: Phase 2 fb08d7b. Original checkout still cloud-evicted. Work isolated on recovered refactor/phase3; no live database, provider, migration, or deployment actions.

## Decisions

- Ruling: introduce five session-bound repository classes and keep existing function-style service domain operations — concrete SQL boundaries without unnecessary inheritance or duplicate domain records — cost if wrong: services still receive SQLAlchemy Session for transaction control; Phase 4 can refine transaction composition on these interfaces.
- Ruling: preserve existing query filters, ordering and projection semantics and original commit sequence — Phase 3 is the structural step, RF-07/RF-08 are the next phase — cost if wrong: known legacy transaction/concurrency gaps remain open; do not claim atomicity or race fixes from moving code.
- Ruling: use explicit Pydantic DTO construction at the API boundary, and move named-submission validation into the service — preserve HTTP behavior, make types truthful and allowlist public data — cost if wrong: internal direct Python route callers now receive the declared DTO; characterization test updated to validate the actual public schema rather than the broader admin schema.
- Ruling: use typed expected errors and central HTTP translation, keep request validation and auth in adapters — safe status/detail contract — cost if wrong: an unexpected ValueError is a generic internal error rather than misclassified as a user conflict.
- Ruling: share chat admission and pass only an immutable admission context plus a stream-session factory to generation — no request session crosses the stream lifespan — cost if wrong: profile-vs-request revision concurrency is still explicitly unchanged until Phase 4, but admission and stream cleanup are covered.
- Ruling: move private CLI persistence into persona service while retaining matching/placeholder/create/activation behavior — cost if wrong: old import rules remain as before until a later product decision. No real private profile import was executed.
- Ruling: do not introduce new dependencies or schema changes; the existing provider gateway and live concurrency work are next phase — cost if wrong: no claim of resolved provider composition, atomic memory synchronization or real PostgreSQL behavior.
- Ruling: preserve isolated snapshots and verified incremental/cumulative patches because original source remains cloud-only — cost if wrong: original working changes require deliberate reconciliation before applying.

## Tasks and evidence

1. Existing workflow characterization: 8 new tests passed on Phase 2 across both prefixes; captured canonical OpenAPI document. Four architecture boundary checks RED against original direct query and commit paths.
2. Repository extraction: five concrete repositories; SQL only in those classes (models/migrations unchanged). Services own commits. Added rollback test proving multiple staged repository operations share one caller transaction.
3. Moderation/profile/feedback/governance and CLI: moved orchestration from routes/scripts, typed errors, explicit DTO serialization. Both prefixes and existing return codes/headers proven by contract tests.
4. Chat: shared readiness/admission, stream session dependency and checked framing, safe JSON/stream failure and rate-limit tests. Synthetic independent stream sessions close on success/failure; rejected admission opens none. No network calls.
5. Whole-branch review and verification: 121 backend tests pass; 2 PostgreSQL tests deselected. Frontend 83 tests, production/baseline builds and browser config TypeScript check pass. OpenAPI exact canonical equality, SHA256 33603e1c1d7948affb6a762bf6e850059fd921d010c74c4de7ecf1a21ffc9052. Previous browser/PG/hosted CI limitations remain because environment has not granted the required local service capabilities.

## Final review and fix pass

Independent review of fb08d7b..9bd6103: ready with fixes, no critical findings. Reviewer confirmed filters/order, pgvector statement parity, public DTO, feedback opt-in, profile import, service commits and stream ownership.

- Important: broad ValueError-to-409 conversion included unexpected persistence errors. Synthetic staged persistence failure RED (409), typed conflict at explicit rule sites, removed broad catch; GREEN (generic 500). All four rule messages remain exact 409s.
- Important: architecture guard omitted nested modules, annotated session handles and relative DB imports. Failing regression fixtures reproduced and corrected; recursive discovery and annotation/alias tracking pass. Legitimate HTTP response status assignment permitted.
- Minor: stream sequence diagram staged/committed on rejected admission. Corrected accepted branch; recorded final frontend results.
- Reviewer declined real PostgreSQL/browser/CI/provider/deployment behavior, RF-07/RF-08 concurrency/composition, and actual original source reconciliation. These remain future gates/tasks; no implied success from offline evidence.

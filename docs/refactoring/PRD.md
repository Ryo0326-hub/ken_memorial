# Ken Memorial — Refactoring PRD

**Status:** Phases 0–6 implemented locally. Integration and release verification remain open.
**Prepared:** November 13, 2026 (America/Toronto)  
**Product owner / engineer:** Ryo Kitano  
**Repository baseline:** `8a619ae` — `Refine tribute wall filter on mobile`  
**Purpose:** Apply the engineering practices discussed with Keith to Ken Memorial. This is a separate project from NASAM; Keith's review or approval is not presumed.

## 1. Outcome

Make the existing memorial application understandable, testable, and safe to change while preserving its public appearance, tribute data, moderation rules, and governed AI experience. A new engineer should be able to trace a request from a React screen through an API route and application service to persistence without reading unrelated screens or infrastructure code.

This is an incremental refactor, not a rewrite. Keep React/TypeScript/Vite, FastAPI/Python, SQLAlchemy/Alembic, PostgreSQL/pgvector, and the existing AI provider integration. Use classes where they encapsulate dependencies or state; keep simple transformations as functions.

### Deliverables in this planning change

- [Evidence-based cleanup backlog](CODEBASE_AUDIT.md), with locations, priorities, and verification requirements.
- [Current and proposed architecture](ARCHITECTURE.md), including editable PlantUML diagrams and a transaction sequence.
- [Coding and documentation guidelines](CODING_GUIDELINES.md).
- This PRD: requirements, preserved behavior, rollout phases, and acceptance criteria.

These documents define the work to execute later. They do not claim that the cleanup, security changes, or full test plan is already implemented.

## 2. Why refactor

The code already has useful foundations: a separate API backend, Pydantic schemas, SQLAlchemy models, Alembic history, focused AI modules, public response schemas, fake AI gateways in tests, and Docker Compose.

The main problems are uneven boundaries and verification gaps:

- `frontend/src/App.tsx` has 1,691 lines spanning routing, storage, networking, rendering, and moderation.
- `KenChatPage.tsx` combines stream parsing, cancellation, persistence, feedback, and UI in 571 lines.
- Three frontend files separately implement API URL/error handling; two implement admin fetch behavior.
- `admin_ai.py` and `chat.py` contain persistence operations. AI inclusion can commit changes before rejecting an ineligible request.
- Database commits are scattered across tribute, memory, persona, rate-limit, and chat functions.
- Frontend and backend disagree about `memory_recollection` and public versus admin tribute shapes.
- There is no tracked frontend test runner, lint/format gate, or GitHub Actions workflow. Existing backend tests largely use SQLite and do not prove PostgreSQL migration/vector behavior.
- Documentation describes older deployment plans and features that no longer match the source.

File length is evidence of review difficulty, not proof of poor code by itself. The audit explains the concrete responsibilities and risks in each case.

## 3. Users and success

| User | Required outcome |
| --- | --- |
| Visitor | Existing wall, filters, images, forms, navigation, and chat remain usable. |
| Contributor | Identity, publication, and AI consent choices retain their meaning. |
| Administrator | Moderation and AI governance remain authenticated, predictable, and auditable. |
| Ryo / future maintainer | Each feature has a clear home, documented contracts, and useful automated checks. |
| Reviewer | Each PR has one explainable purpose, a linked requirement, tests, and rollback instructions. |

### Definition of success

1. `App.tsx` only composes navigation, layout, session context, and pages; no tribute CRUD or stream parsing remains there.
2. Network transport and API error decoding have one implementation. Feature API modules own endpoint-specific payloads.
3. API route modules perform HTTP adaptation and authorization, with no ORM queries, commits, or domain state mutations.
4. Each write workflow has a documented transaction owner. Repositories query/flush but do not independently commit.
5. Every externally consumed function/class and every nontrivial hook/service has meaningful docstrings or JSDoc; critical invariants have nearby comments.
6. CI verifies frontend types/build/lint/tests, backend lint/tests, and PostgreSQL migrations plus selected database integration tests.
7. Critical behavior below is covered by tests, including negative cases. A passing SQLite suite alone is insufficient.
8. No unexpected UI, API, data, privacy, or AI-governance changes are introduced under the label “refactoring.”

Review triggers, not mechanical gates: discuss files over approximately 300 lines or functions over approximately 60 lines. Do not split coherent code simply to satisfy a number. Avoid a global coverage percentage that rewards low-value tests; require coverage of the listed contracts and failure paths.

## 4. Scope and constraints

### In scope

- Characterization tests before structural changes; explicit regression tests before bug fixes.
- Frontend feature boundaries, shared API transport, typed DTOs, hooks, storage wrappers, and stylesheet organization.
- Backend service/repository separation, dependency injection, transaction ownership, typed failures, and observability.
- Configuration validation, admin-auth hardening, and abuse-control design/implementation as separate behavior-changing PRs.
- Reproducible local setup, dependency locking, CI, diagram generation, and maintained contributor documentation.
- Removal of demonstrably unused code only after checking references, current product intent, and compatibility needs.

### Out of scope

- New memorial features, redesign, new public accounts, reactivating the memory-paper editor, or changing AI persona/product policy.
- A framework rewrite, microservices, Kubernetes, AWS migration, a generic repository framework, or an event bus.
- Replacing PostgreSQL with SQLite. SQLite remains suitable for fast isolated tests, not pgvector production parity.
- Moving image storage to an object store unless a later measurement and migration proposal justify it.
- Live model evaluations, production database access, deployments, or changes to the approved Ken Profile in this planning change.
- Blanket comments on every line. Ryo selected purposeful documentation during this audit.

### Assumptions and choices

The proposed architecture and priorities are engineering recommendations for review. The current stack and visual design are retained. No promise is made about Keith's personal approval. The 20-hour NASAM commitment is not assumed to be available for this project; work is sequenced by dependency rather than calendar dates.

## 5. Behavior that must survive

| Contract | Required regression evidence |
| --- | --- |
| Public wall | Only approved, public tributes; anonymous author labels; current filters, featured ordering, dates, and pagination semantics. |
| Public wall/detail payloads | No submitted private name, moderation notes, AI review text, or internal metadata appears in public read HTTP JSON. Test through FastAPI response serialization. Submission receipts currently return the broader Tribute schema to the submitting caller; this existing discrepancy is characterized in Phase 0 and requires a separate response-contract decision before narrowing. |
| Images | Supported formats and 3 MB limit remain; `include_images=false` avoids embedded image payloads; hidden/private images are denied by the origin endpoint. Document existing cache revocation behavior separately. |
| Submissions | Server validation, pending-by-default moderation, current styling, and separate unchecked AI consent remain. |
| Admin actions | Login, expiry, denied access, edit, approve/reject/hide/unhide, pin/unpin, and explicit null-field updates remain consistent. |
| Compatibility | Both `/api` and `/api/v1` route families and both submission aliases remain until an explicit migration/deprecation decision. |
| Tribute types | Preserve current rendering during extraction. Correct DTO modeling separately; do not infer permission to restore a retired UI from retained backend models. |
| AI eligibility | Only appropriately approved, public, consented, included, sanitized sources are retrievable; exclusion and withdrawal continue to block retrieval. |
| Profile governance | Version creation, draft-only edits, activation, rollback, and allowlisted profile evidence remain. No profile content changes in a refactor. |
| Chat | Disclosure/version keys, session-only history, start-over, cancel, retry, reduced motion, source cards, grounding labels, reporting, and disabled states remain. |
| AI output | Retain input/output moderation, source-ID allowlisting, third-person guidance, anti-impersonation checks, structured output, and `store=false`. |
| Streaming | Keep NDJSON `status`, `delta`, `final`, and `error` records. Release answer text only after the complete answer passes checks. |
| Retention | Routine transcripts are not newly stored. Attaching an exchange to a report remains an explicit opt-in. |

Existing automatic handoff from public approval to AI indexing for opted-in tributes is policy-sensitive. Characterize and preserve it initially; tightening human-review policy requires a separate product decision.

## 6. Requirements and acceptance criteria

| ID | Requirement | Acceptance evidence |
| --- | --- | --- |
| RF-01 | Establish a repeatable, isolated baseline. | Document exact runtimes/commands; tests use disposable data and fake AI; record pre-existing failures distinctly. |
| RF-02 | Separate frontend screens and feature logic. | Focused page/components/hooks; route, form, modal, and moderation tests pass; no page networking in the app shell. |
| RF-03 | Centralize frontend transport. | One API base resolver and error decoder; preserve `AbortSignal`; handle JSON validation errors, non-JSON errors, 401/403, and NDJSON without attempting JSON decoding of a stream. |
| RF-04 | Make API contracts explicit. | Separate `PublicTributeDto` and `AdminTributeDto`; wire types represent server enums; legacy mappings occur once in named adapters; compatibility tests cover both route prefixes. |
| RF-05 | Extract chat state and stream decoding. | Tests cover split UTF-8 characters/records, grouped records, malformed data, missing `final`, cancellation, and old requests finishing after start-over. |
| RF-06 | Enforce backend boundaries. | Route modules delegate to services; repositories contain persistence queries; an automated import/AST boundary check rejects SQL/commit operations in routes. |
| RF-07 | Make database changes atomic and failures explicit. | Ineligible AI inclusion returns 409 without persisted changes or embeddings; failed DB work rolls back; provider failure cannot leave stale chunks eligible. |
| RF-08 | Preserve AI controls through dependency injection. | Fake gateway tests exercise success, timeout/provider failure, moderation rejection, source filtering, and exclusion; provider objects are constructed at a composition boundary. |
| RF-09 | Validate configuration and harden admin access. | Production rejects placeholder credentials/signing secrets; hashed-password verification and login/submission throttling have tests; session-storage/cookie changes use a separate migration decision. |
| RF-10 | Add useful, private operational evidence. | Structured request IDs, route templates, status, duration, and safe error codes; tests show credentials, prompts, tribute text, submitted names, and raw IPs are absent from application logs. |
| RF-11 | Make builds and DB verification reproducible. | Locked backend dependency resolution, `npm ci`, documented runtime versions, CI checks, and disposable PostgreSQL/pgvector migration/retrieval tests. |
| RF-12 | Document the maintained architecture and code. | Updated diagrams, module ownership, service contracts, ADRs, local setup, and reviewed meaningful docstrings/JSDoc in every changed module. |
| RF-13 | Measure before optimizing. | Capture bundle bytes, representative API bytes/query counts, and repeatable staging timings; any claimed improvement includes a before/after comparison under identical conditions. |

RF-09 deliberately changes behavior and must be reviewed separately from file moves. Source defaults are unsafe if deployed unchanged; production configuration was not inspected, so this PRD does not claim that production currently uses them.

## 7. Architecture decision

Use a **modular monolith**: one frontend and one backend, with feature ownership and explicit internal layers. See [architecture](ARCHITECTURE.md) for current versus target diagrams and folder responsibilities.

| Approach considered | Benefit | Cost / decision |
| --- | --- | --- |
| File splitting only | Fast and minimizes immediate code movement. | Leaves query ownership, transactions, API drift, and missing verification unresolved. Useful as a step, insufficient as the full outcome. |
| Incremental modular monolith | Reuses the stack and existing services; makes boundaries enforceable; supports small PRs. | Requires disciplined characterization and some dependency injection. **Recommended.** |
| Rewrite or microservices | Could impose a fresh structure. | Introduces unnecessary distributed operations, migration risk, and duplicate implementation for this application's scale. Rejected for this scope. |

### Database and external-call rule

One service owns each logical DB transaction; repositories never hide commits. An external embedding call cannot be included in a PostgreSQL atomic commit. Therefore use a short transaction that atomically locks/validates current state and records an accepted pending operation, an external call, and a second short transaction that rechecks permission and revision before swapping chunks. Permission to finish an accepted pending indexing operation is distinct from permission to retrieve included chunks; the current retrieval predicate cannot be reused unchanged. If consent/publication state or revision changes during the call, discard the result. The proposed sequence is documented in the architecture guide; exact locking/revision mechanics belong in that phase's implementation plan.

## 8. Delivery roadmap

Each row becomes a small implementation plan, then one or more reviewable PRs. This is a delivery roadmap, not a fully specified `executing-plans` task file.

| Phase | Work and dependency | Exit gate | Rollback |
| --- | --- | --- | --- |
| 0 — Baseline and decisions | Reproduce backend tests; add frontend test harness and PostgreSQL test service; capture route contracts and UI baselines; settle the type-mapping intent. | Existing baseline recorded; critical tests run offline; fresh setup works. | Tooling/docs-only revert. |
| 1 — Transport and types | RF-03/RF-04; use Phase 0 tests. | Error/auth/abort semantics preserved; public/admin types accurate; no UI restoration. | Revert transport PR; endpoints unchanged. |
| 2 — Frontend modules | RF-02/RF-05; extract screens and hooks incrementally after transport. Split CSS in a separate change. | Navigation/forms/admin/chat tests pass; visual comparison on desktop/mobile and reduced-motion mode. | Revert each extraction independently. |
| 3 — Backend boundaries | RF-06; move queries behind focused repositories and use cases. Keep behavior stable first. | No direct route persistence; integration tests retain status/response contracts. | Revert structural PR; no schema change required for extraction. |
| 4 — Transactions and governance | RF-07/RF-08; build on service boundaries. Fix rejected-request side effects, indexing races, and persona/rate-limit concurrency. | Failure injection and PostgreSQL concurrency tests pass; retry/idempotency rules documented. | Additive migrations only where required; revert code with compatible schema. |
| 5 — Hardening and operations | RF-09/RF-10/RF-11; production-secret validation and auth safeguards may move earlier once isolated tests exist. | Auth transition rehearsed without lockout; safe logs verified; CI and local containers reproducible. | Preserve a tested admin recovery path; do not restore unsafe production defaults as a rollback. |
| 6 — Measured cleanup and handover | RF-12/RF-13; remove confirmed obsolete code, update docs, benchmark selected bottlenecks. | Full regression checks, diagrams, reviewer walkthrough, and per-change performance evidence. | Revert optional optimization independently. |

Do not postpone a confirmed production security issue merely to follow phase order. Verify deployment facts first; no live-state changes are part of this audit.

## 9. Testing and change process

1. Write a short change brief per coherent PR: linked RF/audit IDs, intended behavior, files, risks, tests, and rollback. A small refactor does not need a duplicate full PRD for every prompt.
2. Capture existing correct behavior before moving it. Characterization tests may pass immediately; do not manufacture a failure to prove a file move.
3. For a defect or new behavior, write a failing regression test, observe it fail for the intended reason, implement the correction, and run the relevant suite.
4. Keep formatting, moving, behavior fixes, and performance changes separable where practical.
5. Use isolated branches/worktrees for implementation; keep secrets and real memorial data out of fixtures.
6. Review every generated change. Ryo should be able to explain the dependency direction, transaction owner, failure behavior, and test assertions.
7. Complete a branch review before merge. Publish or deploy only as a separately requested release step.

### Planned checks

- Frontend: TypeScript build, ESLint/format checks, Vitest + Testing Library, and selected Playwright flows using fake API responses or a disposable backend.
- Backend: pytest, Ruff, service-level tests with injected gateways, HTTP authorization/serialization tests, and database transaction tests.
- PostgreSQL: fresh Alembic upgrade, upgrade from a representative previous revision using synthetic fixtures, pgvector query ordering, uniqueness constraints, and concurrent workflow checks.
- UI: desktop/mobile wall, form, modal keyboard/focus behavior, admin edits, chat disclosure, cancel/retry/start-over, and reduced motion.
- AI: keep existing fake-provider evaluation fixtures; add no paid/live calls to ordinary CI.
- Performance: initial measured frontend build is 208.09 kB JS / 65.07 kB gzip and 52.16 kB CSS / 12.67 kB gzip. During structural work, investigate an increase greater than 10% under the same build environment. This is a review trigger, not a claimed runtime speed improvement.

## 10. Non-negotiables

- No lost or rewritten tribute/profile content as a side effect of cleanup.
- Public HTTP schemas remain allowlists; private fields cannot leak through a broad internal DTO.
- No frontend database/provider keys or direct database calls.
- No weakening moderation, consent, source filtering, or post-generation validation for apparent speed.
- No migrations against production during development. Never edit an already applied migration to make local tests pass.
- No raw user content, authentication material, or unfiltered provider exception text in logs.
- No inheritance hierarchy or abstraction added without a concrete responsibility and consumer.
- No “optimized” claim based solely on shorter code or a successful build.
- No hiding failing checks or claiming tests passed when the environment prevented execution.

## 11. Risks and decisions to resolve in the relevant phase

| Risk / decision | Current default | Resolution gate |
| --- | --- | --- |
| Legacy memory-recollection records | Preserve today's rendering; model the wire type truthfully. | Ryo confirms whether mapping to `message` was intentional before any visible change. |
| Current deployment differs from old docs | Code suggests Vercel frontend and README mentions Render/Supabase. | Verify actual deployment configuration when operational work begins; do not infer it from old Neon/AWS instructions. |
| Admin token storage | Preserve current bearer-token contract during extraction. | Separate ADR chooses hardened bearer flow or HttpOnly cookie flow, including CORS/CSRF and login migration. |
| Indexing and approval coupling | Preserve the documented current handoff initially. | Any stricter AI review gate is an explicit product change. |
| Concurrent edits and indexing | Introduce a tested revision/locking mechanism in Phase 4. | Detailed design must cover consent withdrawal, hide, exclude, reindex, and edit during an embedding call. |
| Image revocation and caching | Current origin filters and one-hour public cache behavior are characterized. | Decide revocation SLA before altering cache headers/storage. |
| Scope growth | Limit each PR to a documented result. | New features and infrastructure migrations get their own proposal. |

## 12. Final acceptance checklist

See [the Phase 6 handover](PHASE6.md) for the acceptance evidence and remaining gates.

- [ ] All RF requirements have implementation evidence or an explicitly accepted deferral.
- [ ] Existing correct UI/API/data behavior is preserved; intended bug fixes are called out separately.
- [x] Negative privacy, auth, cancellation, and transaction tests pass.
- [ ] SQLite unit tests and PostgreSQL-specific checks both pass.
- [x] No direct persistence in routes; no page-specific networking in the app shell.
- [x] Documentation follows the agreed purposeful-comment policy.
- [ ] Clean-clone setup, CI, deployment assumptions, and rollback procedures are accurate.
- [ ] Ryo can walk through submission → moderation → public display and consent → indexing → AI answer using the diagrams and code.

## References

- [Original product PRD](../PRD.md) and [Ask About Ken contract](../PRD_KEN_AI_CHAT.md).
- [Kroki usage](https://docs.kroki.io/kroki/setup/usage/) and [PlantUML component notation](https://plantuml.com/component-diagram).
- [Google Python comments/docstrings guidance](https://google.github.io/styleguide/pyguide.html#38-comments-and-docstrings), used as a reference rather than a wholesale adopted style guide.

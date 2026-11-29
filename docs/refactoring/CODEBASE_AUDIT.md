# Ken Memorial — Codebase cleanup audit

**Baseline:** `8a619ae`; working tree initially clean. **Review date:** November 13, 2026.  
**Method:** Static inspection of frontend pages/utilities/styles, backend routes/services/models/schemas, migration history, tests, dependency manifests, Docker files, and existing docs. This is a prioritized maintainability review, not a comprehensive penetration test or production performance audit.

Line references describe the baseline commit and will move during implementation.

## What is already useful

- Frontend and backend are separate; browser code calls HTTP APIs rather than the database.
- Backend services, schemas, models, and migrations already exist. Build on them.
- AI concerns already have separate prompt, safety, gateway, memory, persona, and rate-limit modules.
- Public endpoints use `PublicTribute`, which removes private fields during HTTP serialization.
- AI generation is fully checked before answer chunks are emitted; do not “optimize” that safeguard away.
- Existing tests cover important schema, memory, privacy, and AI behavior with fake providers.
- Public list requests can omit inline image data and fetch an individual image later.

## Baseline measurements

| Item | Observed |
| --- | --- |
| `frontend/src/App.tsx` | 1,691 lines |
| `frontend/src/pages/KenChatPage.tsx` | 571 lines |
| `frontend/src/components/AdminAiPanel.tsx` | 193 lines |
| `frontend/src/styles.css` | 3,376 lines |
| `backend/app/services/tributes.py` | 298 lines |
| `backend/app/api/routes/chat.py` | 232 lines |
| `backend/app/services/ai/memory.py` | 230 lines |
| Backend application function definitions | 94, including methods/nested functions; 3 have AST-recognized docstrings |
| Tracked backend test modules | 6 |
| Frontend test/lint scripts | None in the current manifest; build does run TypeScript |
| GitHub Actions workflows | None tracked at review time |

Counts identify where to look; they are not quality scores. The docstring count excludes TypeScript and does not measure inline comments.

## Prioritized cleanup backlog

**P1:** Correctness/security/verification concern to address early. **P2:** Architectural maintainability work. **P3:** Conditional optimization or cleanup. “Risk” means a plausible failure inferred from code, not a reproduced production incident.

| ID / priority | Evidence | Why it matters | Proposed change | Verification |
| --- | --- | --- | --- | --- |
| C01 / P1 | `frontend/package.json:6`; six `backend/tests` files; no tracked CI workflow | Structural changes have no frontend safety net. SQLite-based model tests cannot prove PostgreSQL migrations/vector constraints. | Establish deterministic test commands, frontend interaction/transport tests, HTTP contract tests, PostgreSQL test service, and CI. | Fresh install/build; offline suites; migrations and vector queries against disposable PostgreSQL. |
| C02 / P1 | `backend/app/api/routes/admin_ai.py:70–94` commits `ai_use_status=included` and sanitized content before eligibility checks; invalid branches commit again before returning 409 | A rejected request can persist changes. Multiple commits complicate rollback and expose intermediate state. This alone does not prove a retrieval leak: retrieval has additional eligibility checks. | Validate the whole command first in an AI governance service; one atomic state transition; no writes for rejected commands. | Invalid/no consent, private, and unapproved requests return 409 with unchanged state, unchanged chunks, and no provider call. |
| C03 / P1 | `frontend/src/features/tributes/types.ts:1` only permits `message`; `App.tsx:88–98` maps `memory_recollection` to `message`; backend schema preserves it | The wire contract is misrepresented, and data meaning is collapsed implicitly. Memory-paper components remain but are not connected to the current app. | Separate accurate wire DTOs from intentional display adaptation; document the compatibility decision. Do not silently revive UI. | Fixtures for `message`, legacy aliases, and `memory_recollection`; public/admin payload checks and unchanged UI snapshots. |
| C04 / P1 | `backend/app/config.py:41–54`, `security.py:17–30`, `docker-compose.yml:23–25`; admin bearer token in `App.tsx:290–299` localStorage | Weak fallback credentials/secrets can be used if configuration is missing; direct password equality; Compose overrides supplied admin values. Stored tokens are accessible to browser JavaScript. Production values were not inspected. | Fail closed in production, preserve explicit local-only defaults, hash password verification, add abuse controls. Decide session migration in its own ADR. | Startup rejects placeholders in production; auth expiry/denial; throttling; no admin lockout during transition. |
| C05 / P2 | `App.tsx:302`, `435`, `466`, `501`, `749`, `1094`, `1186`, `1654` | App shell owns all screens, form models, API/storage helpers, and moderation orchestration. Small feature changes require navigating unrelated code. | Extract pages, tribute/admin features, hooks, transport, storage, and formatting. Preserve layout/behavior before cleanup inside extracted modules. | Navigation, filter, form, modal, login and moderation tests; desktop/mobile visual comparison. |
| C06 / P2 | `App.tsx:74,208,251,1211`; `KenChatPage.tsx:46,59,107`; `AdminAiPanel.tsx:26,28,59` | API base construction/error parsing/admin auth behavior differs across screens. Error payload shapes are inconsistently handled. | Shared transport/error parsing and explicit admin auth adapter; feature-specific typed functions; stream API stays a stream. | FastAPI validation arrays, plain-text failures, 401/403, network rejection, abort, successful JSON and NDJSON. |
| C07 / P2 | `KenChatPage.tsx:129–343` | Request state, incremental decoding, pacing, browser storage and feedback live inside one UI component. Cancel/start-over followed by a new request can interact with an older request's unconditional `finally` state updates. Race risk is inferred, not browser-reproduced. | `useKenChat`, stream decoder, history adapter, and smaller UI components; isolate each request's identity and cleanup. | Delayed old response after reset/new send, cancellation, split UTF-8, missing final event, retry and disabled storage. |
| C08 / P2 | `admin_ai.py:43–144`; `chat.py:67–209,212–232`; `tributes.py:24–298` | Routes perform direct DB work; chat endpoints duplicate readiness/rate-limit rules; tribute service mixes queries, image decoding, policy, and commits. | Thin routes → focused services → repositories; dedicated media helper; shared chat preflight; typed domain errors translated to HTTP centrally. | No route-level SQL/commit/mutation; same endpoint status/payload semantics; repository/service and HTTP tests. |
| C09 / P1 | `admin.py:39–91`, `memory.py:88–167`, `persona.py:22–35,53–72`, `rate_limit.py:23–55` | Moderation/indexing commit separately; provider work overlaps mutable eligibility. Profile version `max+1` and rate-limit count-then-insert are concurrency risks. PostgreSQL migration already adds a single-active-profile constraint; metadata-created SQLite tests omit it. | Explicit transaction and failure boundaries; revision/eligibility recheck around embeddings; lock/retry strategy for profile versions and atomic rate limiting. | Fault injection, withdrawal/edit during embeddings, concurrent profile creation/activation and concurrent requests against PostgreSQL. |
| C10 / P2 | `styles.css` 3,376 lines; includes global, wall, form, memory-paper, chat and admin styling | A single cascade spans unrelated features, increasing visual regression risk and obscuring ownership. Length alone does not prove duplicate rules. | Keep a small global token/base file and colocate feature styles. Preserve selector specificity and import order on the first pass. | Desktop/mobile screenshots, focus states, dialogs, and reduced-motion checks; subsequent removals proven unused. |
| C11 / P2 | `chat.py:100,190`; `memory.py:148–160`; no application logger calls found under `backend/app` | Broad catches hide operational causes; raw provider error strings are stored in `ai_index_error`. Request and workflow failures lack safe correlation. | Typed errors, safe error codes, structured request/workflow logs, duration and provider-failure measurements. Use stdout collection; add syslog only if the deployment requires it. | Inject errors and assert correlation + safe codes without content/credentials; unchanged visitor messages. |
| C12 / P2 | `backend/pyproject.toml` lower-bound-only dependencies; `frontend/Dockerfile` copies only package.json then runs npm install; stale `README.md`, `docs/ARCHITECTURE.md`, `MVP_BACKLOG.md` | Local/container installs can drift; onboarding mixes Neon, Supabase, Render and future AWS guidance; backlog is not current evidence. | Lock backend resolution, use frontend lockfile/`npm ci`, distinguish local from production containers, update supported setup and deployment facts. | Build from clean checkout; disposable local stack; documented migrations; no secrets required for ordinary tests. |
| C13 / P3 | `MemoryRecollectionEditor.tsx`, `MemoryTributeDialog.tsx`, `MemoryPaper.tsx`, `particle-button-demo.tsx`; root and frontend Speed Insights dependency | Potential orphan UI and duplicate package ownership. Internal references among components are not proof of active use. | Trace entry-point reachability and Git/product intent before deleting; consolidate manifest ownership if root installation is unnecessary. | Build and route tests; preserve stored data and legacy readers; no asset loss. |
| C14 / P3 | `memory.py:177–230`; `admin_ai.py:123–125`; `tributes.py:64–131`; `App.tsx:525–551,1227–1257` | SQLite fallback scans/ranks all eligible vectors; feedback list has no pagination; wall/admin effects do not cancel or ignore superseded requests; projection return type is mixed ORM/dict. | Add stale-result protection; use typed projections; measure feedback/query/payload volume before changing API pagination or indexing. | Deliberately reordered responses; query counts/bytes on fixed fixtures; PostgreSQL retrieval results unchanged. |
| C15 / P2 | Function docstrings are sparse; existing comments on stream session ownership, checked output release, and explicit null patches are useful | Important contracts and failure behavior require reading implementations. Commenting every statement would add maintenance noise. | Module summaries, public API/service/hook contracts, transaction and privacy invariant comments, and a request-flow walkthrough. | Reviewer can explain intent/side effects without tracing unrelated modules; comments updated with behavior. |

## Suggested order

Start with C01, then C06/C03 and C05. Build backend boundaries (C08) before the more involved transaction work (C02/C09). Handle C04 in a focused security change once isolated tests exist; do not wait if actual deployment evidence reveals unsafe settings. Address chat and CSS as independent reviewed steps. Logging, documentation, and contract tests accompany each phase; measured optimizations come last.

## What not to change merely for style

- Keep working AI safety/prompt modules separate and preserve their order of operations.
- Keep current route aliases until there is a compatibility migration.
- Keep explicit Pydantic public schemas even if broader internal objects would be shorter.
- Keep Alembic history intact. New constraints or data changes need new migrations.
- Keep simple functional utilities; converting every function into a class would not solve the identified coupling.

## Verification performed during this audit

- `cd frontend && npm run build` **passed**: TypeScript and Vite; JS 208.09 kB (65.07 kB gzip), CSS 52.16 kB (12.67 kB gzip).
- Backend pytest execution was attempted with an in-memory database, an empty provider key, and test-only auth values. Interpreter-startup diagnostics and the final result are recorded in [verification](VERIFICATION.md).
- No live database, model call, migration, profile activation, production configuration inspection, or deployment was performed.
- Static inspection does not prove the cancellation/concurrency scenarios; the backlog explicitly requires reproduction tests before fixes.

# Ken Memorial — Refactoring design history

**Baseline:** `8a619ae` • **Prepared:** November 13, 2026  
**Notation:** PlantUML component and sequence diagrams, rendered with Kroki. Solid arrows in the component diagrams show calls/data access, not compile-time interface ownership. The target is proposed, not implemented.

For the maintained system and request walkthrough, see [implemented architecture](../ARCHITECTURE.md). This page records the baseline and design target.

## 1. Baseline architecture

![Current application architecture](diagrams/current.svg)

[Editable PlantUML](diagrams/current.puml)

The separation between browser, API server, and database is already present. The frontend's problem is concentrated responsibility inside screens, especially `App.tsx`. The backend's problem is inconsistent use of the service boundary: some routes delegate, while AI governance and feedback routes query and write directly.

The database stores tributes (including image data URLs), profile versions, vector chunks, generation metadata, feedback, and rate events. Routine chat history stays in session storage; an explicitly attached feedback exchange is an exception. `OpenAIGateway` owns provider calls. Complete answers are validated before the API emits answer text as NDJSON.

Deployment labels are intentionally omitted: Vercel configuration is checked in, and README references Render/Supabase, but this review did not inspect live deployment settings. Docker Compose is the observed local topology: frontend, backend, PostgreSQL/pgvector, and Adminer.

## 2. Proposed architecture

![Proposed modular application architecture](diagrams/target.svg)

[Editable PlantUML](diagrams/target.puml)

Keep one deployable frontend and one deployable backend. These are internal modules, not new services to host. The dependency boundary is what matters; a folder move alone does not establish it.

### Responsibilities

| Boundary | Owns | Must not own |
| --- | --- | --- |
| App shell / pages | Route selection, layout, page composition | Tribute queries, stream parsing, moderation policy |
| Feature components | Rendering, interaction callbacks, accessibility | Database/provider access or duplicated HTTP transport |
| Feature hooks | UI state, request lifecycle, cancellation, feature orchestration | Shared transport implementation or backend business policy |
| Feature API modules | Endpoint paths, typed request/response DTOs | React state, localStorage/sessionStorage |
| Shared frontend transport | API base, headers, errors, abort propagation | Feature rendering or decoding NDJSON as a single JSON response |
| API routes | Request validation, authorization dependency, HTTP status/response mapping | SQLAlchemy queries, ORM mutation, transaction commits |
| Application services | Domain rules, use-case orchestration, transaction ownership, typed failures | HTTP response objects or provider SDK implementation |
| Repositories | Named queries, persistence operations, projections and locking primitives | HTTP logic or hidden commits |
| Gateway adapters | External provider SDK calls and provider error translation | Public/admin HTTP routing or eligibility decisions |
| Composition / infrastructure | Settings, sessions, dependency wiring, structured logging | Product policy duplicated from services |

Application services can accept small repository/gateway protocols. Introduce an interface where it supports an actual fake/replacement or prevents persistence details from escaping; do not create an interface and factory for every helper. SQLAlchemy models remain persistence models; avoid a second copy of every model without a concrete need.

## 3. Proposed module map

Paths below are destinations for later implementation, not files created by this planning change. Extract incrementally rather than creating an empty folder framework upfront.

| Path / group | Responsibility |
| --- | --- |
| `frontend/src/App.tsx` | App composition only |
| `frontend/src/app/navigation.ts` and `components/SiteLayout.tsx` | Existing route/history behavior and shared shell; a new router package is not required initially |
| `frontend/src/pages/{HomePage,SubmitPage,GuidelinesPage,AdminLoginPage,AdminDashboardPage,KenChatPage}.tsx` | Page composition and route-level concerns |
| `frontend/src/features/tributes/{api.ts,types.ts,adapters.ts,useTributes.ts}` | Tribute transport, accurate wire types, legacy/view adaptation, query lifecycle |
| `frontend/src/features/tributes/components/` | Wall, card, detail dialog, submission form, image field, styling controls |
| `frontend/src/features/admin/{api.ts,useAdminSession.ts,useModeration.ts}` | Admin transport/session/moderation lifecycle |
| `frontend/src/features/admin/components/` | Moderation editor, queue, profile editor, feedback queue; relocate `AdminAiPanel` here |
| `frontend/src/features/chat/{api.ts,types.ts,stream.ts,useKenChat.ts,history.ts}` | Chat requests, checked event types/decoder, state machine, session history |
| `frontend/src/features/chat/components/` | Disclosure, transcript, source cards, composer, feedback/report UI |
| `frontend/src/lib/http.ts` and proposed `browserStorage.ts` | Shared HTTP transport and focused browser storage utilities |
| `frontend/src/styles/{tokens.css,base.css}` and feature `styles.css` | Global tokens/base and feature-owned styling |
| `backend/app/api/routes/` | Existing public/admin/chat HTTP adapters |
| `backend/app/api/dependencies.py` and `api/errors.py` | Service construction/auth dependencies and typed error-to-HTTP mapping |
| `backend/app/services/tributes.py` | Submission and moderation use cases; extract focused helpers when warranted |
| `backend/app/services/ai/{chat.py,memory.py,persona.py,governance.py,feedback.py}` | Existing AI orchestration plus explicit governance/feedback use cases |
| `backend/app/services/ai/{prompt.py,safety.py}` | Preserve focused pure policy/prompt functions |
| `backend/app/repositories/{tributes.py,memories.py,personas.py,chat.py,rate_limits.py}` | SQLAlchemy operations grouped by workflow/domain; no independent commit |
| `backend/app/integrations/openai_gateway.py` | Relocated provider adapter behind a testable contract |
| `backend/app/media.py` | Data URL/image decoding and media-specific validation helpers |
| `backend/app/{config.py,db.py,security.py,logging.py}` | Validated settings, unit-of-work/session ownership, auth, and observability |
| `backend/app/{schemas,models}/` | Pydantic HTTP DTOs and SQLAlchemy persistence models; current organization retained |
| `backend/tests/` and frontend colocated tests | Behavioral checks; add PostgreSQL-specific integration group |

Do not rename stable endpoint paths simply because internal files move. Shared infrastructure remains small. Services must not import API route modules; repositories must not import services.

## 4. Important request flows

### Tribute submission

The form hook creates a typed request → tribute API module → shared HTTP transport → submission route validates with Pydantic → tribute service applies pending/default-consent rules → repository persists in the service-owned transaction → response DTO returns to the UI. Business validation remains authoritative on the server even when the browser offers immediate feedback.

### Moderation and indexing

[Phase 4 implementation and retry rules](PHASE4.md) · [Implemented PlantUML flow](diagrams/phase4-indexing.puml)

![Proposed indexing transaction sequence](diagrams/indexing-sequence.svg)

[Editable PlantUML](diagrams/indexing-sequence.puml)

This sequence describes AI inclusion/reindexing, not every moderation action. Rejected inclusion must be side-effect free. Successful indexing spans two database transactions and one provider call; it is not a distributed atomic transaction.

1. In transaction A, lock/re-read the tribute and validate the command, current consent/publication state, and revision before making any write. Reject invalid commands without mutations. For an accepted command, mark previous chunks unusable while new content is pending, using the existing `pending_review` state initially.
2. In that same transaction, capture the accepted operation's revision token, which changes for every indexing-relevant edit or consent/state transition. Release the transaction before requesting embeddings.
3. In transaction B, lock/re-read the tribute and compare the accepted operation's revision and indexing permission. A still-authorized pending operation may finish indexing even though it is not yet retrievable. Discard stale results; do not reactivate a withdrawn or hidden tribute.
4. Atomically replace chunks and mark them included only when validation succeeds. On provider failure, preserve moderation/consent state, keep stale chunks ineligible, and record a safe retryable error.

Use distinct predicates: **may finish indexing** means the accepted operation still matches the revision and consent/publication/sanitized-content conditions; **may retrieve** requires successful inclusion and current indexed chunks. Do not reuse the current `is_eligible_for_ai()` for pending-operation completion: it requires `ai_use_status == included`. An explicit, valid include command may start from an excluded state, but a later exclude command invalidates that operation. Retry helpers must not automatically promote a superseded pending state.

Phase 4 stores a monotonic index revision on each tribute and uses a PostgreSQL row lock for staging and completion. A content hash can reuse matching chunks. The revision also changes on consent withdrawal and restoration, so an older result cannot complete against the restored consent.

### Chat request

The chat hook sends session-only history → chat API transport → route/shared readiness and rate-limit use case → chat service loads approved profile evidence and eligible memory snippets → gateway performs moderation/embedding/generation → service validates output and sources → API sends checked NDJSON → stream decoder updates the current request's state.

Keep the existing policy of buffering the model response until all output checks pass. Extracting the stream decoder must preserve Unicode text, word spacing, reduced-motion behavior, cancellation, and finalization semantics.

## 5. Data and trust boundaries

- Browsers call APIs only; database/provider credentials remain server-side.
- Public serializers expose an allowlist; admin-only fields never become part of a public DTO for convenience.
- Authentication remains enforced by backend dependencies. Browser route guards do not grant authorization.
- Retrieved text and chat input are untrusted evidence, never system instructions.
- AI eligibility is enforced when indexing and querying. Recheck live state before committing embeddings.
- Ordinary logs exclude memorial content, contributor names, raw IPs, credentials, and chat transcripts.
- Tests use fake provider gateways and synthetic data. PostgreSQL/pgvector integration tests run in a disposable database.

## 6. Rendering and maintaining the diagrams

The `.puml` files are the editable source of truth; the `.svg` files are reviewable rendered copies. Only schematic component names and flow descriptions are in these diagrams—no credentials or memorial content.

Kroki supports PlantUML input over HTTP. From the repository root, render against your own local Kroki instance:

```bash
docker run --rm -p 127.0.0.1:8001:8000 yuzutech/kroki
```

In a second terminal:

```bash
curl --fail --silent --show-error \
  -H 'Content-Type: text/plain' \
  --data-binary @docs/refactoring/diagrams/target.puml \
  http://localhost:8001/plantuml/svg \
  -o docs/refactoring/diagrams/target.svg
```

Repeat for `current` and `indexing-sequence`. Pin an image version/digest when adding this to CI. The local commands above are instructions, not commands executed during this audit. The checked-in renderings were produced through Kroki's public service from the schematic `.puml` files.

Update a diagram in the same PR as a changed boundary. Keep the original MVP architecture document as historical context until the handover phase replaces its stale guidance with the implemented state.

References: [Kroki usage](https://docs.kroki.io/kroki/setup/usage/), [self-hosting](https://docs.kroki.io/kroki/setup/install/), [PlantUML components](https://plantuml.com/component-diagram).

## Implemented milestone: Phase 1 (2026-11-25)

The frontend HTTP boundary and feature API contracts are now implemented. See
[Phase 1 implementation](PHASE1.md) and [PlantUML source](diagrams/phase1-transport.puml).
App still owns the wall, submission, admin and navigation state; the remaining
proposed page/hook/component extraction is Phase 2. Backend layers are unchanged.

## Implemented milestone: Phase 2 (2026-11-25)

The shell now composes small pages and the feature-specific UI/state modules.
The chat decoder independently validates stream records and only an active
request can promote a pending answer. The ordered CSS entry preserves the exact
compiled stylesheet. See [Phase 2](PHASE2.md), [frontend boundaries](diagrams/phase2-frontend.puml)
and [chat lifecycle](diagrams/phase2-chat-lifecycle.puml). Backend boundaries remain
the proposed next phase; browser/real DB verification limitations are recorded.


## Implemented milestone: Phase 3 (2026-11-25)

The HTTP adapters delegate to application services and five session-bound
repository classes. The service-owned transaction sequencing is unchanged from
the prior implementation; repositories issue SQLAlchemy queries and stage records
without committing. The stream workflow owns an independent session and returns
checked answer data before NDJSON deltas. See [Phase 3](PHASE3.md),
[backend architecture](diagrams/phase3-backend.puml) and
[stream sequence](diagrams/phase3-chat-sequence.puml). The next phase
addresses transaction integrity and provider composition, not a new deployable
backend service.

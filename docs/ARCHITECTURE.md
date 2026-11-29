# KenMemory architecture

The React and TypeScript frontend and FastAPI backend are separate deployables. The backend uses PostgreSQL with pgvector. SQLite runs the offline service tests. Docker Compose provides the local application stack.

[Editable PlantUML](refactoring/diagrams/implemented-components.puml) · [Refactoring design history](refactoring/ARCHITECTURE.md)

```mermaid
flowchart TD
    Web["React frontend"] --> API["FastAPI routes"]
    API --> Services["Application services"]
    Services --> Repos["SQLAlchemy repositories"]
    Repos --> DB["PostgreSQL and pgvector"]
    Services --> Gateway["OpenAI adapter"]
```

## Module ownership

| Boundary | Responsibility |
| --- | --- |
| [Shell and navigation](../frontend/src/App.tsx) | History, shared layout, route selection and admin session. Chat and moderation dashboard code loads on demand. |
| [Frontend feature modules](../frontend/src/features) | Tribute, admin and chat hooks coordinate state. Components render the controls. Feature API modules describe request and response shapes. |
| [HTTP transport](../frontend/src/lib/http.ts) | Base URL, abort signals, request headers and HTTP error decoding. |
| [API routes](../backend/app/api/routes) | HTTP validation, authorization, response DTOs and NDJSON framing. Both `/api` and `/api/v1` are supported. |
| [Services](../backend/app/services) | Business rules, eligibility, transaction ownership and workflow orchestration. |
| [Repositories](../backend/app/repositories) | Queries, projections, locking and persistence. The caller owns each commit. |
| [Provider composition](../backend/app/api/dependencies.py) | Lazy construction of the OpenAI adapter behind a service-side protocol. Tests supply a fake. |
| [Request telemetry](../backend/app/request_telemetry.py) | Generated request IDs, route templates, timings and safe outcomes. |

## Walk through a tribute

1. The [submission hook](../frontend/src/features/tributes/useSubmission.ts) validates the draft and sends it through the shared HTTP transport. The [route](../backend/app/api/routes/submissions.py) enforces the submission allowance. [The service](../backend/app/services/tributes.py) creates a pending record whose AI consent reflects the explicit checkbox.
2. An administrator signs in with the configured password hash and uses the bearer token for [moderation](../backend/app/api/routes/admin.py). The [moderation service](../backend/app/services/moderation.py) commits the publication or visibility change. The [public projection](../backend/app/repositories/tributes.py) reads approved, public records and selects public fields. The wall requests the image-light mode and opens the [individual image endpoint](../backend/app/api/routes/public.py) when needed.
3. [Memory indexing](../backend/app/services/ai/memory.py) stages an eligible, reviewed revision and commits before requesting embeddings. Completion locks the tribute and rechecks consent, eligibility and revision. A later hide, exclusion or withdrawal invalidates pending work. See the [indexing sequence](refactoring/diagrams/phase4-indexing.puml).
4. [Chat admission](../backend/app/services/ai/chat_workflow.py) checks readiness, records allowance use and pins a profile version. [Answer creation](../backend/app/services/ai/chat.py) checks the request, retrieves eligible evidence, checks the generated answer and filters its cited sources. [NDJSON framing](../backend/app/api/streaming.py) releases deltas from a checked response. The [frontend decoder](../frontend/src/features/chat/stream.ts) validates events and handles interrupted requests.

## Data and release boundaries

- The application preserves legacy tribute aliases, decoration data and existing image cache behavior. The public read projection keeps private contributor and moderation fields out of query results.
- Admin authorization is enforced by the backend. The [session decision](decisions/0002-admin-bearer-session.md) records the retained browser token contract.
- Ordinary chat history stays in the browser session. Feedback can attach an exchange when the visitor chooses to include it. Structured logs use identifiers and outcomes.
- The repository contains a Vercel SPA configuration under `frontend/` and the Docker backend. [Phase 5 rollout notes](refactoring/PHASE5.md) cover startup credentials and recovery. [Phase 6 handover](refactoring/PHASE6.md) records verification and deployment gates.

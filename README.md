# Ken Memorial

Ken Memorial is a digital tribute wall and living memory archive focused on respectful remembrance, privacy-aware contribution, and moderated publishing.

## Repository Structure

- `docs/PRD.md`: product requirements (v1 draft)
- [Implemented architecture](docs/ARCHITECTURE.md)
- `docs/MVP_BACKLOG.md`: implementation phases and milestones
- [Refactoring PRD](docs/refactoring/PRD.md): source audit, proposed PlantUML architecture, coding guidelines, and phased cleanup requirements
- `frontend/`: TypeScript memorial web app scaffold
- `backend/`: Python FastAPI API scaffold

## Current Public Experience

- Public memorial app:
  - `/` Home (hero + integrated Tribute Wall)
  - `/submit` Leave a Tribute
  - `/guidelines` Submission/privacy guidelines
  - `/chat` Ask About Ken, a governed third-person AI memory guide (feature-flagged)
- Admin moderation app:
  - `/admin/login`
  - `/admin/tributes`
  - Protected moderation endpoints with bearer token auth
- Home page highlights:
  - integrated cork-board Tribute Wall directly under hero
  - realistic sticky-note design with handwritten tribute text styles
  - hero photo frame (interactive click-to-open)
- Public tribute wall filters:
  - tribute type
  - anonymous vs named
- Submission fields:
  - type, title, content
  - display mode + optional display name
  - sticky note color selection (Sky, Mint, Lavender)
  - pen style selection (Classic, Marker, Fountain)
  - optional single image attachment (JPEG/PNG/WEBP, max 3MB)
  - separate, optional AI-memory consent (unchecked by default)
- Automatic metadata:
  - posted date is recorded automatically and displayed on each sticky note
- Moderation API actions:
  - admin login
  - list/filter admin tributes
  - patch moderation/content metadata
  - approve/reject/hide/unhide
  - pin/unpin
  - sanitize, include, exclude, and re-index consented AI memories
  - create, review, activate, and roll back versioned Ken Profiles
  - review AI answer feedback and reports

## Local development

Use CPython 3.14.6 and Node 22.20.0. The Python version file and frontend lockfile match the CI build.

### Docker Compose

Run from the root of the checkout. Use `APP_ENV=development` in the local dotenv file. The command sets the database for this invocation to the Compose PostgreSQL service, including when an existing dotenv file contains a hosted connection.

```sh
test -f .env || cp .env.example .env
DATABASE_URL=postgresql+psycopg://postgres:postgres@postgres:5432/ken_memorial \
  docker compose up --build -d
```

Open the frontend at `http://127.0.0.1:5173` and the API at `http://127.0.0.1:8000`. The local stack binds published ports to loopback.

### Run the frontend and API directly

Confirm the local PostgreSQL service with pgvector is listening on port 5432. Use its own database and credentials in the exports below. The exports take precedence over both dotenv files and apply to the migration and API processes.

```sh
cd backend
test -f .env || cp .env.example .env
export APP_ENV=development
export DATABASE_URL=postgresql+psycopg://postgres:postgres@127.0.0.1:5432/ken_memorial
python -m venv .venv
. .venv/bin/activate
python -m pip install --no-deps -r requirements-runtime.lock
python -m pip check
alembic upgrade head
uvicorn app.main:app --reload --no-access-log --ws none
```

In another terminal, start the frontend from the repository root.

```sh
cd frontend
npm ci
npm run dev
```

### Deployment

Use the `frontend/` directory as the frontend build root. Its Vercel configuration contains the SPA fallback. Set public `VITE_API_BASE_URL` to the deployed API origin. Store backend settings on the server and verify the migration and credential cutover described in the [handover](docs/refactoring/PHASE6.md).

### Ask About Ken configuration

The backend loads the root `.env` first and then `backend/.env` without overwriting existing
values, so Docker Compose and direct `uvicorn` runs use the same server-side OpenAI key. Required
launch settings are documented in both `.env.example` files. Keep these disabled during migration
and review:

```dotenv
AI_CHAT_ENABLED=false
AI_SAFETY_HMAC_SECRET=<long-random-secret>
```

After applying migrations, import the Git-ignored private Ken Profile draft from `backend/` with:

```bash
python -m scripts.import_persona
```

Review it in the AI Knowledge Governance dashboard and activate it only when Ryo approves it.
The guide receives only allowlisted profile fields; legacy voice, example-response, and
counterexample fields remain stored for compatibility but are excluded from generation. Then
index only approved, public, explicitly consented tributes through the admin memory controls.
See `docs/CORE_PERSONA_OPERATIONS.md` for the Ken Profile workflow.

For production, keep the OpenAI key and AI settings on the API server. Enable the feature after reviewing the profile and consent settings. Ask About Ken opens directly when enabled. The guidelines explain AI use, and chat entry does not grant permission to use a tribute or attach an exchange to a report. The API still returns the legacy notice fields for older clients.

```dotenv
AI_CHAT_ENABLED=true
AI_NOTICE_VERSION=2026-07-21-ask-about-ken-v1
AI_CONSENT_POLICY_VERSION=2026-07-21-ask-about-ken-v1
```

The consent-policy version applies to new opt-ins; it does not invalidate or re-index existing
consented memories.

## Next Build Steps

See the [refactoring roadmap](docs/refactoring/PRD.md#8-delivery-roadmap) for the remaining work.

## Refactoring baseline tests

See [Phase 0 setup and verification](docs/refactoring/PHASE0.md) for isolated
backend, frontend and disposable PostgreSQL commands, CI gates, screenshots
and the compatibility decision.

See [Phase 1 transport and wire contracts](docs/refactoring/PHASE1.md) for the implemented frontend module boundaries and verification results.

See [Phase 2 frontend module boundaries](docs/refactoring/PHASE2.md) for the page/hook split, chat lifecycle, CSS and verification.

See [Phase 3 backend service and data boundaries](docs/refactoring/PHASE3.md) for the repositories, use cases, transaction ownership and verification.

See [Phase 4 transactions and AI governance](docs/refactoring/PHASE4.md) for indexing, provider composition, retry rules and verification.

See [Phase 5 hardening and operations](docs/refactoring/PHASE5.md) for production settings, administrator recovery and verification.

See [Phase 6 measurements and handover](docs/refactoring/PHASE6.md) for final regression evidence and release gates.

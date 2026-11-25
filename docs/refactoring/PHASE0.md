# Phase 0 implementation: baseline and decisions

Date: 2026-11-25

The test foundation is implemented. Offline backend tests, frontend interaction
tests and the production build pass locally. The initial desktop/mobile browser baseline passed; the revised browser isolation harness cannot rerun after a session permission change.
**Verification gates remain open:** the revised browser harness, PostgreSQL integration suite
and CI workflow still require execution in a permitted environment.

## Delivered

- Isolated backend fixtures override ambient deployment settings before app imports,
  use disposable SQLite data, disable TCP sockets and forbid live AI construction.
- Real HTTP contract checks cover both API prefixes, submission aliases, default-off
  AI consent, public field allowlists, visibility/image access, expired/missing admin
  credentials, moderation, pagination, null patch semantics and disabled chat.
- Vitest/Testing Library exercise the real React application, navigation, wall
  filtering, submission/error behavior, admin expiry and chat disclosure/stream parsing.
- Playwright captures synthetic desktop/mobile wall and submission screenshots and
  verifies submission succeeds. These are reviewed artifacts, not pixel-golden tests.
- A dedicated PostgreSQL/pgvector test stack and integration suite exercise the
  Alembic chain, active-persona uniqueness, vector ranking and consent withdrawal.
- Three CI jobs run offline backend, PostgreSQL and frontend checks independently.
- [ADR 0001](../decisions/0001-tribute-type-compatibility.md) records the compatibility
  decision for memory recollections.

No application route, service, React component or production data was changed.
Build/test tooling changed, including the frontend Docker Node runtime.

## Runtimes and dependency policy

Verified locally: macOS arm64, CPython 3.14.6, Node 22.20.0, npm 10.9.3.
CI targets Ubuntu, Python 3.14 and Node 22.20.0. Linux execution is pending.
The backend test lock is an exact snapshot for Python 3.14 on macOS/Linux, not
a claim that all Python versions allowed by `pyproject.toml` were tested.

The old Vite 5-compatible Vitest 2 installation reported critical advisories.
The frontend now pins Vite 8.3.8, React plugin 6.3.0 and Vitest 5.1.2 together.
React remains on 18.3.1. The regenerated npm lock also refreshes transitive
dependencies within the existing direct dependency ranges. The frontend Dockerfile
uses Node 22.20.0 and `npm ci`; `.nvmrc` matches. Deployment builders must use a
Node version satisfying `frontend/package.json` before adopting this patch.

## Run the offline checks

Run from the repository root. These commands use no real database or AI credentials.

```sh
python3.14 -m venv backend/.venv
backend/.venv/bin/python -m pip install -r backend/requirements-test.lock
backend/.venv/bin/python -m pip install --no-deps -e backend
cd backend
.venv/bin/python -m pytest -q
cd ../frontend
npm ci
npm test
npm run build
npx playwright install chromium
npm run test:e2e
```

Linux hosts may need `npx playwright install --with-deps chromium`. Browser tests
build a test bundle without ambient Vite settings and start an isolated preview server on `127.0.0.1:4173`, mock API responses, block external
requests and fail on unexpected local API calls/page errors. Do not run these tests
against a deployed site. Port 4173 must be free. Reports are in
`frontend/playwright-report/` and `frontend/test-results/`.

The default backend command intentionally excludes tests marked `postgres`.
That exclusion is printed in pytest results; it is not PostgreSQL verification.

## Run the explicit PostgreSQL gate

This is a standalone test Compose file; never merge it with the application stack.
The test URL validator accepts only the documented localhost port, database and
dummy credentials, and rejects query-string overrides. The database is disposable.

```sh
docker compose -p kenmemory-phase0 -f compose.test.yml up -d --wait
cd backend
TEST_DATABASE_URL=postgresql+psycopg://ken_test:ken_test@127.0.0.1:55432/ken_memorial_test \
  .venv/bin/python -m pytest -q -m postgres
cd ..
docker compose -p kenmemory-phase0 -f compose.test.yml down -v
```

Run the final cleanup command even after a test failure. Each integration test
creates a unique schema, migrates it, and drops only that schema in teardown.
Preflight rejects existing public relations before any writes; connection addresses are pinned to loopback, ambient libpq settings are removed, and migrated table ownership is checked. The shared `vector` extension remains in the disposable database until cleanup.
The explicit suite fails on a missing/wrong target instead of skipping or falling
back to an ambient `DATABASE_URL`.

## Evidence and remaining gates

| Check | Result on 2026-11-25 |
| --- | --- |
| Offline backend | 95 passed; 2 PostgreSQL tests deselected |
| React interaction tests | 8 passed |
| TypeScript + production build | Passed |
| Initial browser baseline | 2 passed: desktop Chromium and Chromium with iPhone 13 emulation; screenshots below are from this run |
| Revised browser isolation harness | Bundle/type-check passed; execution blocked by localhost listen EPERM after session permissions changed. Four browser cases await rerun |
| npm dependency audit | 0 known vulnerabilities at verification time |
| PostgreSQL migrations/vector suite | Not run: Docker socket access denied; native PostgreSQL shared-memory initialization denied |
| Docker image build / GitHub CI | Not run in this environment |

The default browser projects do not verify real iOS/WebKit. All browser data is
synthetic; external font/telemetry requests are blocked. Screenshots depend on
platform rendering and are not a production visual-equivalence claim.

Current production bundle: JS 205.30 kB (64.75 kB gzip), CSS 50.14 kB
(12.34 kB gzip). This records a build result, not a runtime performance improvement.
Vite warns that the existing `__dirname` config usage will need attention if its
future native config loader becomes the default; the current build succeeds.

Captured review artifacts:

- [Desktop wall](baselines/desktop-wall.png)
- [Desktop submission](baselines/desktop-submission.png)
- [Mobile wall](baselines/mobile-wall.png)
- [Mobile submission](baselines/mobile-submission.png)

## Source recovery and handoff

The original working directory contains macOS cloud-only placeholders, including
Git metadata. Its current commit is recorded in the resident reflog as
`8a619ae766808ab2068b6f3a4e6ba0b9f50036b9`. All 126 tracked files were recovered:
55 readable working files and 71 indexed Git blobs. Unreadable unstaged edits
cannot be reconstructed from the index.

Implementation is isolated in `.worktrees/phase0` inside the original project.
This is an independent recovered repository on `refactor/phase0`, with a synthetic
baseline commit `af2eeda`; **it is not a normal linked worktree or a branch that
should be merged directly upstream**. Execution used a temporary local copy
because package tooling stalled under the cloud-backed directory. The final
reviewed source is copied back to the isolated checkout.

The handoff patch is against the recovered baseline. Once the original checkout
is fully downloaded, compare its working changes and use `git apply --check`
before applying the patch. Resolve any differences deliberately; do not overwrite
unreadable files or assume the synthetic ancestry matches upstream history.

Before Phase 1: restore/check the original source, apply the reviewed patch on a
normal branch, and get the revised browser, PostgreSQL and CI gates green. Rollback is a revert of
these test/tooling/documentation changes; there is no production schema migration.

## Final review follow-up

A separate reviewer identified connection redirection, schema fallback and browser
proxy isolation gaps. The first two have socket-free regression checks; the browser
regression was reproduced before the guard was tightened, but its final interaction
run is blocked by the current session's localhost binding restriction. Vector-order
assertions now query the same rows in opposite ranking orders; that PostgreSQL
assertion still requires the dedicated service.

Submission receipts are a separate existing contract: unauthenticated POST returns
the broader `Tribute` DTO to its submitter, including their submitted name and
currently empty moderation/AI-review fields. Four receipt tests characterize this.
The public wall/detail allowlist is unchanged. Narrowing receipt DTOs is a future
compatibility decision; the PRD now explicitly records the discrepancy.

Deferred review minors: tighten the manifest's advertised Node range to match
Vitest (use the verified Node 22.20.0 for now), and add a second-draft PostgreSQL
assertion to distinguish a partial active-status index from a globally unique status.

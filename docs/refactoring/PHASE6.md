# Phase 6 — Measured cleanup and handover

This final implementation phase covers RF-12 and RF-13 from the [refactoring PRD](PRD.md). The [implemented architecture](../ARCHITECTURE.md) maps owners and walks through submission, moderation, publication, consent, indexing and chat.

## Cleanup

The retired paper editor, renderer and dialog formed an isolated import chain. The particle-button demo also had no entry point. Removing that source preserved the current wall view, wire types, decoration assets and stored data. Frontend dependencies now live under `frontend/`; the duplicate root Speed Insights manifest and unused animation package were removed. See the [tribute compatibility decision](../decisions/0001-tribute-type-compatibility.md) and [admin session decision](../decisions/0002-admin-bearer-session.md).

## Measurement setup

Compared Phase 5 commit `782d977` with Phase 6 on the same macOS ARM64 machine. Both used CPython 3.14.6, Node 22.20.0, npm 10.9.3, Vite 8.3.8, locked installs and no deployment environment variables. The API ran on an ephemeral loopback server with a disposable in-memory SQLite database and synthetic data. There were 12 records, 10 publicly visible, and five 49,363-byte PNGs on the visible records.

The harness made five warm-up and 40 timed requests per endpoint. The timing table records the median of three runs for each percentile, with alternating baseline and current runs. Asset bytes come from Vite's initial import graph. Gzip is computed separately for each asset using the same compression settings. API bytes are uncompressed response bodies. SQL counts and widths come from the fixture database cursor. Logs were disabled for timing.

With the Python test lock installed, reproduce a run from a clean checkout.

```sh
cd frontend
npm ci
npm run build -- --manifest
cd ../backend
python -m tests.benchmark_refactor --dist ../frontend/dist
```

Copy the same [harness](../../backend/tests/benchmark_refactor.py) into `backend/tests/` in a separate Phase 5 checkout to make a comparable baseline. The harness selects its own fixture and loopback address.

### Assets

| Metric | Phase 5 | Phase 6 |
| --- | ---: | ---: |
| Initial JS bytes | 214,897 | 182,266 |
| Initial JS gzip bytes | 66,982 | 59,120 |
| Initial CSS bytes | 50,149 | 50,149 |
| All JS gzip bytes | 66,982 | 69,754 |

The public entry loads **7,862 fewer gzip JS bytes (11.7%)**. Opening chat loads an additional 5,294 gzip bytes and opening the moderation dashboard loads 5,340. Total JS gzip across all routes grew 4.1%. The CSS asset is byte-identical. A failed route download displays a reload control while the navigation stays usable.

### Public API

| Request | Body bytes in both versions | SQL queries in both versions | Result columns before → after | p50 ms before → after | p95 ms before → after |
| --- | ---: | ---: | ---: | ---: | ---: |
| Wall, image-light | 5,695 | 1 | 23 → 18 | 6.177 → 7.234 | 8.147 → 10.275 |
| Wall, inline images | 334,895 | 1 | 34 → 19 | 8.247 → 8.097 | 9.821 → 9.642 |
| Tribute detail | 66,407 | 1 | 34 → 19 | 5.501 → 5.667 | 7.726 → 7.128 |
| Image | 49,363 | 1 | 1 → 1 | 4.792 → 4.751 | 5.803 → 6.739 |

Every response body matched byte for byte across the six runs. Public list and detail queries now select the public DTO fields. They exclude private contributor and moderation values at the query boundary. The image-light path retained its smaller payload. Loopback timings varied and the light wall was slower in this run. The demonstrated backend gain is a narrower query result and a stronger data boundary. RF-13 is partially verified. The PostgreSQL staging comparison below remains open.

## PostgreSQL staging comparison

Use the [disposable test stack](PHASE0.md#run-the-explicit-postgresql-gate) on a staging runner. Run the same harness with `--postgres` for Phase 5 (`782d977`) and the release candidate. For Phase 5, copy both `backend/tests/benchmark_refactor.py` and `backend/tests/integration/migrated_postgres.py` from the candidate into a separate checkout. Each invocation validates the test URL, migrates a unique schema, seeds the same synthetic records and cleans up that schema. The API listens on an ephemeral loopback port.

After building each frontend with `--manifest` and installing the backend test lock, run from each checkout's `backend/` directory.

```sh
TEST_DATABASE_URL=postgresql+psycopg://ken_test:ken_test@127.0.0.1:55432/ken_memorial_test \
  python -m tests.benchmark_refactor --dist ../frontend/dist --postgres
```

Alternate the two checkouts for three runs each. Save their four route body hashes, query counts, result widths, p50 and p95. Confirm equal body hashes and one query per endpoint in both revisions. Compare the timings before accepting a release latency claim. The staging comparison remains an open release check.

## Verification and release

| Check | Result |
| --- | --- |
| Offline backend | 183 passed, including exact SQL projection and legacy empty-image behavior |
| Frontend | 84 passed, including route download failure recovery |
| Clean install and builds | Locked frontend install, production build and browser fixture build pass |
| HTTP contract | Generated OpenAPI matches the earlier baseline exactly |
| PostgreSQL | Eight tests collect. Local Docker socket access remains denied. Native PostgreSQL shared-memory initialization was denied during Phase 5. |
| Chromium | Local preview starts. The four desktop/mobile cases stop before page execution when Chromium's Mach port registration is denied. |
| Docker images and deployment preview | CI and deployed verification remain open |

The backend needs migration `0010_ai_index_revision` and the [Phase 5 production secrets](PHASE5.md#configuration-and-admin-sign-in). Before releasing, run the disposable PostgreSQL suite, PostgreSQL staging comparison, browser checks and image jobs. Rehearse admin sign-in with the intended hash and confirm both direct routes load from the frontend deployment root. The repository includes Vercel SPA routing and a Docker image. Deployment account settings and the live database revision remain unverified.

The cleanup, SQL projection and route splitting are separate commits. Each can be reverted independently. Keep the Phase 4 migration and Phase 5 credential recovery instructions with any earlier compatible application release. Follow the [disposable test runbook](PHASE0.md#run-the-explicit-postgresql-gate) and [Phase 5 rollout](PHASE5.md#rollout-and-recovery) for the remaining validations.

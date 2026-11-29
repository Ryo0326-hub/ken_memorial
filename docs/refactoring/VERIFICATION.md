# Refactoring audit — verification record

**Date:** November 13, 2026 (America/Toronto)  
**Source baseline:** `8a619ae`  
**Change scope:** Documentation and diagrams only. No application source, dependencies, configuration, database, or deployed service changed.

## Frontend

Command, from `frontend/`:

```bash
npm run build
```

**Result: PASS (exit 0).** This runs `tsc -b && vite build`. Vite 5.4.21 transformed 1,682 modules.

| Output | Raw | Gzip |
| --- | --- | --- |
| JavaScript | 208.09 kB | 65.07 kB |
| CSS | 52.16 kB | 12.67 kB |
| HTML | 0.47 kB | 0.30 kB |

This proves type checking and bundling for the unchanged application in the existing installed environment. It is not a browser interaction test or a clean-install reproducibility result.

## Backend

Attempted command, from `backend/`, with an isolated SQLite URL, provider calls disabled, and test-only credentials:

```bash
DATABASE_URL=sqlite+pysqlite:///:memory: \
OPENAI_API_KEY='' AI_CHAT_ENABLED=false \
AI_SAFETY_HMAC_SECRET=audit-test-only \
ADMIN_EMAIL=admin@example.test ADMIN_PASSWORD=audit-test-password \
ADMIN_JWT_SECRET=audit-test-secret-for-offline-checks \
.venv/bin/python -m pytest -q
```

**Result: NOT VERIFIED.** The process produced no pytest output and was interrupted. A diagnostic retry with plugin auto-loading disabled and Python import timing also produced no output and was stopped.

Evidence separating interpreter startup from test behavior:

- `backend/.venv/bin/python` is a symlink to `/opt/miniconda3/bin/python`.
- Running that interpreter with `-I -S -c 'import sys; print(sys.version)'` exceeded an eight-second subprocess timeout. This does not import the application or pytest.
- `/opt/anaconda3/bin/python` starts and reports Python 3.14.6, but lacks `fastapi`, `pgvector`, and `openai`, so it is not a complete substitute environment.
- No dependencies were installed and no virtualenv was rebuilt during this documentation change.

The backend suite is neither reported passing nor reported failing. Restoring a supported backend environment and executing the suite is a Phase 0 prerequisite. The underlying reason for the virtualenv interpreter hang was not established.

## Static review and diagrams

- Reviewed tracked dependency/test/CI files and the main frontend/backend boundaries listed in the audit.
- Counted source lines and backend docstrings directly from files/AST; metrics are tied to the baseline commit.
- Rendered all three `.puml` files through Kroki's PlantUML SVG endpoint and checked successful responses. `target.png` is also provided for preview.
- Visually inspected the target PNG for readable labels, boundaries, and arrows.
- The renderer received only schematic module names and control-flow descriptions, not application source, keys, personal profile content, or tribute data.
- Local document links, XML/SVG structure, and whitespace are checked before handover. These checks do not replace implementation tests.
- A separate planning review spot-checked the audit against source and identified two ambiguities in the proposed indexing design. The documents now require validation and the pending-state write in one locked transaction, and distinguish pending-operation completion from retrieval eligibility.

## Not performed

- Live database queries, production settings inspection, migrations, model calls, deploys, commits, or pushes.
- Browser regression testing, PostgreSQL concurrency testing, security penetration testing, or runtime performance benchmarking.
- Runtime refactoring or bug fixes. All audit recommendations remain proposed work.

## Phase 0 follow-up — 2026-11-25

The audit results above are historical. See [PHASE0.md](PHASE0.md) for the recovered
source, clean test environment, passing offline/backend/browser checks, and the
PostgreSQL/CI gates that remain open. No live service or deployment was changed.

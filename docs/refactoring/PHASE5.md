# Phase 5 — Hardening and operations

This phase implements RF-09, RF-10 and RF-11 from the [refactoring PRD](PRD.md). It builds on migration `0010_ai_index_revision` and uses the existing rate-event table for login and submission allowances.

## Configuration and admin sign-in

The backend defaults to production. Use `APP_ENV=development` in local dotenv files. The checked-in examples contain development settings. The Docker Compose stack publishes its ports on loopback and takes credentials from the root dotenv file.

| Setting | Production use |
| --- | --- |
| `DATABASE_URL` | Explicit PostgreSQL connection for this deployment |
| `ADMIN_EMAIL` | Current administrator's sign-in email |
| `ADMIN_PASSWORD_HASH` | Scrypt hash generated with the command below |
| `ADMIN_JWT_SECRET` | Existing strong signing key or a new dedicated random key of at least 32 bytes |
| `RATE_LIMIT_HMAC_SECRET` | Independent random key of at least 32 bytes for hashed login and submission identifiers |
| `AI_SAFETY_HMAC_SECRET` and `OPENAI_API_KEY` | Required when `AI_CHAT_ENABLED=true`. Use a separate random HMAC key of at least 32 bytes. |
| `CORS_ALLOW_ORIGINS` | Accepted frontend origins for the deployment |

From `backend/`, run `python -m scripts.hash_admin_password` in an interactive terminal. Use your current password if it meets the command's requirements. Otherwise, choose a new one and save it in your password manager. Insert the emitted value into the backend secret settings. Use single quotes around the value in a dotenv file so Compose preserves the dollar separators. Host dashboards that accept literal values take the hash without surrounding quotes.

The browser login and bearer-token response stay the same. Production verifies the configured hash, and local environments can use the development password when a hash is absent. The hash takes precedence whenever configured. A change to the signing key or admin email requires signing in again.

## Rollout and recovery

1. Prepare the new secret values and confirm the administrator can retrieve the intended password. Keep the original password available in the password manager during the cutover.
2. Rehearse the settings on a private preview with a disposable database. Apply migration `0010` and verify sign-in, a protected read and a public submission. Verify client addresses at the trusted ingress before relying on the production network allowances.
3. For the production release, use the [Phase 4 migration and cutover sequence](PHASE4.md#verification-and-rollout) and start Uvicorn with `--no-access-log --ws none` as the supplied image does.
4. If access fails, inspect the startup error for the failing setting name. Generate a fresh hash from the intended password and update the backend's `ADMIN_PASSWORD_HASH`; restart, then sign in once the login window allows it. Keep the configuration in production mode during recovery. Store only the hash in the Phase 5 production configuration after validating sign-in.

Uvicorn's trusted proxy settings determine the address available to the API. Set `FORWARDED_ALLOW_IPS` to the actual ingress addresses or networks if your deployment needs forwarded addresses. A shared proxy address means clients share the corresponding allowances. The application uses the ASGI client address supplied by the server.

## Public request allowances

- Login allows 10 requests per observed client address per 15 minutes by default. Successful and unsuccessful credential checks consume the same allowance across both aliases.
- Submission allows 20 validated-body attempts per client address per hour across all four aliases. An attempted insert consumes allowance even when a later rule rejects it.
- Both windows return 429 after the allowance is exhausted. Environment controls `ADMIN_LOGIN_LIMIT` and `SUBMISSION_LIMIT` adjust their counts. Network values are stored as scoped keyed digests. PostgreSQL serializes count and insert for a digest across workers.
- A process permits up to two concurrent password checks. During saturation, further checks get 503 after the attempt has consumed its allowance.

## Logs and builds

The API request logger emits JSON with a generated request ID, method, route template, status, duration and safe error code. The response exposes the ID as `X-Request-ID`. Streaming keeps its existing delivery format and reports terminal errors as `stream_failed`. Unhandled failures receive a generic message and a correlating request record. Ingress, hosting logs and CORS preflights have their own handling.

Backend Docker and CI use CPython 3.14.6 and exact runtime dependency pins. The test lock references the runtime lock and adds the test tools. The frontend uses Node 22.20.0 and `npm ci`. CI runs the locked backend and frontend suites, builds both images, and runs the [dedicated disposable PostgreSQL gate](PHASE0.md#run-the-explicit-postgresql-gate).

The lock files pin versions and rely on the configured package registry. Run the tests and both image builds after changing either lock. Local and CI verification results are recorded in [PHASE5_PROGRESS.md](PHASE5_PROGRESS.md).

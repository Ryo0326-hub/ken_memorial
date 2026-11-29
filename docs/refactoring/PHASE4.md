# Phase 4 — Transactions and AI governance

This phase implements RF-07 and RF-08 in the [refactoring PRD](PRD.md). The branch includes the previous phases on the original Git history. The Phase 3 tree matches the reviewed checkpoint.

## Tribute moderation and indexing

[PlantUML sequence](diagrams/phase4-indexing.puml)

1. Lock the tribute row and read its current consent, visibility and moderation state. Validate an explicit inclusion or reindex request before changing the row. An invalid request returns 409 with the original record intact.
2. Apply the accepted moderation or AI changes and increment the tribute's index revision in the same commit. Delete superseded chunks before starting an embedding request. Existing chunks with matching text hashes and embedding model can be reused. An operation that needs embeddings commits the `pending_review` state with no eligible chunks.
3. Generate embeddings outside the database transaction. Lock the row again before saving results. Commit the replacement chunks and `included` status together only if the revision, pending state and authorization still match.
4. Discard both successful and failed provider responses if a later edit, hide, withdrawal, exclusion or reindex request changed the revision. A failed provider call for the current revision stores a fixed retry message and `index_error`. The admin response uses that same safe message for legacy errors.

The approval handoff continues to use reviewed public content when an opted-in tribute has no separate sanitized text. Clearing previously reviewed text excludes the tribute from AI use. The **Include & index** action can include it again with new reviewed text. **Retry indexing** operates on the current saved sanitized text. The moderation editor sends only changed fields, so an ordinary save preserves consent and visibility changes made after the form loaded. Concurrent retry requests can each call the provider, with only the latest accepted revision eligible to commit.

A failure before the first commit rolls back the moderation action and chunk changes. A final database write failure rolls back chunk insertion and leaves the accepted revision pending. An administrator can retry the pending operation using the saved text.

## Provider and concurrency boundaries

| Workflow | Boundary |
| --- | --- |
| Provider composition | The API injects a lazy factory. Services use embedding and chat protocols. The OpenAI SDK stays in the adapter. Fixed safety replies avoid provider construction. |
| Chat profile | Each admitted turn uses the profile version selected at admission. Activated and archived profile contents remain immutable. Chat checks input, output and source IDs before releasing answer text. |
| Persona writes | PostgreSQL transaction advisory lock per schema serializes version allocation, draft editing, activation and imports. The unique version and single-active constraints remain in place. |
| Chat allowance | PostgreSQL transaction advisory locks cover both private hashed keys in numeric order. Count and record both windows in one transaction. Accepted requests consume allowance before generation. |
| Tribute writes | A PostgreSQL row lock combines moderation and chunk invalidation. A new lock and revision check serialize completion with later commands. |

The lock coordination assumes the application's default PostgreSQL isolation level, Read Committed. SQLite tests exercise state transitions, and PostgreSQL tests exercise lock behavior across sessions.

## Verification and rollout

- Offline backend and frontend checks, including failure injection and OpenAPI comparison, are recorded in [the verification log](PHASE4_PROGRESS.md).
- The PostgreSQL suite in the [local runbook](PHASE0.md) covers fresh migrations and vector retrieval as well as parallel profile writes, both shared rate-limit keys and exclusion during an embedding call.
- Migration `0010_ai_index_revision` adds a non-null revision with default zero. Apply it before starting the Phase 4 backend. Drain older moderation, persona and chat admission requests when switching versions so every writer follows the same locks and revision protocol.
- If rolling back the application, allow Phase 4 requests to finish first. The previous backend can read the schema with the added column. Leave the column in place for a subsequent rollout.

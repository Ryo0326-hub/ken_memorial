# Execution ledger — docs/superpowers/plans/2026-11-25-phase1.md

- Base: recovered Phase 0 `9044972`; original checkout still cloud-evicted. Phase 0 source retained; Phase 1 branch isolated in the same temporary working copy for tool execution.
- Ruling: Keep backend contracts and session behavior intact, and leave page/state/NDJSON decoding extraction to Phase 2 — this phase addresses transport and wire DTOs — cost if wrong: pre-existing state races remain until their dedicated phase.
- Ruling: Keep canonical `memory_recollection` in DTOs and wall records, with no layout branch added; legacy aliases map once on ingress and colors/pens are adapted to the current palette — ADR 0001 and PRD preserve UI — cost if wrong: users still lack a separate memory editor/view until product approval.
- Ruling: Use the same protected-call 401/403 handler across admin UI and governance panel; keep login errors independent — both old consumers called logout on denied protected requests — cost if wrong: error text in the unmounted governance panel is now consistent with moderation.
- Ruling: Preserve broad submission receipt type separately from public reads — server still returns its full Tribute DTO to submitters — cost if wrong: receipt remains broader than needed until a later API contract decision.
- Ruling: Improve error handling at shared transport and catch rejected governance mutations — chat validation arrays previously yielded unusable messages and activation/review network errors could escape handlers — cost if wrong: users see more specific server error text than before. No auto retry or runtime schema-validation dependency added.

## Tasks

1. Transport: complete. New transport suite initially failed due to missing module; chat validation-array regression failed before migration. After implementation both passed. Covers abort during fetch/body read, HTTP status, auth, headers, non-JSON and stream success.
2. DTO and adapters: complete. Adapter tests initially failed due to missing module, then passed. TypeScript privacy assertions and server field review pass; wall styling and aliases covered without mutating source DTO.
3. Feature APIs and consumer migration: complete. All eight source fetch sites now use one shared fetch entry. Frontend tests 44 passed, including admin/login/governance/chat feedback and cancellation. App, AdminAiPanel and KenChatPage retain existing rendering/state logic.
4. Verification/handoff: implementation and available verification complete; browser and PostgreSQL gates blocked. Backend 95 passed (2 PostgreSQL deselected); production and baseline build pass; Playwright cannot start preview (`listen EPERM`). An alternate completely offline Chromium launch also failed at macOS Mach-port bootstrap with permission denied; no further browser attempts. PostgreSQL/hosted CI remain unverified from Phase 0.

Review commit: `71d3aed`. No application backend edits or production effects.

## Final review and fix pass

Fresh reviewer verdict: ready with one fix; no critical findings. Reviewed transport, server DTOs, commands, auth and stream/feedback behavior.

- Important: HTML proxy errors previously rendered a full document in newly migrated consumers. Added failing error-body tests for HTML and mixed-case JSON MIME; normalized MIME and returned fallback for HTML. RED -> GREEN. Preserved status, plain-text and problem+json handling, cancellation.
- Minor: redundant wall color normalization after projection. Removed redundant calls and narrowed CSS style helper to WallNoteColor; existing style/display tests and build pass.
- Declined to judge: stale/malformed stream state and dedicated memory UI are separate future requirements; browser/PG/CI/upstream applicability remain unverified. These are retained as explicit phase boundaries, not assumed passing.
- Final verification: 47 frontend tests and 95 backend tests passed; TypeScript, production and baseline builds, browser config type-check passed. Both local browser execution approaches blocked by sandbox.
- Ruling: preserve branch and provide an incremental and combined patch against recovered baselines — original checkout remains cloud-evicted — cost if wrong: upstream or unreadable unstaged changes require deliberate patch reconciliation.

# Execution ledger — docs/superpowers/plans/2026-11-25-phase2.md

Base: `975540e` (Phase 1 recovered checkout). Original Git config and source files still cloud-only. The isolated branch uses the existing recovered ancestry. No backend changes, dependencies, deployments or provider requests.

## Decisions

- Ruling: retain current routing and markup while extracting pages and feature-owned hooks — no new routing or state library necessary — cost if wrong: basic route machinery remains local instead of using a routing framework.
- Ruling: fix stale query/session/chat work as part of extracting request ownership; guard commands against overlap and do not treat side-effecting request cancellation as rollback — cost if wrong: in-flight operations temporarily disable the corresponding controls and a server mutation already received may still complete after leaving a page.
- Ruling: validate NDJSON at runtime, keep progressively displayed deltas provisional until a valid terminal final and EOF — server output checks still occur before the first delta — cost if wrong: malformed or unfinished streams are explicitly rejected and require retry instead of appearing completed.
- Ruling: require a fresh report draft/attachment choice when cancelled or reset, keep quick ratings separate, and retire old feedback callbacks — privacy contract — cost if wrong: previous unsent report drafts are no longer prefilled after intentional cancel/reset.
- Ruling: ignore retired photo reads and do not treat optional style preference storage failure as submission failure — server success remains authoritative — cost if wrong: the optional local style override may be unavailable, while persisted tribute styling remains intact.
- Ruling: split CSS into ordered contiguous groups, preserving cross-feature responsive blocks and dormant feature CSS — browser visual gate is blocked, exact original rules and built CSS can still be demonstrated — cost if wrong: some responsive selectors remain shared rather than being reorganized by ownership.
- Ruling: preserve the recovered phase checkouts and verified patches — original source remains cloud-evicted — cost if wrong: unresolved original unstaged differences require deliberate reconciliation before applying.

## Tasks and evidence

1. Characterization: five initial UI regressions RED (older wall/admin list overwrites, stale chat completion, malformed final, reused report consent). Stream module tests initially failed because the extracted decoder did not yet exist.
2. Pages/wall/submission: complete; App 33 lines, standalone layout/navigation/session; extracted wall/reader/photo and submission state, navigation/dialog/form tests passing.
3. Moderation/governance: complete; distinct queue/editor/AI controls, typed patch transform, hooks, session-bound auth. Old login/write responses and stale query regressions pass.
4. Chat: complete; independent decoder/history and lifecycle hook, focused view components. Tests include grouped/split UTF-8, malformed/missing terminal, cancelled read, reset/late feedback, fresh consent and reduced motion. Five initial UI regressions GREEN.
5. CSS: complete in separate commit; 12 parts exactly reconstruct original stylesheet and the built CSS hash matches Phase 1. No CSS declarations or URLs changed.
6. Available verification and handoff: 95 offline backend tests passed (2 PostgreSQL deselected); 83 frontend tests, TypeScript, builds and browser config checks pass. Current Headless browser suite failed before running at preview bind `listen EPERM`; prior standalone launch was denied Mach-port bootstrap. PostgreSQL/hosted CI remain open from Phase 0.

## Final review

Review of `975540e..dfb342d`: no critical issues; ready with fixes to two important and one minor finding. Reviewer independently verified CSS reconstruction and compiled hash, route/payload parity and stream lifecycle.

- Important: rating and report shared one pending key, silently dropping reports. Failing deferred-overlap test reproduced; independent operation keys and visible pending controls now pass. Draft stays until its report completes.
- Important: failed parallel governance request left a companion live after controller reference removal, permitting late auth redirect after navigation. Failing deferred-sibling test reproduced; abort failed query group before releasing reference. GREEN.
- Minor: repeated click on already-open report erased its draft. Reproduced RED, made opening the same request idempotent, GREEN. Cancel/reopen still requires fresh consent.
- Reviewer declined desktop/mobile/native browser rendering, PostgreSQL/hosted CI/provider behavior and original upstream applicability. These remain open and are not inferred from static/offline results. No new reviewer required after the single test-backed fix pass.

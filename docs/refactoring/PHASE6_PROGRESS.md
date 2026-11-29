# Phase 6 execution record

| Task | Evidence |
| --- | --- |
| Measure baseline | Built Phase 5 from its lock and ran the synthetic loopback workload. Captured the original import graph and query widths. |
| Remove confirmed unused code | Traced the four removed UI components and the animation package to the tracked entry points. Kept the legacy DTO and stored decorations. |
| Split secondary routes | Manifest proves admin moderation and chat are deferred. React coverage exercises fallback and route download failure. |
| Narrow public projections | Three SQL result-width cases failed against Phase 5 and passed after selecting the public DTO fields. Image flag edge cases and public HTTP shape pass. |
| Complete handover | Architecture walkthrough, PlantUML source, decisions, reproducible measurements and release gates are documented. |
| Verify | Clean frontend build and offline regression suites pass. Production OpenAPI matches baseline. PostgreSQL, Chromium and Docker execution remain open. |

## Decisions

- Ruling: Use the synthetic loopback workload for reproducible comparative timings. Production latency and PostgreSQL query plans remain unmeasured.
- Ruling: Retain legacy data, assets and CSS while deleting confirmed orphan source. Stored memory recollections continue to render in the current wall.
- Ruling: Load chat and the moderation dashboard on demand. This reduces public entry bytes and moves a separate request to each secondary route.
- Ruling: Keep the narrower projection for the data boundary and result width. The measurements do not support a latency improvement.
- Ruling: Retain the current admin bearer-session contract for this release. The ADR documents the cross-origin migration considerations.

## Final review

The local setup now pins database targets for migration commands. Verified with Compose rendering against a synthetic dotenv that pointed to a hosted database. The PostgreSQL fixture is shared with a guarded staging benchmark mode. The Phase 5 and Phase 6 loopback comparisons passed on SQLite. PostgreSQL staging timing and concurrency still require the disposable test service.

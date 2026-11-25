# Phase 1: frontend transport and wire contracts

Date: 2026-11-25. Implements PRD RF-03, RF-04 and the relevant RF-12 documentation; addresses audit C03 and C06. The Phase 0 baseline and ADR 0001 remain in force.

All production frontend Fetch calls now pass through one HTTP boundary. Endpoint methods and body shapes live alongside their feature types. UI state, browser storage, request orchestration and the incremental chat decoder remain in their existing components until the next extraction phase.

```mermaid
flowchart TD
  UI["App: wall and moderation"] --> T["Tribute API"]
  UI --> A["Admin API"]
  G["AI governance panel"] --> A
  C["Chat page and decoder"] --> Q["Chat API"]
  T --> H["Shared HTTP transport"]
  A --> H
  Q --> H
  H --> B["Existing FastAPI routes"]
```

PlantUML source for the more detailed architecture: [phase1-transport.puml](diagrams/phase1-transport.puml). The earlier current/target diagrams remain historical baseline and proposed architecture respectively.

## Ownership and usage

| Module | Responsibility |
| --- | --- |
| `frontend/src/lib/http.ts` | Resolve API base, merge headers, serialize JSON, retain HTTP status, decode string/object/array validation and non-JSON errors, pass cancellation through. `requestResponse` returns the unread body; `requestJson<T>` decodes successful JSON; `requestVoid` checks success without requiring a body. |
| `features/tributes/types.ts` | Canonical server enums, exact public read DTO, full admin DTO, separate submission receipt and request, wall-specific styling types. |
| `features/tributes/adapters.ts` | Normalize older tribute aliases/defaults once on ingress. Project historical colors and pens into the active UI palette without modifying a canonical server object. |
| `features/tributes/api.ts` | Wall listing, explicit image-light query, submission and image URL. |
| `features/admin/{api,types}.ts` | Login, moderation, persona and feedback requests, AI memory commands and typed PATCH data. Protected calls bind a token and unauthorized callback; storage remains owned by App. |
| `features/chat/{api,types}.ts` | Configuration, message request, stream events and feedback DTOs. Stream calls return a raw response and forward `AbortSignal`; the page still owns decoding and presentation. |

Signatures represent the client/server contract at compile time. They are not runtime validation of arbitrary JSON. The backend remains the authority for validation and public serialization; Phase 0's HTTP allowlist tests remain in place.

## Compatibility decisions

- `message` and `memory_recollection` are real wire types. The legacy aliases `birthday` and `yearly_letter` are accepted at ingress and normalize to `message`. True memory recollections retain their canonical type and decorations. The wall still uses the same message layout; no retired editor or route is revived.
- The backend permits `sunshine`, `blossom`, `sky`, `mint`, `lavender` and `gel` pen style. Wall display maps historical styles to the existing palette, separately from the wire contract. Admin DTOs retain the actual server values.
- Public reads have no contributor-private, moderation or AI-review fields in the TypeScript DTO. Successful POST receipts still use the broader backend `Tribute` schema; no server response changes are made here.
- The shared decoder intentionally makes chat and AI-governance validation errors readable, falls back to a concise message for HTML proxy error documents, and catches network rejection in activation and feedback review handlers. Protected 401/403 invokes the existing logout callback and throws a consistent session-expiry error. Login/public 401/403 retains its own response message. No session-storage migration or new retry behavior is introduced.
- Explicit null versus omission is preserved in PATCH/JSON serialization. Commands that previously ignored success bodies still do so. Chat accepts NDJSON without premature JSON decoding. Report text is attached only with the existing explicit opt-in.

## Verification on the recovered Phase 0 snapshot

| Check | Result |
| --- | --- |
| Backend offline (`python -m pytest -q`) | 95 passed; 2 PostgreSQL tests deselected |
| Frontend (`npm test`) | 47 passed across 7 files (was 8 across 2 files) |
| Production (`npm run build`) | TypeScript and Vite passed; compile-time privacy checks pass |
| Browser configuration TypeScript check | Passed |
| Playwright (`npm run test:e2e`) | Build succeeded; preview server blocked by `listen EPERM` on 127.0.0.1:4173, so no Phase 1 browser cases ran. Standalone offline Chromium launch also denied Mach-port bootstrap |
| PostgreSQL, hosted CI | Phase 0 gates remain unverified; no backend application or migration changes in Phase 1 |

New tests cover headers/base URL, error shapes/status, network and body-read cancellation, untouched NDJSON/empty command success, taxonomies and privacy typing, admin null patch/quick action, login retry, persona draft/edit/activation/review, memory command payloads, image URLs, chat error/retry/cancel and feedback consent. The validation-array UI regression was observed failing before the transport replacement and passes afterward. Existing UI tests still pass. A fresh reviewer found HTML error-body display and redundant wall-color normalization. Both were corrected; regression tests for HTML status/fallback and case-insensitive JSON MIME handling failed before the fix and pass afterward.

Bundle reference: JS 205.51 kB (64.97 kB gzip), CSS 50.14 kB (12.34 kB gzip). Phase 0 JS was 205.30 kB (64.75 kB gzip); CSS unchanged. This is a maintainability refactor, not a performance optimization. Source still emits the existing Vite future native-loader warning.

The existing Phase 0 browser images are reference artifacts only; fresh screenshot comparison requires a runtime permitted to start the preview server. No production deployment or data change occurred.

## Handoff

Work is based on the recovered Phase 0 snapshot (`9044972`), not a directly mergeable upstream commit. The original checkout still contains cloud-evicted files. The Phase 1 isolated source is saved at `.worktrees/phase1`. The incremental `phase1.patch` applies to the Phase 0 checkout; `phase0-phase1.patch` combines both phases against the recovered pre-Phase-0 snapshot `af2eeda`. Compare with any original working changes and check patch applicability before applying to a restored normal branch. The Phase 0 checkout is retained.

Phase 2 can extract navigation, page components and hooks while retaining the transport and DTO boundaries. Stale-request protection, stream-decoder extraction and full chat state handling remain RF-05/Phase 2 work. The revised browser and PostgreSQL/CI gates remain open and must be accounted for before adoption.

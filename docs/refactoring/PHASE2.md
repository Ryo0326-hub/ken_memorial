# Phase 2: frontend module boundaries and request lifecycle

Date: 2026-11-25. Implements RF-02, RF-05 and the relevant RF-12 documentation (audit C05). Builds on Phase 1 `975540e`; no backend application, endpoint, migration or provider-policy change.

The app entry is now 33 lines (Phase 1: 1,514). `KenChatPage.tsx` is 90 lines (was 510). Page markup, feature state, wire transport, presentation adapters and storage have assigned owners. Large UI pieces have focused props rather than reaching into unrelated pages. No new runtime dependencies.

```mermaid
flowchart TD
  App["App and navigation"] --> P["Pages and layout"]
  P --> T["Tribute hooks and views"]
  P --> A["Admin hooks and views"]
  P --> C["Chat hook and views"]
  T --> API["Typed feature APIs"]
  A --> API
  C --> API
  API --> H["Shared HTTP transport"]
  H --> B["FastAPI"]
```

PlantUML sources: [frontend boundaries](diagrams/phase2-frontend.puml) and [chat lifecycle](diagrams/phase2-chat-lifecycle.puml).

## Module ownership

| Module | Responsibility |
| --- | --- |
| `App.tsx`, `app/navigation.ts`, `components/SiteLayout.tsx` | Route composition, History API/popstate, header/footer. Preserve existing aliases and path normalization. |
| `pages/` | Home, submission, guidelines, login, moderation dashboard, chat and unknown-route composition. |
| `features/tributes/useTributes.ts`, `components/` | Author filter request lifetime, current wall cards, full-message dialog, image viewer, message form controls. |
| `features/tributes/useSubmission.ts`, `imageFiles.ts`, `stylePreferences.ts`, `noteStyles.ts` | Draft, submission lifecycle and image validation/reader revisions; existing appearance and preference key. |
| `features/admin/useAdminSession.ts` | Existing local token key, login/logout and session-bound callbacks. |
| `features/admin/useModeration.ts`, `moderationForm.ts`, `components/` | Queue/selection, PATCH conversion, moderation editor and AI consent controls. |
| `features/admin/useAdminGovernance.ts`, `components/{AdminAiPanel,PersonaEditor,FeedbackQueue}.tsx` | Profile draft, activation, feedback and editor state. |
| `features/chat/useKenChat.ts`, `history.ts`, `stream.ts`, `validation.ts` | Disclosure, active request, session history, checked NDJSON framing and feedback lifecycle. |
| `features/chat/components/` | Notice, transcript/source cards, loading indicator, composer and report. |
| `styles.css` + partials | Ordered stylesheet entry; existing source rules distributed across shared layout/content/buttons/motion and feature styles. |
| `lib/http.ts` and feature APIs | Phase 1 transport contracts, with an additional cancellation check after fetch settles. |

## Lifecycle rules and deliberate corrections

- Wall and moderation list requests have abort controllers; late results cannot overwrite the newer filter or clear loading state. A moderation write refreshes the current filter. In-flight commands prevent duplicate overlapping moderation or governance writes. Existing queue reload selection behavior is preserved. A failed parallel governance load aborts the other request before releasing its controller.
- Login is abandoned when leaving its page. Logout/authorization callbacks are bound to the session that created them, so a late 401 from a retired request cannot invalidate a new login. The original session storage strategy and all protected endpoint contracts remain.
- Only the latest selected file may update the submission photo. Clearing or successfully submitting a form invalidates pending reads. Optional style preference storage failure no longer disguises a successful server submission as failure.
- One active chat request owns a controller and pending assistant ID. Cancel, reset and unmount retire that identity before aborting; stale completion, errors and `finally` blocks cannot alter the new conversation. The decoder validates UTF-8, JSON record shapes, grounding mode, source fields and the unique terminal final. Blank lines, CRLF, grouped records and a final line without newline are accepted. The reader is released on all paths. Checked server deltas retain progressive reveal; the assistant turn becomes completed only on a valid final followed by EOF. Failed or cancelled pending text is removed and not saved as an answer.
- Retain existing session-only history length (24 turns), request context length (8 turns), disclosure/version keys, retry, source cards, and reduced-motion handling. Reset clears session identity/history/report state and retires old feedback completions. Reopened reports require fresh attachment consent; ordinary ratings do not send unsent report drafts or conversation text. Distinct rating/report operations can complete independently, pending controls are disabled, and re-clicking an open report does not erase its draft. No new server retention or provider data is introduced.

These are request correctness and privacy fixes alongside extraction, not a layout redesign or backend service change. Inactive memory-paper components are retained (ADR 0001).

## CSS extraction

The original 3,376-line stylesheet was split into 12 contiguous rule groups. Its original 66,285 bytes are exactly reconstructed by concatenating imported partials in order (original SHA256 `d413feb2849ed573ee52b89c3cff3ebe94e87604ad7251e7c10af047a5281821`). Cross-feature responsive sections remain together where moving them would change cascade order. Asset URLs and all selectors are unchanged. Built CSS SHA256 before and after split: `8a7651526b127f47ab44cd52af9982a11e58fb77a2d647b1e7336a3f7cbc344b`. Production stylesheet bytes match exactly, including the existing media queries; this is not a substitute for visual browser testing.

## Verification

Five UI regression tests failed before implementation (late wall/admin results, old chat request after reset, malformed final, reused report consent) and pass after it. The new stream suite separately checks invalid events, terminal order, UTF-8 boundaries and reader cancellation. Navigation/modal/photo/consent, old admin session, login abandonment, feedback, reduced-motion and pending-read tests extend the earlier baseline. A fresh review identified two important issues (overlapping rating/report requests and an unretired companion governance load) and one minor report-draft reset. All three were reproduced by failing tests and corrected. History tests verify completed-turn limits and corrupted-record handling.

| Check | Result |
| --- | --- |
| Frontend tests | 83 passed across 10 files (Phase 1: 47) |
| TypeScript, production and baseline builds, browser config type-check | Passed |
| CSS reconstruction / compiled bytes | Exact match |
| Backend offline tests | 95 passed; 2 PostgreSQL tests deselected |
| Browser desktop/mobile | Build succeeded; preview server blocked by `listen EPERM` on 127.0.0.1:4173; no Phase 2 browser cases ran |
| PostgreSQL and hosted CI | Still unverified from Phase 0; no backend changes |

JS: 214.17 kB (67.61 kB gzip), versus Phase 1 205.51 kB (64.97 kB gzip). CSS unchanged at 50.14 kB (12.34 kB gzip). No runtime performance claim. Existing future native-loader warning remains.

## Handoff

The original checkout remains cloud-evicted; implementation continues in recovered snapshot history. Phase 2 is isolated at `.worktrees/phase2`; `phase2.patch` is incremental against `975540e`, and `phase0-phase2.patch` combines the three implementation phases against `af2eeda`. Verify against the restored original working copy before adopting. Phase 0 and Phase 1 isolated checkouts are retained. No deployment or live service interaction.

Phase 3 can extract backend persistence boundaries (RF-06). The browser and real database/CI verification gates must still be accounted for before adoption.

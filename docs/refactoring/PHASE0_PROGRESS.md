# Execution ledger — plan: docs/superpowers/plans/2026-11-25-phase0.md

## Setup

- Original source commit from the resident reflog: `8a619ae766808ab2068b6f3a4e6ba0b9f50036b9`.
- 55 tracked files were readable; 71 were cloud-only and recovered from indexed Git blobs. All 126 tracked files were recovered. Prior refactoring documents were copied too.
- Original Git config/ref/commit object could not be read; a normal worktree could not be created. The original checkout is untouched.
- Ruling: Use a separate recovered checkout at `.worktrees/phase0` with a local snapshot commit (`af2eeda`); do not present its synthetic ancestry as upstream history. Cost if wrong: unreadable unstaged edits may differ, so the final patch must be checked against the restored original before application.
- Ruling: Treat “first implementation phase” as Phase 0, as recommended in the previous handoff. No structural refactor is authorized by this phase's scope.
- Ruling: Preserve the current memory-recollection display mapping as a compatibility baseline, not proof that the old design was intentional. This avoids guessing a product change.
- Pre-flight: Task 2 consumes Task 1's HTTP fixtures; Task 3 consumes existing app APIs through explicit fakes; Task 4 reuses backend model/retrieval code but runs migrations on a separate disposable database.
- Docker daemon access is denied in the current execution sandbox. Do not attempt to bypass that restriction; integration verification must be reported separately if no permitted PostgreSQL runtime is available.

## Tasks

- Task 1: complete. Clean virtualenv and isolated configuration; final offline suite: 95 passed, 2 deselected. Network guard verified.
- Task 2: complete. Real HTTP contracts across both prefixes and submission aliases pass with the complete offline suite.
- Task 3: complete. 8 React tests, production build, 2 desktop/mobile Playwright checks passed. Four synthetic screenshots captured.
- Task 4: implementation complete; verification partial. PostgreSQL service, guarded integration tests, CI, lockfiles, ADR and run guide written. PostgreSQL execution, Docker build and hosted CI remain unverified. Final review completed; fixes recorded below.

## Execution decisions and evidence

- Ruling: Run tools from a temporary copy and synchronize reviewed source back to the isolated checkout — npm stalled under the cloud-backed path — cost if wrong: copies can diverge, so compare changed file hashes during handoff.
- Ruling: Use Vite 8.3.8 / React plugin 6.3.0 / Vitest 5.1.2 and Node 22.20.0 instead of Vite 5 / Vitest 2 — npm reported critical advisories in the older test stack — cost if wrong: build compatibility can regress; React tests, production build and browser checks pass, Docker build remains unverified. npm audit reports zero vulnerabilities.
- Ruling: Characterization tests may pass immediately because they capture existing behavior — no application behavior is being fixed — cost if wrong: weak tests might miss regressions; final review checks their assertions.
- Ruling: Keep the task ledger in docs rather than generated scratch briefs — recovery required a nonstandard isolated snapshot; tasks and decisions remain reviewable — cost if wrong: less automated bookkeeping.
- Ruling: Report PostgreSQL and CI verification as open gates — Docker socket access was denied and native initdb failed with shared-memory Operation not permitted — cost if wrong: PostgreSQL-specific defects remain possible until the explicit suite passes.
- The initial frontend tests passed on Vitest 2, then all 8 tests and the build passed again on Vitest 5/Vite 8.
- Integration fixture inspection corrected URL percent interpolation and avoided the migration's seeded draft version 1 so uniqueness checks target the intended index. These are unexecuted PostgreSQL test corrections, not claimed runtime fixes.
- Existing Vite config emits a future native-loader warning for __dirname; the current build succeeds.

## Final review and fix pass

- Fresh reviewer inspected af2eeda..103f797. Review verdict: fixes required before adoption.
- Fixed libpq redirection: hostile PGHOSTADDR/PGSERVICE/PGOPTIONS test failed before sanitization, then passed; all PostgreSQL connection paths pin loopback.
- Fixed public-schema fallback: socket-free fixture regression failed on an attempted CREATE before preflight; now refuses populated public schema before writes. Migrated table ownership is additionally asserted.
- Fixed browser isolation implementation: external-request diagnostic regression reproduced RED; moved to isolated preview config, context request/WebSocket guards and explicit static/known-resource policy. Final GREEN browser run is BLOCKED by listen EPERM after session permission change. Earlier original two browser tests passed.
- Strengthened vector-order assertion with two queries producing opposite rankings while both rows meet threshold. PostgreSQL runtime verification remains BLOCKED, not claimed GREEN.
- Characterized submission receipts separately with four tests and clarified the PRD's read-versus-receipt contract. No response DTO changed.
- Final: minor (deferred): advertised Node range includes odd releases excluded by Vitest; verified runtime remains pinned to Node 22.20.0.
- Final: minor (deferred): add second-draft PostgreSQL assertion to prove active-only uniqueness.
- Final: Ruling: leave the final browser and PostgreSQL gates explicitly open rather than bypass sandbox restrictions — source and offline tests remain reviewable — cost if wrong: integration-specific defects may remain.
- Final: Ruling: keep submission receipt behavior compatible while documenting its broader DTO — narrowing requires a separate API decision — cost if wrong: callers continue receiving more fields than necessary.
- Final: Ruling: preserve the recovered isolated branch and provide a patch instead of merging synthetic history — upstream applicability requires restored files — cost if wrong: user must resolve original working-copy differences.
- Reviewer declined runtime PostgreSQL/Docker/CI outcomes, original upstream applicability, production visual equivalence and real iOS/restored memory UI. These remain explicitly unverified or outside the compatibility scope; none is implied by passing offline tests.

- Final config check found reducedMotion was not a top-level Playwright option. Moved it under contextOptions; standalone browser/config TypeScript check now passes.
- Final verification: 95 offline backend tests passed with hostile synthetic libpq settings; 8 React tests passed; production and baseline builds passed. Revised browser execution remains blocked.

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

- Task 1: complete. Clean virtualenv and isolated configuration; final offline suite: 89 passed, 2 deselected. Network guard verified.
- Task 2: complete. Real HTTP contracts across both prefixes and submission aliases pass with the complete offline suite.
- Task 3: complete. 8 React tests, production build, 2 desktop/mobile Playwright checks passed. Four synthetic screenshots captured.
- Task 4: implementation complete; verification partial. PostgreSQL service, guarded integration tests, CI, lockfiles, ADR and run guide written. PostgreSQL execution, Docker build and hosted CI remain unverified. Final review pending.

## Execution decisions and evidence

- Ruling: Run tools from a temporary copy and synchronize reviewed source back to the isolated checkout — npm stalled under the cloud-backed path — cost if wrong: copies can diverge, so compare changed file hashes during handoff.
- Ruling: Use Vite 8.3.8 / React plugin 6.3.0 / Vitest 5.1.2 and Node 22.20.0 instead of Vite 5 / Vitest 2 — npm reported critical advisories in the older test stack — cost if wrong: build compatibility can regress; React tests, production build and browser checks pass, Docker build remains unverified. npm audit reports zero vulnerabilities.
- Ruling: Characterization tests may pass immediately because they capture existing behavior — no application behavior is being fixed — cost if wrong: weak tests might miss regressions; final review checks their assertions.
- Ruling: Keep the task ledger in docs rather than generated scratch briefs — recovery required a nonstandard isolated snapshot; tasks and decisions remain reviewable — cost if wrong: less automated bookkeeping.
- Ruling: Report PostgreSQL and CI verification as open gates — Docker socket access was denied and native initdb failed with shared-memory Operation not permitted — cost if wrong: PostgreSQL-specific defects remain possible until the explicit suite passes.
- The initial frontend tests passed on Vitest 2, then all 8 tests and the build passed again on Vitest 5/Vite 8.
- Integration fixture inspection corrected URL percent interpolation and avoided the migration's seeded draft version 1 so uniqueness checks target the intended index. These are unexecuted PostgreSQL test corrections, not claimed runtime fixes.
- Existing Vite config emits a future native-loader warning for __dirname; the current build succeeds.

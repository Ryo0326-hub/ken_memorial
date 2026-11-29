# ADR 0001: Preserve current tribute rendering during refactoring

Date: 2026-11-25
Status: Accepted as the Phase 0 compatibility baseline

## Context

The backend accepts `message` and `memory_recollection`. Legacy `birthday` and
`yearly_letter` values normalize to `message`. The current frontend normalizes
incoming tributes into its message view, including memory recollections. Separate
memory styling components exist, but the active application does not expose the
full older memory experience.

## Decision

Preserve the current public experience during structural refactoring. Keep
backend types and persisted paper/decorations unchanged. Verify that an incoming
memory recollection remains readable in the current wall. Do not delete the
inactive components merely because they are inactive.

This is a compatibility decision, not a claim about the original design intent.
Restoring a dedicated memory editor/view is a separate product change requiring
its own behavior specification, fixtures and review. The shared transport/types
phase must represent the backend's actual DTOs without silently changing the UI.

## Consequences and evidence

- Existing visitors see the same wall and submission flow.
- The current limitation in memory-specific presentation remains.
- Characterization: `frontend/src/App.test.tsx`, memory-recollection test.
- Existing schema tests retain legacy aliases and memory validation.
- No data migration or stored-content rewrite is part of this decision.

## Phase 1 implementation

`frontend/src/features/tributes/adapters.ts` normalizes legacy aliases at ingress
and projects current wall styles, preserving true memory-recollection types in
canonical records. The wall continues rendering message cards for both types.
See [Phase 1](../refactoring/PHASE1.md) for the verification and test contracts.

## Phase 6 cleanup

A source reachability check found that the legacy paper editor, paper renderer and
detail dialog referenced each other without a live entry point. Their source was
removed in its own commit. The existing wall view, wire types, decoration assets
and persisted data remain available. Any new dedicated memory editor is a separate
product change under the original decision.

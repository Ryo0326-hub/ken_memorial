# Coding and documentation guidelines

**Status:** Proposed working standard for the refactor. Ryo selected purposeful documentation rather than comments on every executable line.

## Code ownership

- Organize frontend work by feature: tributes, admin, and chat. Pages compose; hooks coordinate state; components render; API modules handle transport-facing contracts.
- Keep HTTP routing/auth adaptation in backend routes, workflow policy in services, queries in repositories, and provider SDK calls in gateway adapters.
- Put shared code in a shared module only when multiple real consumers need it. Do not move unrelated helpers into a catch-all `utils.py` or `utils.ts`.
- Python modules use `snake_case.py`; React components use `PascalCase.tsx`; hooks use `useThing.ts`; frontend noncomponent modules use consistent `camelCase.ts`.
- Prefer a function for a pure transformation. Use a class for a dependency-owning service, repository, or gateway. Prefer composition and small Python protocols over inheritance hierarchies.
- Name operations by their responsibility: `approve_tribute`, `withdraw_ai_consent`, `list_public_tributes`; avoid vague managers/processors.

## Documentation standard

Every maintained production module needs a brief purpose and boundary description, except empty package markers or generated code. Document public/exported functions and classes, hooks, and any nontrivial internal helper. Explain parameters whose meaning is not obvious from types, return semantics, expected errors, side effects, transaction ownership, and privacy restrictions where applicable.

Use Python docstrings and TypeScript JSDoc for contracts. Inline comments explain intent, invariants, ordering, compatibility, or a measured optimization. Do not narrate obvious assignments, imports, JSX tags, or loops. Tests use descriptive names; add comments for unusual setup or the failure being prevented.

### Example contract (illustrative, not implemented)

```python
def include_memory(tribute_id: str, sanitized_text: str) -> IndexingResult:
    """Include an eligible tribute in the AI memory index.

    Rejects ineligible requests without changing stored state. Provider work
    occurs outside the database transaction. Eligibility and content revision
    are rechecked before indexed chunks become usable.

    Raises:
        TributeNotFound: The tribute does not exist.
        ConsentRequired: Explicit contributor consent is missing.
        TributeNotPublic: The tribute is not approved and public.
    """
```

### Useful invariant comment

```python
# Eligibility can change while embeddings are generated; recheck it under
# the write lock so a withdrawn memory cannot become retrievable again.
```

### Frontend contract example (illustrative)

```ts
/**
 * Reads checked answer events from the backend's NDJSON stream.
 * Preserves records split across network chunks and forwards cancellation.
 * A stream without a final event is incomplete, even when it contains text.
 */
```

For learning, write a short walkthrough of one complete feature/request flow with source links. Annotate selected difficult snippets line by line there if useful; do not duplicate the whole codebase into a commentary-heavy version. No comments/docstrings are required in lockfiles, generated output, or binary assets.

## Data and API rules

- Public and admin response DTOs are separate. Do not claim a public response contains fields removed by the backend's public schema.
- Client types describe wire values truthfully. Display adapters may intentionally map values, but must be named and tested.
- Validate external input at the boundary; do not trust JSON casts as runtime validation.
- Preserve explicit-null versus omitted-field semantics in patches.
- Use parameterized ORM queries. Route functions must not issue SQL, mutate ORM objects, or commit.
- Each service workflow documents its commit/rollback scope. Repositories may flush for generated values but do not independently commit.
- Do not hold a database transaction open across a slow provider call. Revalidate revision and eligibility before publishing provider-derived data.
- Use typed errors for expected failures. Translate them into HTTP status codes and safe messages at the API boundary.

## Frontend rules

- One API transport module owns base URL, common headers, and error decoding; feature API modules own endpoints and DTOs.
- Do not swallow abort signals. Ensure superseded requests cannot overwrite current state or clear a newer request's loading state.
- Browser storage access is isolated, versioned where needed, and tolerant of unavailable/corrupt storage.
- Effects have deliberate dependencies and cleanup. Keep pure derived values out of effects when possible.
- Preserve accessible labels, keyboard/focus behavior, reduced motion, and current responsive layouts during extraction.
- Change CSS ownership before changing visual behavior; preserve cascade order initially.

## Security and observability

- Production must reject placeholder secrets and missing mandatory settings. Local-only defaults must be explicit.
- Never expose DB/provider credentials to the frontend or include them in logs/tests/docs.
- Preserve server-side authorization on every admin route; frontend guards are only navigation aids.
- Treat tribute excerpts, user messages, and stored profile data as untrusted input to generation.
- Log stable event/error codes, route templates, status, durations, and correlation IDs. Avoid raw text, full URLs with queries, names, tokens, and raw network identifiers.
- Prefer structured stdout logs collected by the host. Add a syslog sink only when there is a documented operational consumer.
- Keep source allowlisting, consent checks, and complete output validation before stream delivery.

## Review and verification

- Every PR links its PRD/audit requirement and explains the problem, result, test evidence, and rollback.
- Separate behavior fixes from moves/formatting where practical.
- Write regression tests that fail before a bug fix. Use characterization tests to protect correct existing behavior during moves.
- Test public API serialization and authorization through HTTP, not only by calling route functions directly.
- Test PostgreSQL-only behavior on PostgreSQL, including pgvector and migration-defined indexes.
- Keep ordinary tests deterministic and offline using synthetic memorial data and fake provider gateways.
- Run relevant checks after changes; do not update tests merely to approve unexpected behavior.
- Comment/docstring review is semantic: useful contracts and explanations, not a quota.
- A reviewer should be able to explain every generated change. If they cannot, simplify it or add the missing explanation.

## Before claiming an optimization

Record workload, environment, measurements, and result. Distinguish bundle size, request size, database work, server response time, and provider latency. A smaller function is not evidence of a faster application. Defer vector indexes, object storage, caches, and background workers until requirements or measured load justify their operational cost.

## References

- [Google Python comments and docstrings](https://google.github.io/styleguide/pyguide.html#38-comments-and-docstrings)
- [Google TypeScript comments](https://google.github.io/styleguide/tsguide.html#comments-and-documentation)

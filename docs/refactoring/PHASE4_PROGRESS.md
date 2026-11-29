# Phase 4 verification

| Task | Evidence |
| --- | --- |
| Restore ancestry | Reapplied the Phase 0–3 commits to `8a619ae` in an isolated checkout. Git reports identical tracked contents to the reviewed Phase 3 checkpoint. |
| Validate and stage indexing | Five cases of ineligible inclusion and one provider-failure case reproduced the problems on Phase 3, then passed. Separate-session tests exercise exclusion, hide, withdrawal, restored consent, edit and reindex during provider work. |
| Inject the provider | Tests replace the API factory with a fake. Tests exercise moderation at both checks and confirm the fixed reply path skips gateway construction. |
| Serialize writes | Added dedicated PostgreSQL tests for multiple concurrent profile creates/activations, shared session and network keys, and an exclusion racing provider work. |
| Check schema | The SQL for applying and reverting migration `0010` renders offline. Generating the entire chain offline requires live constraint inspection in the existing `0008` migration. The complete chain is covered by the dedicated PostgreSQL suite. |
| Verify contracts | OpenAPI object equals the saved baseline. 157 offline backend tests and 83 frontend tests pass. Production and browser-fixture builds pass. |

## Decisions

- Ruling: Use an additive revision and short row-locked transactions for indexing. Changing the selected revision discards a superseded result even after consent is restored. The service can perform a second embedding call when a retry overlaps an in-flight operation.
- Ruling: Require an explicit inclusion after exclusion. Old direct reindex calls for excluded tributes now return 409, and the admin control directs those tributes through Include & index.
- Ruling: Use PostgreSQL advisory locks for persona and rate-limit writes. The services must share the same locking protocol during rollout. SQLite remains useful for sequential tests.
- Ruling: Pin a turn to the profile active at admission. An activation during a turn takes effect on subsequent turns.

## Final review

The reviewer found that stale editor saves could reverse exclusion, explicit inclusion through PATCH could save an ineligible record, and the admin response could expose old provider diagnostics. Each regression reproduced before the fix. Ordinary saves now contain only changed fields, the service rejects invalid inclusion, and validated responses show a fixed retry message for legacy errors. Clearing previously reviewed text invalidates any in-flight work and excludes the tribute. Both provider success and failure cases reproduced the old fallback before passing with the fix.

Ruling: Keep authorization at the chat retrieval step. A turn already generating when consent changes can finish with the evidence it retrieved. Subsequent retrievals use current eligibility.

## Pending environment checks

The Docker socket and localhost server binding are restricted in this session. The six PostgreSQL integration tests and live browser run await a runtime with those local capabilities.

# healing.md — Self-Healing Behaviors

**Prompt to an AI coding tool:**
"Beyond simple retries (`self_recovery.md`), implement these specific self-healing
behaviors for known failure modes."

## Known failure modes and their healing behavior

- **Malformed log entry**: skip and quarantine the single bad entry (don't fail the whole batch), log it for review, continue processing the rest of the file.
- **Stale/drifted alert threshold**: if a workflow's cost baseline shifts permanently (e.g., the customer intentionally changed models), the drift-detection logic in `backend.md`'s alerting service re-baselines after a sustained new pattern (e.g., 7 consecutive days at the new level) instead of alerting forever on a now-normal cost level.
- **Database connection drop**: the backend uses connection pooling with automatic reconnect (SQLAlchemy's pool_pre_ping) so a transient Postgres blip doesn't surface as a user-facing 500 error.
- **Duplicate ingestion**: handled via the hashing/idempotency approach in `hashing.md` — re-processing the same file is a safe no-op, not a doubled cost number.

## Principle

Healing behavior exists only for failure modes you can name and test — never add vague "self-healing" logic that masks a bug instead of fixing it. Every healing behavior above has a corresponding test case.

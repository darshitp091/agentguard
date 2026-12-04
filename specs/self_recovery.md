# self_recovery.md — Self-Recovery & Retry Policy

**Prompt to an AI coding tool:**
"Implement automatic recovery for the ingestion and alerting pipelines — these are
the two places a silent failure would be most damaging, since the whole product's
value is 'we caught the cost problem before you did.'"

## Ingestion pipeline

- Any failed log-parsing job retries up to 3 times with exponential backoff before being moved to a dead-letter queue and flagged for manual review (surfaced in `admin_panels.md`'s engineering view).
- A partially-parsed upload never silently drops data — if 95% of a file parses and 5% fails, the 5% is flagged explicitly to the customer, never just dropped.

## Alerting pipeline

- If a Slack/email alert dispatch fails (webhook down, email bounces), the alert is retried on a backoff schedule and, after 3 failures, escalated to a fallback channel (e.g., in-app notification badge) so a cost spike is never silently unreported.
- The alerting job itself is monitored by `health.md` — if the alerting cron job itself stops running, that failure is detected and reported separately, since "the alert system is down" is itself the most important alert this product could ever need to send.

## Rule

Every background job in the system logs its own success/failure to a status table queryable by `health.md` and visible in `spectation.md` — a job that fails silently with no record anywhere is treated as a bug, full stop.

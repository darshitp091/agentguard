# health.md — Health Checks & Monitoring

**Prompt to an AI coding tool:**
"Implement a `/health` endpoint and background job status monitoring, wired to
uptime alerting from day one — a cost-monitoring product that itself goes down
silently is an existential credibility risk."

## `/health` endpoint

Returns 200 with a JSON body checking:
- Database connectivity (a lightweight `SELECT 1`)
- Redis/queue connectivity (if used for background jobs)
- Last successful run time of the ingestion and alerting background jobs — if either hasn't run successfully within its expected interval, the health check fails even if the web server itself is up.

## Uptime monitoring

- An external uptime monitor (e.g., Better Uptime, UptimeRobot, or a simple cron-based check) pings `/health` every 1–5 minutes and pages the founder (not just logs it) on failure.
- Dashboard load times and API error rates are tracked via Sentry (see `.env.example`'s `SENTRY_DSN`) from day one — don't wait until a customer complains to find out something broke.

## Rule

`health.md` checks feed directly into the `spectation.md` internal monitoring view — there is one source of truth for "is the system healthy," visible to founders/engineering employees in the admin panel, never exposed publicly.

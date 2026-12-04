# hashing.md — Hashing & Data Integrity

**Prompt to an AI coding tool:**
"Apply hashing in these three specific places. Do not implement password or
session handling; Supabase Auth owns identity and session security."

## Where hashing is used

1. **Log deduplication**: hash each ingested raw log line (SHA-256 of its normalized content) to detect and skip duplicate uploads — customers will re-upload the same export more than once.
2. **Idempotency keys**: API requests that create records (e.g., `POST /api/v1/ingest/event`) accept an idempotency key, hashed and stored briefly, so a retried request from a flaky client network doesn't double-count a task's cost — directly relevant since the whole product's credibility rests on accurate cost numbers.
3. **Webhook signature verification**: Stripe webhook payloads are verified using HMAC signature checking against the raw request body, per Stripe's documented method — never trust an unverified webhook body.

## Explicitly out of scope here

Password, session-token, and authentication-credential handling belong to Supabase
Auth. Do not store passwords or implement a parallel session mechanism; delegate
those responsibilities to the maintained provider implementation.

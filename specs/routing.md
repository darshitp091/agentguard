# routing.md — API Routing Spec

**Prompt to an AI coding tool:**
"Implement these FastAPI routes exactly, versioned under `/api/v1`. Tenant routes
include the workspace slug in the URL and require authentication. `/health` and
`/webhooks/*` are the exceptions."

## Routes

```
GET  /api/v1/w/{workspaceSlug}/workflows                 → list workflows for the workspace
GET  /api/v1/w/{workspaceSlug}/workflows/{id}            → workflow detail + cost trend
GET  /api/v1/w/{workspaceSlug}/workflows/{id}/tasks      → paginated task list for a workflow
GET  /api/v1/w/{workspaceSlug}/tasks/{id}                → single task's full cost/retry breakdown
POST /api/v1/w/{workspaceSlug}/ingest/upload             → upload a log file for processing
POST /api/v1/w/{workspaceSlug}/ingest/event              → single-event ingestion (future SDK use)
GET  /api/v1/w/{workspaceSlug}/alerts                    → active + historical alerts
POST /api/v1/w/{workspaceSlug}/alerts/{id}/acknowledge   → mark an alert as seen/handled
GET  /api/v1/w/{workspaceSlug}/settings/workspace        → workspace settings
GET  /api/v1/w/{workspaceSlug}/billing                   → billing status and paid invoice history (workspace owner only)
POST /api/v1/w/{workspaceSlug}/billing/checkout          → create/reuse a Stripe subscription checkout session (workspace owner only)
POST /api/v1/w/{workspaceSlug}/billing/subscription/cancel → cancel at the current period end (workspace owner only)
POST /api/v1/w/{workspaceSlug}/billing/portal            → open Stripe payment-method and billing management (workspace owner only)
POST /api/v1/webhooks/stripe                             → billing events (no auth, verified by Stripe signature)
GET  /health                                              → see health.md

The Stripe webhook handler must be idempotent and process subscription updates,
`customer.subscription.trial_will_end`, `invoice.payment_failed`, and
`invoice.paid`. Trial reminders and payment-failure explanations are persisted
for the workspace Billing view; failed payments must not silently change
workspace access.

For every tenant route, resolve `workspace_id` from `{workspaceSlug}` on the
server, then verify the authenticated user has a membership in that workspace
before querying or changing tenant data. Return the same generic 403 response
for an unknown slug and for a workspace the user does not belong to; do not
reveal whether a workspace exists.
```

## Rule

Every route handler is a thin layer that calls into `/app/services/*` — no business logic lives in the route handler itself, so the attribution logic in `backend.md` stays testable in isolation from HTTP concerns.

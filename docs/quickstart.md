# Quickstart

AgentGuard ingestion keys and Python/TypeScript SDK foundations are implemented.
The linked Supabase project is at schema revision `0010_ingest_quarantine`.
The ingestion API was smoke-tested against it using a temporary workspace key;
owner-driven key creation, customer authentication, and dashboard behavior still
need deployment-level verification. Do not send production events until
deployment configuration has been validated.

The linked project is now at migration `0010_ingest_quarantine`. A separate
APScheduler worker handles orphaned-event recovery and cost-drift evaluation.
Both jobs have completed one-time runs against the linked database and `/health`
reported healthy. The scheduled worker process is not deployed; health will
become unhealthy again if scheduled runs do not continue within their configured
windows. Cost-drift alerts appear in the in-app alert list.
Notifications are in-app only. A drift alert requires at least three fully
priced baseline tasks in the preceding seven days and three consecutive fully
priced tasks more than 50% above that baseline. A sustained elevated pattern is
re-baselined after seven days.

## Configure a workspace

1. Configure the backend database connection and Supabase Auth settings in the
   deployment environment. Never expose a database URL or service-role key to
   browser code.
2. Confirm the database's Alembic revision is `0010_ingest_quarantine`.
3. As an authenticated workspace owner, create an ingestion key through
   `POST /api/v1/w/{workspace_slug}/ingest/keys`. The raw key is returned once;
   list and delete operations use the same path and never reveal it again.
4. Store the key server-side as `AGENTGUARD_API_KEY`, along with
   `AGENTGUARD_WORKSPACE_SLUG`. Configure `AGENTGUARD_BASE_URL` for the deployed
   API.

For local development, Python defaults to `http://localhost:8000`; remote API
URLs must use HTTPS. Keep keys out of logs, source control, and browser bundles.

## Billing and error monitoring

Billing is disabled by default. Keep `BILLING_ENABLED=false` in the backend
environment and `NEXT_PUBLIC_BILLING_ENABLED=false` in the frontend until a
payment provider is selected and verified. The API rejects billing and webhook
requests while disabled; the frontend does not request subscription data or
offer checkout.

Sentry reporting is optional and sends no events until a DSN is configured.
Create separate Sentry projects for the backend and frontend, then copy each
project's DSN from **Project Settings → Client Keys (DSN)**. Put the backend
DSN in `SENTRY_DSN` and the frontend DSN in `frontend/.env.local` as
`NEXT_PUBLIC_SENTRY_DSN`. These DSNs route events to a project; they are not
privileged API tokens. Source-map upload is optional and additionally requires
`SENTRY_ORG`, `SENTRY_PROJECT`, and `SENTRY_AUTH_TOKEN` in the frontend build
environment. Never commit the auth token.

## Supabase Auth email

Sign-up verification, password reset, and passwordless email sign-in use
Supabase Auth's built-in email delivery. In the linked Supabase project, enable
email sign-ups and require email confirmation under **Authentication → Providers
→ Email**. Set the site URL to `http://localhost:3000` and allow
`http://localhost:3000/auth/callback` as a redirect URL. Keep
`NEXT_PUBLIC_SITE_URL` aligned with your preferred site origin. Auth callbacks
use the origin where the flow was started so the PKCE verifier remains
available. If using `http://127.0.0.1:3000`, add
`http://127.0.0.1:3000/auth/callback` to the redirect allowlist as well. Open
email links in the same browser and device that requested them.

The local Supabase config specifies this policy: confirmation is required and new
passwords must be at least 12 characters with lowercase, uppercase, numeric,
and symbol characters. Local config does not automatically change the linked
project; configure the same password policy in its Auth settings. The signup
form collects a name, validates the policy as the user types, and routes
pending accounts to a verification page with a resend action. After the link
is confirmed, the callback establishes the session and continues to workspace
setup. The sign-in screen also links to verification resend and password recovery.

With the frontend running locally, `node --test tests\auth-flow.test.mjs` from
the frontend directory runs browser tests against mocked Supabase responses.
These tests do not verify real email delivery or a real confirmation link.

Supabase's default mail service is rate-limited and intended for testing; it
only delivers to authorized project-team addresses. Use it for controlled
local checks, not customer-facing production email. Before launch, configure a
custom SMTP provider such as Resend in Supabase Auth. Workspace invitations use
Supabase Auth's server-side admin API. Configure `SUPABASE_SECRET_KEY` (or the
legacy `SUPABASE_SERVICE_ROLE_KEY`) in the backend/root `.env`; never place
either key in frontend code or share it in chat. Existing accounts receive a
passwordless sign-in link, while new accounts receive Supabase's invitation
email. The invitation token is carried through the callback and removed from
the browser URL before the acceptance request.

## Send an event

Install the Python SDK from the repository root:

```shell
pip install -e "sdks/python"
```

Then buffer and flush usage for one logical task:

```python
import os
from agentguard_sdk import AgentGuardClient

client = AgentGuardClient(
    api_key=os.environ["AGENTGUARD_API_KEY"],
    workspace_slug=os.environ["AGENTGUARD_WORKSPACE_SLUG"],
    base_url=os.getenv("AGENTGUARD_BASE_URL", "http://localhost:8000"),
)

with client.task("support-agent", task_name="Resolve order question") as task:
    task.record_llm(model="gpt-4o", input_tokens=1200, output_tokens=180)
    task.record_tool("order_lookup")
```

The SDK also has asynchronous and TypeScript clients, provider usage extraction,
multi-agent correlation, bounded retries, and 1,000-event chunking. See
[Framework integrations](./framework-integrations.md) for framework setup and
the integration coverage caveats.

## Generic event upload

The API accepts JSON events at
`POST /api/v1/w/{workspace_slug}/ingest/upload`, authenticated with the
`X-AgentGuard-Key` header. Each request accepts 1–1,000 events:

```json
{
  "events": [
    {
      "event": "llm_call",
      "task_ref": "task-123",
      "workflow": "support-agent",
      "task_name": "Resolve order question",
      "model": "provider-model",
      "input_tokens": 1200,
      "output_tokens": 180,
      "occurred_at": "2026-04-15T12:00:00Z"
    }
  ]
}
```

Supported event types are `llm_call`, `tool_call`, `retry`, and `model_switch`.
Events for one logical task share `task_ref` and `workflow`; do not reuse a task
reference for a different workflow. A timezone offset is required on
`occurred_at`. Optional `cost` must be provider-reported and expressed in the
workspace currency. If omitted, the event remains unpriced; unverified
model-price estimates are disabled. Tasks with any unpriced events are excluded
from complete-task cost aggregates until provider-reported costs are supplied.
Malformed entries are reported individually and quarantined without storing
their payload; correct them and re-upload, and inspect metadata with
`GET /api/v1/w/{workspace_slug}/ingest/quarantine`.

## Current product and launch caveats

- The ingestion-key table, Alembic revision `0010`, and database connectivity are
  verified on the linked Supabase project. A live API smoke test confirmed
  ingestion and metadata-only quarantine; owner-driven key creation is not yet
  verified.
- Scheduled recovery and cost-drift evaluation completed one-time runs against
  the linked Supabase project, but the recurring worker has not been deployed.
- Framework adapters are implemented in source but require optional framework
  dependencies and version-specific validation before production use.
- Automatic model-price estimates are disabled until provider rates are verified
  against invoices.
- Dashboard ingestion, Supabase Auth, and tenant isolation still require
  deployment-level end-to-end verification. Supabase's default email delivery
  is only for controlled tests. Billing is intentionally disabled until the
  payment provider is selected and verified.

See [Event upload schema](./sdk-event-schema.md) for field definitions and
[the documentation index](./README.md) for the guide map.

## Render deployment template

The repository includes a Render Blueprint for the API and one background
worker in `render.yaml`. Import the repository in Render to create the service
definitions; this file does not create a database or contain credentials. The
linked Supabase project was confirmed empty and is being used for production-like
validation; it is not an isolated staging environment.

Configure `DATABASE_URL`, `SUPABASE_URL`, and `SUPABASE_PUBLISHABLE_KEY` in
Render's dashboard, not in chat or source control. Use a separate Supabase
project if an isolated staging environment is needed. Configure `APP_URL` with
the frontend origin. Apply and verify Alembic migrations before sending test
traffic; the Blueprint intentionally does not run schema migrations
automatically.
Add `SUPABASE_SECRET_KEY` only when testing workspace invitations, and keep it
server-side.

Render's health check uses `/health/live` to confirm that the API process is
running. Use `/health` for readiness and external uptime monitoring: it remains
unhealthy until the database is reachable and both scheduled jobs have recent
successful runs. Configure Stripe and SMTP only with their staging/test
credentials when validating those flows. Render services have not been
provisioned or deployed, and no external uptime monitor or Sentry DSN is
configured.

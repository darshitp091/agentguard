# AgentGuard documentation

This source set is intended for engineering teams building and operating AI-agent workflows.
The portal publishes the Quickstart and Event upload schema. Framework adapters are present
in source but still require optional dependency and live-backend validation before production use.

## Guide map

- **Available:** [Quickstart](./quickstart.md), [Event upload schema](./sdk-event-schema.md)
- **Preview:** [Framework integrations](./framework-integrations.md)
- **Preview:** [Multi-agent patterns](./multi-agent-patterns.md)
- **In progress:** [Security and privacy](./security-privacy.md)
- **Available:** [Workspace and team administration](./team-administration.md)

## Publication rule

Do not present preview adapters as production-certified. The linked Supabase
project is at revision `0010_ingest_quarantine`; the database schema, one-time
scheduled-job runs, and a temporary-key ingestion smoke test have been verified.
The scheduled worker process and full API-level end-to-end flows still need
deployment verification. Tenant isolation requires
independent human security review before production use. Automatic model-price
estimates are disabled; only provider-reported costs are included until rates
are reconciled with invoices.

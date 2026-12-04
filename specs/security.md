# security.md — Security Baseline

**Prompt to an AI coding tool:**
"Apply this security baseline to every part of the system before considering a
feature done. Agent execution logs are sensitive by default — they can contain
customer data, prompts, and internal business logic."

## Baseline requirements

- **Transport**: TLS everywhere, HSTS enabled, no mixed content.
- **At rest**: database encryption enabled at the hosting-provider level at minimum; consider field-level encryption for raw log payloads if they contain especially sensitive content.
- **Tenant isolation**: every tenant API URL contains a workspace slug; resolve it to `workspace_id` server-side, verify authenticated membership, then filter every query touching `Task`/`Workflow`/`LogEntry` by that id. Never trust a client-supplied workspace id without verifying membership (see `backend.md`, `auth.md`, and `routing.md`). An unknown slug and a non-member workspace return the same generic 403 response.
- **Secrets**: never hardcoded, never committed — see `.env.example` and use a real secrets manager in any deployed environment.
- **Admin isolation**: see `admin_panels.md` — treated as a hard security boundary, not a feature.
- **Dependency hygiene**: automated dependency vulnerability scanning (Dependabot or equivalent) on every repo from day one.
- **Redaction option**: customers can redact sensitive fields client-side before log upload — see `ui_ux.md` onboarding flow.
- **Roadmap, not requirement, for v1**: SOC 2 Type I/II — don't claim it before you have it, but be ready to say explicitly in sales conversations that it's on the roadmap once you have paying customers who ask.

## Testing requirement

Every PR touching the ingestion or attribution services (`backend.md`) must include a test asserting that data from one `workspace_id` is never returned by a query scoped to another — this is the single most important test in the codebase.

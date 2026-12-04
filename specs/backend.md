# backend.md — Backend Build Prompt

**Prompt to an AI coding tool:**
"Build the AgentGuard backend as a FastAPI service, async throughout, following the
stack in `languages.md`. The attribution engine (task clustering + cost rules) is
the core IP — write it carefully, add thorough unit tests, and do not let an AI tool
fully auto-generate it without a human review pass on the clustering logic
specifically."

## Service structure

```
/backend
  /app
    /api            → FastAPI routers (see routing.md)
    /core           → config, security (security.md), dependency injection
    /models         → SQLAlchemy models (Workspace, Workflow, Task, Alert, LogEntry)
    /schemas        → Pydantic request/response schemas
    /services
      /ingestion.py     → parses uploaded logs / SDK payloads into LogEntry rows
      /attribution.py   → the core engine: clusters LogEntry rows into Tasks, computes cost-per-task, flags retries/model-switches
      /alerting.py      → drift detection + notification dispatch (see self_recovery.md, health.md)
    /db             → session management, Alembic migrations
  /tests            → pytest, with the attribution engine held to the highest coverage bar in the codebase
```

## Core data model (minimum viable)

- `Workspace` (tenant boundary — every other table has a `workspace_id` FK, enforced at the query layer, never optional)
- `Workflow` (a named agent process a customer tracks)
- `Task` (one completed logical unit of work, built by the attribution engine from raw log entries)
- `LogEntry` (one raw ingested event: a tool call, a retry, a model invocation)
- `Alert` (a fired or resolved cost-drift notification)

## Rule

Every endpoint that reads or writes `Task`/`Workflow`/`LogEntry` data must filter by the authenticated user's `workspace_id` — there is no legitimate cross-tenant query in this product. See `security.md` for how this is enforced and tested.

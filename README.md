# AgentGuard

AgentGuard measures the true cost per completed task across AI agent workflows.

## Repository layout

- [`specs/`](./specs/README.md) contains the product build specifications.
- `frontend/` is the Next.js App Router application.
- `backend/` is the FastAPI service.
- `.env.example` lists local configuration variables; never commit a populated `.env`.

The frontend includes public product, integration, pricing, security, contact,
documentation, and draft legal pages. Email/password sign-up, sign-in, email
verification, password recovery, and workspace selection use Supabase Auth.
The backend validates Supabase access tokens and checks verified workspace
membership before returning tenant data.

The database models and SQLAlchemy/Alembic persistence layer are retained. The
linked Supabase project is at revision `0010_ingest_quarantine`. The linked
database was confirmed empty of workspaces, tasks, log entries, invitations,
alerts, and job runs before production-like verification. Ingestion recovery
and alerting jobs have since completed successfully against it, and `/health`
reported healthy. A temporary-key API smoke test verified ingestion and
metadata-only quarantine, with its test workspace removed afterward. The worker
process is not deployed; owner-driven workspace-key creation, authentication,
invitations, and dashboard behavior still need end-to-end verification. Never
send the connection URL in chat or commit it.

Automatic model-price estimates are disabled. Until provider rates are verified
against invoices, only explicitly provider-reported event costs are included;
tasks with missing costs are marked incomplete and excluded from complete-task
aggregates. An APScheduler worker is implemented for orphaned-event recovery
and scheduled cost-drift alerts; run it separately with `python -m app.worker`
from `backend/`. It is designed for one worker process. Outbound cost-alert
notifications are in-app only; Supabase Auth or SMTP is used for workspace
invitations, not cost alerts. The scheduled worker/API behavior has not been verified end to end
against the linked project. Do not use this repository as a production service until
the required security, attribution, legal, pricing, and operational reviews
are complete.

## Local development

Run the frontend from `frontend/` with `npm install` followed by `npm run dev`.
Copy `frontend/.env.example` to `frontend/.env.local` to configure the public
site URL, API URL, and optional contact address.

Open `http://localhost:3000` for the landing page or
`http://localhost:3000/docs` for the documentation index. Configure the
Supabase URL and publishable key in `frontend/.env.local` and in the backend
environment to exercise authentication. Never put a Supabase secret/service-role
key in the frontend. To run the backend, copy `.env.example` to `.env`, configure
a local PostgreSQL `DATABASE_URL` for local work (or the approved Supabase
connection URL when intentionally migrating the linked database), and install
and migrate from `backend/`:

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -e ".[dev]"
.\.venv\Scripts\alembic.exe upgrade head
.\.venv\Scripts\uvicorn.exe app.main:app --reload
```

Start the scheduled worker in a second terminal from `backend/`:

```powershell
.\.venv\Scripts\python.exe -m app.worker
```

`alembic upgrade head` applies every pending schema change to the database
named by `DATABASE_URL`, including revisions `0007`–`0009` in this checkout.
Confirm the URL points to the intended environment before running it; never
run it with a production URL for local development.

The API is available at `http://localhost:8000`; `/health` reports unhealthy
until the database and monitored background jobs have completed successfully.
Run only one scheduled worker instance for a given database. For local-only
work, use a local database rather than a hosted or production database URL.

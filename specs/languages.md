# languages.md — Stack & Language Choices

**Prompt to an AI coding tool:**
"Set up a new monorepo for AgentGuard using this stack. Explain any deviation before
making it."

## Chosen stack (and why)

| Layer | Choice | Why |
|---|---|---|
| Backend | Python 3.12 + FastAPI | Deepest AI-coding-tool training data (fewer hallucinated APIs from Claude Code/Cursor/Copilot); best ecosystem for log parsing, data analysis, cost math |
| Frontend | TypeScript + React 19 + Next.js 16 (App Router) | Strong typing catches AI-generated mistakes early; huge ecosystem; current patched Next.js major |
| Database | Supabase-hosted PostgreSQL | Managed PostgreSQL with Supabase Auth and platform services |
| ORM | SQLAlchemy 2.0 (async) + Alembic for migrations | Mature, typed, well understood by AI tools |
| Styling | Tailwind CSS + shadcn/ui | Fast to scaffold, consistent design tokens, AI tools generate it reliably |
| Background jobs | Celery + Redis (or simpler: APScheduler for v1) | Needed for the alerting/cron layer in `self_recovery.md` and `health.md` |
| Auth | Supabase Auth | Managed email/password identity and session lifecycle; validate backend tokens and enforce workspace membership — see `auth.md` |
| Payments | Stripe | Standard, well-documented |
| Hosting (v1) | Vercel (frontend) + Railway or Fly.io (backend + DB) | Fastest path for a solo/small founder team |
| Hosting (scale) | AWS (ECS/Fargate + RDS) | Migrate only once a security review or scale genuinely requires it |

## Rules for the AI coding tool

- Do not introduce a new language or framework without saying so explicitly in the PR/commit message.
- Next.js 16 and React 19 replace the original Next.js 14 / React 18 baseline after the v1 dependency audit found critical advisories with no patched release in the 14.x line. React 19 is the supported runtime for the selected Next.js version.
- Prefer boring, mainstream libraries over clever ones — this project is read and modified by AI tools constantly, and exotic dependencies degrade their reliability.
- Every Python function in the attribution engine (`backend.md`) must be fully typed (`mypy --strict` clean).
- Every React component must be a typed functional component with explicit prop interfaces — no `any`.

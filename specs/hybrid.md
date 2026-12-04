# hybrid.md — Deployment & Rendering Model

**Prompt to an AI coding tool:**
"Deploy AgentGuard as a hybrid: a statically-optimized marketing site, a
server-rendered + client-hydrated authenticated app, and a separately-deployed
API backend. Explain this model to anyone new to the codebase before they touch
deployment config."

## The hybrid model

| Part | Rendering | Deployment |
|---|---|---|
| Marketing site (`/`, `/pricing`) | Static generation (SSG) | Vercel, cached at the edge |
| Authenticated dashboard | Server-side rendering for first load, client-side navigation after (Next.js App Router default) | Vercel |
| API backend | Always server-rendered (it's an API) | Railway/Fly.io → AWS at scale |
| Admin panel (`admin_panels.md`) | Server-rendered, no static caching (always fresh, always authenticated) | Separate deployment entirely, separate subdomain |

## Why hybrid, not fully static or fully client-rendered

A cost dashboard needs fresh data on every load (nobody wants to see yesterday's
numbers cached) — pure static generation is wrong for it. But the marketing site
benefits from being as fast and cheap to serve as possible — pure SSR everywhere
would waste that opportunity. The split above gets both right without added
complexity, using Next.js's built-in per-route rendering strategy rather than a
custom solution.

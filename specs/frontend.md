# frontend.md — Frontend Build Prompt

**Prompt to an AI coding tool:**
"Build the AgentGuard frontend as a React 19 + Next.js 16 App Router project, TypeScript strict
mode, Tailwind + shadcn/ui, following `design.md`, `colors.md`, `characters.md`, and
`ui_ux.md`. Structure routes as below. Every page component fetches its own data via
typed API calls to the backend in `backend.md` — no prop drilling of server data
through more than one layer."

## Route structure (App Router)

```
/app
  /(marketing)        → public landing page, pricing, not auth-gated
  /(app)
    /w/[workspaceSlug]
      /dashboard        → main cost overview (ui_ux.md flow 2)
      /workflows/[id]   → single workflow drill-down
      /tasks/[id]       → single task detail (ui_ux.md flow 3)
      /alerts           → alert history + active alerts
      /settings         → workspace, billing, team
  /(admin)              → see admin_panels.md — separate layout, separate auth check
  /api                  → route handlers only for things that must run server-side (webhooks)
```

The workspace switcher lives at the top-left of the authenticated navigation.
Switching workspace navigates to the matching `/w/{workspaceSlug}/...` URL; the
URL is the explicit active-workspace context, not a hidden session value.

## Rules

- All real data fetching goes through typed client functions in `/lib/api/*.ts` that call the FastAPI backend — never fetch raw `fetch()` calls scattered in components.
- Tenant API calls include the current `workspaceSlug` in the URL path and never send a client-trusted `workspace_id` header.
- Every list/table view supports empty, loading, and error states explicitly (see `design.md`).
- Components are co-located with their route unless shared 2+ places, then promoted to `/components/shared`.

# ui_ux.md — UX Principles & Core Flows

**Prompt to an AI coding tool:**
"Build the product around these core user flows. Every screen should answer, within
3 seconds of looking at it, the question: is my agent spend under control right now?"

## Core flows (in priority order)

1. **Onboarding**: connect a log source (upload a file, or paste an SDK snippet) → see your first cost-per-task number within 5 minutes. This is the single most important flow — if it takes longer, you lose the user.
2. **Dashboard (default view)**: cost-per-completed-task trend, broken out by workflow; a "biggest driver this week" callout (retries / model switches / tool failures); one-click drill into any workflow.
3. **Task detail view**: a single completed task's full cost breakdown — every retry, tool call, and model switch that contributed, with its dollar cost attached to each step.
4. **Alerts**: a list of active and past cost-drift alerts, each explaining *why* it fired in plain language, not just "cost exceeded threshold."
5. **Admin / settings**: see `admin_panels.md` — never mixed into the main nav.

## UX principles

- Every number on screen is clickable through to its source data — a cost figure with no drill-down path erodes trust fast in a financial tool.
- Never show a number without its unit and its time window ("$1,240 this week," never bare "$1,240").
- Loading states show skeleton numbers in the exact shape of the real layout — never a generic spinner on a dashboard about precision.

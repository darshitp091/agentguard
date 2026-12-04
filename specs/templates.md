# templates.md — Component Template Library

**Prompt to an AI coding tool:**
"Build this component inventory first, before any full page, so every screen is
assembled from the same primitives."

## Core components

- `CostFigure` — a dollar amount in tabular numerals, with an optional delta badge (▲/▼ vs. prior period) colored per `colors.md` status tokens.
- `WorkflowCard` — workflow name, current cost-per-task, sparkline trend, status badge.
- `TaskTimeline` — the retry/tool-call/model-switch sequence for one task, each step tagged with its dollar cost (reuses the diagram patterns from the business-guide doc, rendered as a real interactive component here).
- `AlertBanner` — plain-language explanation of why an alert fired, with a link to the driving workflow.
- `EmptyState` — icon + one sentence + one primary action, used identically across dashboard/workflows/alerts when there's no data yet.
- `DataTable` — sortable, paginated, used for workflow lists and task lists; tabular-nums enforced on any numeric column.

## Rule

Every new screen is built by composing these, not by writing bespoke layout — if a screen needs something these don't support, add it here first, then use it.

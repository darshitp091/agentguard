# responsive.md — Responsive Design Rules

**Prompt to an AI coding tool:**
"Build every screen mobile-first using Tailwind's breakpoint system. The dashboard
must be genuinely usable on a phone, not just 'not broken' — engineers check cost
alerts from their phones."

## Breakpoints

- `sm` (640px): single-column dashboard, tables become stacked cards (see `mobile_look.md`).
- `md` (768px): two-column dashboard begins.
- `lg` (1024px+): full multi-column layout with sidebar nav.

## Rules

- Every `DataTable` (`templates.md`) has a mobile card-view fallback below `sm` — never a horizontally scrolling table as the only mobile experience.
- Charts resize fluidly (SVG viewBox scaling, not fixed pixel widths) and drop secondary labels (e.g., gridline values) before the chart itself becomes illegible.
- Touch targets are minimum 44×44px on any interactive element below `md`.

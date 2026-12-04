# motions_graphics.md — Motion & Micro-interaction Prompt

**Prompt to an AI coding tool:**
"Add restrained motion only where it clarifies state change — a financial dashboard
that feels 'bouncy' undermines trust. Use Framer Motion for all animated transitions."

## Where motion is allowed

- Number count-up animation (150–250ms) when a cost figure loads or updates — makes the dashboard feel alive without being playful.
- Alert banners slide in from the top (200ms ease-out) when a new alert fires while the user is on the page.
- Row expand/collapse in `TaskTimeline` (`templates.md`) — 150ms height animation, no bounce/spring easing.
- Page transitions: none beyond Next.js's default — do not add route-change animations, they slow down a tool engineers check daily.

## Where motion is forbidden

- No decorative background animation anywhere in the authenticated app.
- No animated illustrations or mascots (ties back to `design.md`'s "avoid robot illustrations" rule).
- No parallax or scroll-triggered effects inside the dashboard — those belong only on the public marketing site, if anywhere.

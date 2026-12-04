# design.md — Visual Design Direction

**Prompt to an AI design/coding tool:**
"Design AgentGuard's visual identity as a serious, technical, trustworthy developer
tool — think Linear, Vercel, and Datadog's calmer screens, not a flashy consumer app.
The audience is engineers justifying spend to finance; the UI should read as precise
and a little austere, never playful."

## Direction

- **Tone**: clinical precision with warmth at the edges — numbers are the hero, chrome stays quiet.
- **Reference points**: Linear (information density + restraint), Vercel dashboard (dark-mode-first, monospace numerals), Stripe dashboard (trustworthy, financial-grade clarity).
- **Avoid**: gradients-as-decoration, illustrations of robots/AI, anything that looks like a marketing landing page bled into the product.
- **Core principle**: every screen should make the viewer trust the number before they even read the label next to it. Precision > personality.
- **Density**: dashboards favor information density (engineers scanning many workflows) over generous whitespace — but never cramped; use `responsive.md` and `colors.md` rules to keep it legible.

## Deliverables an AI design tool should produce

1. A Figma/Design-artifact moodboard: 4–6 reference screens annotated with what to take and what to leave.
2. A component inventory: cards, tables, badges, alert banners, sparkline chips — see `templates.md`.
3. Empty states, loading states, and error states for every core screen (dashboard, task detail, alerts) — these are where trust is won or lost in a cost-tracking tool.

# shapes.md — Shape & Iconography Language

**Prompt to an AI design/coding tool:**
"Define a consistent shape language and apply it to every card, button, and icon in
the product."

## Rules

- Corner radius: 8px for cards and inputs, 6px for buttons/badges, 999px (pill) only for status badges — never mix radii within one component family.
- Icons: Lucide icon set only (matches Inter's weight and the Linear/Vercel reference point) — no mixed icon libraries.
- Borders: 1px, using `--chart-grid` token from `colors.md` — never a heavier border for emphasis; use background fill or color instead.
- Status indicators are always a small filled circle (8px) + label text, never color alone (echoes the accessibility rule in `colors.md`).

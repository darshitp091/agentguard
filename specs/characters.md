# characters.md — Typography System

**Prompt to an AI coding tool:**
"Implement this typographic system. Numbers are the most important content in this
product — treat the numeral typeface choice as a first-class decision, not an
afterthought."

## Typefaces

- **UI / body text**: Inter (variable font) — neutral, extremely legible at small sizes, free, well-supported.
- **Numerals / cost figures**: Inter with `font-variant-numeric: tabular-nums` enabled everywhere a number might sit next to another number (tables, cost deltas) so digits align vertically.
- **Code / log snippets**: JetBrains Mono — used in the raw-log viewer and any place a trace ID or JSON blob is shown.

## Scale

| Role | Size | Weight |
|---|---|---|
| Page title | 24px | 600 |
| Section heading | 16px | 600 |
| Body | 14px | 400 |
| Caption/label | 12px | 400–500 |
| Big dashboard number (cost/task) | 32–40px | 600, tabular-nums |

## Rules

- Never use more than two weights (400/600) in one screen.
- A dollar figure is always set in tabular numerals so a column of costs lines up — this single detail matters more to a finance-adjacent audience than almost any other typographic choice.

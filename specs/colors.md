# colors.md — Color System

**Prompt to an AI coding tool:**
"Implement this color system as CSS custom properties / Tailwind theme tokens, with
full light and dark mode support, before building any screen."

## Palette (semantic tokens, not raw hex scattered through code)

| Token | Light | Dark | Use |
|---|---|---|---|
| `--bg-primary` | #FFFFFF | #0A0B0D | Page background |
| `--bg-secondary` | #F6F7F8 | #15171A | Cards, panels |
| `--text-primary` | #0A0B0D | #F6F7F8 | Primary text |
| `--text-secondary` | #5B6168 | #9BA1A8 | Labels, captions |
| `--accent` | #2F6FED | #5B8DF5 | Primary actions, links |
| `--status-good` | #1E8E5A | #3FBF7F | Cost on-target, healthy |
| `--status-warning` | #C77D1A | #E0A53E | Cost drifting |
| `--status-critical` | #D43C3C | #F26666 | Cost spike / alert firing |
| `--chart-grid` | #E4E6E8 | #262A2E | Chart gridlines, quiet borders |

## Rules

- Status colors (good/warning/critical) are the ONLY place color carries meaning on a cost chart — never use them decoratively elsewhere, or the eye stops trusting them.
- Every token is defined once and redefined for dark mode — no component hardcodes a hex value (enforce with an ESLint/stylelint rule).
- Charts and badges always pair color with a text label or icon — never color alone (accessibility + the "spectation" views in `spectation.md` are often glanced at quickly, not read closely).

# mobile_look.md — Mobile-Specific UI

**Prompt to an AI coding tool:**
"Design the mobile experience as 'check cost health in 10 seconds,' not a shrunk
desktop app."

## Mobile-specific screens

- A condensed dashboard: top 3 workflows by cost, today's alert count, one big
  "overall cost-per-task trend" sparkline — nothing else above the fold.
- Push/email-style alert cards optimized for a single thumb-scroll read.
- Bottom tab bar (Dashboard / Alerts / Settings) replaces the desktop sidebar nav
  below the `md` breakpoint — defined in `responsive.md`.
- No data-entry-heavy flows (onboarding, log upload) are expected to be completed
  on mobile — direct mobile users to "continue on desktop" for those specific flows
  only, with a clear reason given, never a silent dead end.

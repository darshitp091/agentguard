# webgl.md — WebGL Usage Policy

**Prompt to an AI coding tool, if WebGL is ever requested:**
"Confirm this is for the public marketing site, not the authenticated dashboard,
before implementing. Prefer `react-three-fiber` over raw WebGL if it's approved."

## Default position

Not used in v1. See `3d.md` for reasoning. If a future marketing need justifies it,
isolate it to a single marketing-site component, lazy-loaded, with a static image
fallback for reduced-motion users and low-end devices — never let it block or slow
the dashboard bundle in any way.

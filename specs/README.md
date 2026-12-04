# AgentGuard — Build Spec Pack

This folder is a full prompt/spec pack for building AgentGuard, a SaaS that tracks
true cost-per-completed-task for AI agent workflows (see the "AgentGuard — Complete
Build & Go-to-Market Guide" doc for the business case, buyer, pricing and GTM plan —
this folder is the *technical build* layer underneath it).

Each file below is written as a standalone prompt: paste its contents into Claude Code,
Cursor, or any AI coding agent as the task brief for that part of the system. Read them
in roughly this order the first time through a build:

1. `languages.md` — stack + language choices and why
2. `design.md`, `colors.md`, `ui_ux.md`, `characters.md` — the visual system
3. `templates.md`, `frontend.md`, `responsive.md`, `mobile_look.md` — the app shell
4. `shapes.md`, `motions_graphics.md`, `3d.md`, `webgl.md`, `threejs.md` — visual flourishes (optional, v2+)
5. `backend.md`, `routing.md`, `.env.example` — the server
6. `auth.md`, `admin_panels.md`, `security.md`, `hashing.md` — identity & access
7. `hybrid.md` — how the pieces deploy together
8. `self_recovery.md`, `healing.md`, `health.md` — reliability
9. `spectation.md` — the observability/monitoring experience (AgentGuard watching itself)
10. `skills.md` — which AI tools/skills to use for which part of the build

Nothing here is final — treat each file as a first draft brief to hand to an AI
coding tool, then adjust based on what your actual design partners need.

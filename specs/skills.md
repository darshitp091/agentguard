# skills.md — Which AI Tools/Skills to Use for Which Part of the Build

**Prompt to yourself (the founder) before starting any session with an AI coding tool:**
"Match the tool to the task below rather than defaulting to one tool for
everything — each is meaningfully better suited to different parts of this build."

## Tool-to-task mapping

| Task | Best tool | Why |
|---|---|---|
| Attribution engine logic (`backend.md`) | Claude Code, with your own careful review | This is the product's actual IP — use AI as a fast pair programmer, not an autopilot; review every clustering/cost-rule change yourself |
| Routine CRUD endpoints (`routing.md`) | Claude Code or Cursor | Low-risk, well-understood patterns — safe to let AI tools move fast here |
| Dashboard UI scaffolding (`frontend.md`, `templates.md`) | v0.dev or Lovable for first draft, then Claude Code/Cursor to wire up real data | Visual scaffolding tools are faster for layout; coding agents are better for data wiring |
| Design system tokens (`colors.md`, `characters.md`, `shapes.md`) | Claude (chat) to reason through the system, then a coding tool to implement as code | Design reasoning benefits from a conversational pass before locking in code |
| Security review (`security.md`, `hashing.md`, `admin_panels.md`) | A second AI tool or a human reviewer, deliberately separate from whoever wrote the code | Don't let the same tool/session both write and review security-critical isolation logic |
| Copy (marketing site, onboarding, alert message wording) | Claude (chat) | Tone and plain-language clarity (`ui_ux.md`'s "why it fired" alert rule) benefit from conversational drafting and revision |
| Infra/deploy config (`hybrid.md`, `.env.example`) | Claude Code | Config-as-code is a strong fit for coding agents; review generated secrets handling by hand regardless |

## One standing rule across every task

Never let an AI tool's generated code merge without reading the diff yourself for
the tenant-isolation and auth-boundary logic specifically (`security.md`,
`admin_panels.md`) — speed everywhere else, zero blind trust there.

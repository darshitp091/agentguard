# admin_panels.md — Internal Admin Panel Spec (Founders & Employees Only)

**Prompt to an AI coding tool:**
"Build an internal admin panel at a route and (sub)domain that is completely
separate from the customer-facing app and never referenced from any public or
customer-facing page, login screen, or error message."

## Isolation requirements (read this before building anything else here)

- Served from its own subdomain, e.g. `internal.agentguard.example`, not a route under the main app's domain — this alone prevents it from ever appearing in the public app's bundle or being discoverable by guessing a path.
- Separate Supabase Auth project (preferred), or a role claim plus strict email allowlist checked server-side on every request — a customer account can never, under any circumstance, pass the admin auth check, even if misconfigured elsewhere. Never use a client-visible role flag as authorization.
- Not linked from anywhere a customer can see: no footer link, no "admin" option in a dropdown, nothing in the public marketing site's source.
- Every admin action (viewing a customer's data, impersonating a customer account, editing billing) is logged with who did it and when — this audit log is itself reviewable only by founders, not by any employee role.

## Role-based access inside the panel

| Role | Can see | Cannot do |
|---|---|---|
| Founder | Everything: all customer workspaces, billing, audit logs, employee accounts | n/a |
| Support employee | Customer workspace data needed to answer a support ticket (read-mostly), can acknowledge/resolve support flags | Cannot see billing/revenue dashboards, cannot edit other employees' access, cannot export raw customer data in bulk |
| Engineering employee | System health (`health.md`), error logs, ingestion pipeline status | Cannot see individual customer's business data unless explicitly granted for a specific debugging session, logged as such |

## Screens

- Customer workspace list + search (for support lookups)
- System health dashboard (pulls from `health.md` / `spectation.md`)
- Billing/revenue overview (founder-only)
- Employee/role management (founder-only)
- Audit log viewer (founder-only)

## Rule

Any feature request that would make admin-panel functionality reachable from the customer-facing app (e.g., "just add a toggle the customer can't see") is rejected — the separation described above is a security boundary, not a UI convenience, and must be enforced at the infrastructure/auth layer, not just hidden in the UI.

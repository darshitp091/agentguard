# spectation.md — Internal Observability ("Watching AgentGuard Watch Agents")

**Prompt to an AI coding tool:**
"Build an internal-only monitoring view (inside `admin_panels.md`, engineering
role) that shows the health and throughput of AgentGuard's own pipelines — this is
AgentGuard's own dogfood observability layer."

## What this view shows

- Ingestion pipeline throughput: files/events processed per hour, parse failure rate, average time from upload to task-ready.
- Attribution engine accuracy signals: a spot-check mechanism where a sample of computed costs are manually verified against a customer's actual provider bill (OpenAI/Anthropic invoice) periodically — since the product's core promise rests entirely on this number being trustworthy.
- Alerting pipeline health: alerts fired vs. delivered vs. failed-and-retried (ties into `self_recovery.md`).
- System health rollup from `health.md`'s checks, in one glanceable screen.

## Why this exists as its own file, separate from `health.md`

`health.md` is "is the system up." `spectation.md` is "is the system doing its job
correctly" — the distinction matters because a cost-attribution tool can be fully
"up" (servers responding, no errors) while quietly computing wrong numbers, which
is the failure mode that would actually kill customer trust. This view is where
that gets caught.

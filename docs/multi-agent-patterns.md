# Multi-agent workflow patterns

The Python and TypeScript SDKs support manually correlating events from multiple
agents into one logical task. Framework adapters also attach agent and span names
where the framework exposes them. These are preview patterns: current task pages
show aggregate cost and token totals, not per-agent or event-timeline breakdowns.

## Shared task reference

Create one task context at the workflow boundary. Create child contexts for agents
that need their own `agent_name`; all child events retain the same `task_ref` and
`workflow`.

```python
with client.task("research-and-answer", task_name="Answer a customer question") as root:
    researcher = root.child("researcher")
    writer = root.child("writer")

    researcher.record_llm(
        model="gpt-4o-mini",
        input_tokens=700,
        output_tokens=120,
        span_id="research-call",
    )
    researcher.record_tool(
        "knowledge_search",
        span_id="search-1",
        parent_span_id="research-call",
    )
    researcher.flush()

    writer.record_llm(
        model="claude-model",
        input_tokens=500,
        output_tokens=180,
        parent_span_id="research-call",
    )
    writer.flush()
```

Child tasks buffer independently, so flush each child as well as the root. The
SDK sends allowlisted usage and correlation metadata, not prompts, outputs, or
tool arguments. A reused task reference must keep the same workflow name.

## Avoid double-counting

Choose exactly one recording source for each model call. For example, prefer a
framework callback that sees provider usage, or call `capture_response` on the
provider response; do not instrument both for the same call. Exact-payload
deduplication only removes identical event payloads and is not a semantic
double-counting guard.

Provider usage helpers require returned input and output token counts. They do
not infer counts from prompts, estimate them from text, or guarantee a provider
cost. If a cost is omitted, the event remains unpriced and the task is excluded
from complete-task cost aggregates.

## Retries and model changes

Record a retry as a distinct `retry` event and record a change of model as
`model_switch`. Use the same task reference and meaningful span IDs. Count every
actual provider invocation once; do not record a retry marker as another LLM
call unless a provider call was made.

## Current reporting boundary

All linked events contribute to the task's aggregate cost and token totals.
`agent_name`, `span_id`, and `parent_span_id` are stored as metadata, but the
current dashboard does not render a per-agent cost tree or event timeline.
Validate an example workflow and compare its event totals with provider usage
before relying on task-level cost reports.

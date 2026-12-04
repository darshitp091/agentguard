# Event upload schema

This describes the server-side JSON/JSONL event format and the Python/TypeScript
SDK payload allowlist. Do not embed ingestion keys in browser code or include
prompts, model outputs, tool arguments, credentials, or personal data in events.

## Upload API

`POST /api/v1/w/{workspace_slug}/ingest/upload` accepts an `events` array with
1–1,000 events. Authenticate with the workspace ingestion key in
`X-AgentGuard-Key`. The owner-only key lifecycle is documented in
[Framework integrations](./framework-integrations.md).

The browser file uploader also accepts a JSON array, an object containing an
`events` array, or JSONL; it limits input files to 25 MB and 1,000 events.

## Event fields

| Field | Requirement | Meaning |
| --- | --- | --- |
| `event` | Required | `llm_call`, `tool_call`, `retry`, or `model_switch` |
| `task_ref` | Required | Client-generated correlation ID, scoped to a workspace |
| `workflow` | Required | Workflow name |
| `task_name` | Optional | Display name for the logical task |
| `model` | Optional | Model identifier for a model event |
| `agent_name` | Optional | Agent producing the event |
| `tool_name` | Optional | Tool producing a tool-call event |
| `span_id` | Optional | Integration span identifier, not used as a tenant key |
| `parent_span_id` | Optional | Parent integration span identifier |
| `input_tokens` | Optional | Non-negative integer; defaults to zero |
| `output_tokens` | Optional | Non-negative integer; defaults to zero |
| `cost` | Optional | Non-negative provider-reported cost in workspace currency |
| `occurred_at` | Optional | ISO 8601 timestamp with an explicit UTC offset |

Example:

```json
{
  "event": "llm_call",
  "task_ref": "task-123",
  "workflow": "support-agent",
  "task_name": "Resolve order question",
  "model": "provider-model",
  "input_tokens": 1200,
  "output_tokens": 180,
  "cost": 0.0042,
  "occurred_at": "2026-04-15T12:00:00Z"
}
```

The cost is illustrative. Prefer provider-reported cost. If omitted, the event
remains unpriced; unverified model-price estimates are disabled.

## Task correlation and duplicate handling

Use the same `task_ref` and `workflow` for all events belonging to one logical
task run. For multi-agent workflows, share the task reference and set
`agent_name`, `span_id`, and `parent_span_id` when available. Reusing one task
reference under another workflow is rejected.

Exact duplicate payloads in the same workspace are skipped. The response includes
accepted and skipped-duplicate counts, plus the task and workflow IDs updated by
the batch. Incremental uploads rebuild task metrics from all persisted events;
clients can safely send new events as they occur.

Malformed entries do not fail valid entries in the same batch. They appear in the
response's `rejected` list with a zero-based `entry_index`, a validation code and
message, a content fingerprint, and a quarantine ID. The quarantine stores only
the fingerprint and validation metadata, never the rejected event payload.
Correct the listed entries and upload them again; the fingerprint can be used to
correlate repeats. Review recent quarantined metadata with
`GET /api/v1/w/{workspace_slug}/ingest/quarantine` using the same workspace
ingestion key. Do not retry uncorrected entries.

## Data handling

Both SDKs and the browser uploader allowlist the supported fields and discard
unknown fields locally. Provider helpers read usage metadata only and require
actual input/output token counts; they do not estimate counts. The task detail
API currently returns aggregate metrics rather than the underlying event timeline.

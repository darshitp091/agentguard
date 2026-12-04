# Framework integrations

The repository includes Python adapters for LangChain/LangGraph, CrewAI, AutoGen,
and the OpenAI Agents SDK, plus a TypeScript SDK and OpenAI Agents SDK tracing
processor. These are source distributions (`sdks/python` and `sdks/typescript`),
not yet published packages. The SDK core has local unit tests; each optional
framework adapter still needs validation against your pinned framework version
and a configured AgentGuard backend before production use.

## Requirements and credentials

Create a workspace ingestion key as an authenticated workspace owner:

- `POST /api/v1/w/{workspace_slug}/ingest/keys` creates a key. The raw key is
  returned once; store it in a server-side secret manager.
- `GET /api/v1/w/{workspace_slug}/ingest/keys` lists metadata only.
- `DELETE /api/v1/w/{workspace_slug}/ingest/keys/{key_id}` revokes a key.

Key management uses the user's Supabase access token. Event uploads use the
revocable workspace key in `X-AgentGuard-Key`. Do not put that key in browser code.
The linked Supabase project is at schema revision `0010_ingest_quarantine`;
the workspace-ingestion-key migration is included. The configured
session-pooler URL has passed schema verification. The ingestion route has
passed a live API smoke test using a temporary workspace key; owner-driven
workspace-key creation and framework-to-API smoke tests still need validation.

Install the SDK from the repository root:

```shell
pip install -e "sdks/python"
npm --prefix sdks/typescript install
npm --prefix sdks/typescript run build
```

Set `AGENTGUARD_API_KEY`, `AGENTGUARD_WORKSPACE_SLUG`, and (when not local)
`AGENTGUARD_BASE_URL` in the agent process environment. The Python SDK defaults
to `http://localhost:8000`; remote hosts must use HTTPS. The TypeScript SDK
requires an explicit HTTPS URL except for localhost.

## Python SDK basics

```python
import os

from agentguard_sdk import AgentGuardClient

client = AgentGuardClient(
    api_key=os.environ["AGENTGUARD_API_KEY"],
    workspace_slug=os.environ["AGENTGUARD_WORKSPACE_SLUG"],
    base_url=os.getenv("AGENTGUARD_BASE_URL", "http://localhost:8000"),
)

with client.task("support-agent", task_name="Resolve order question") as task:
    # Instrument the run below. The context manager sends buffered events on exit.
    task.record_llm(model="gpt-4o", input_tokens=1200, output_tokens=180)
    task.record_tool("order_lookup")
```

For multi-agent runs, call `task.child("agent-name")`; each child shares the
logical task reference but buffers separately, so flush each child before the
parent exits. Use the async SDK (`AsyncAgentGuardClient`) and `await task.flush()`
with asynchronous workflows.

Provider response capture reads only usage metadata:

```python
task.capture_response("anthropic", response)
```

Supported provider labels: `openai`, `azure`, `azure_openai`,
`openai_compatible`, `anthropic`, `google`, and `vertex`. Missing or invalid
usage counts raise an error; token counts are never guessed. You may pass a
provider-reported `cost` when recording a call. Missing costs remain unpriced;
automatic model-price estimates are disabled until rates are verified.

## LangChain and LangGraph

Install the optional callback dependency:

```shell
pip install -e "sdks/python[langchain]"
```

Attach `AgentGuardCallbackHandler` to a run and flush the logical task after
the graph or chain completes:

```python
from agentguard_sdk.integrations.langchain import AgentGuardCallbackHandler

with client.task("support-agent") as task:
    chain.invoke(
        {"question": question},
        config={"callbacks": [AgentGuardCallbackHandler(task)]},
    )
```

LangGraph uses the same callback/config pattern. The callback records provider
usage returned by the model integrations and tool names; if usage is absent, it
warns and records no invented totals. `strict_usage=True` turns missing usage
into an exception. Prompts, model outputs, and tool arguments are not uploaded.

## CrewAI

Install the optional CrewAI dependency:

```shell
pip install -e "sdks/python[crewai]"
```

Install the event listener once per process. It subscribes to CrewAI's global
event bus and uses a context manager to bind each run to the right task:

```python
from agentguard_sdk.integrations.crewai import install_crewai_listener

listener = install_crewai_listener()
with client.task("research-crew") as task:
    with listener.track(task):
        crew.kickoff()
```

For asynchronous runs use `async with listener.track_async(task)`. Flush any
child tasks separately. The adapter records completed LLM token usage and tool
names only; it does not upload prompts, tool arguments, or outputs.

## AutoGen

Install the optional AutoGen dependency:

```shell
pip install -e "sdks/python[autogen]"
```

Attach the event handler to AutoGen's event logger once per process, then scope
each task with `handler.track(...)`:

```python
from agentguard_sdk.integrations.autogen import (
    attach_autogen_handler,
    detach_autogen_handler,
)

handler = attach_autogen_handler()
with client.task("support-team") as task:
    with handler.track(task):
        await team.run(task=question)

# Remove it during process shutdown.
detach_autogen_handler(handler)
```

The handler uses AutoGen's structured event fields and does not serialize the
message or response dictionaries. It records model token counts and tool names.
If worker-thread context is absent, it attributes events only when exactly one
AgentGuard task is active; ambiguous events are warned and omitted rather than
assigned to the wrong workspace task.

## OpenAI Agents SDK

Install the optional Python adapter:

```shell
pip install -e "sdks/python[openai-agents]"
```

Register one processor for the process and flush it during shutdown:

```python
from agentguard_sdk.integrations.openai_agents import add_agentguard_trace_processor

processor = add_agentguard_trace_processor(client)
# Run Agents SDK workflows.
processor.force_flush()
processor.shutdown()
```

This registers AgentGuard as an *additional* tracing processor. The OpenAI Agents
SDK's default processor may also send trace content to OpenAI. If that is not
desired, pass `replace_default=True` to the helper; this replaces the SDK's
processors with AgentGuard's processor.

The TypeScript adapter is available from `@agentguard/sdk/integrations/openai-agents`:

```ts
import { addTraceProcessor } from "@openai/agents";
import { AgentGuardClient } from "@agentguard/sdk";
import { createAgentGuardTracingProcessor } from "@agentguard/sdk/integrations/openai-agents";

const client = new AgentGuardClient({
  apiKey: process.env.AGENTGUARD_API_KEY!,
  workspaceSlug: process.env.AGENTGUARD_WORKSPACE_SLUG!,
  baseUrl: process.env.AGENTGUARD_BASE_URL,
});
const processor = createAgentGuardTracingProcessor(client);
addTraceProcessor(processor);
```

The TypeScript processor follows the same default-processor privacy caveat.
Call `processor.forceFlush()` before process shutdown. If the default OpenAI
export should be disabled, use the SDK's `setTraceProcessors([processor])`
instead of `addTraceProcessor(processor)`.

## Validation and operational limits

- Each upload contains at most 1,000 events; both SDKs split larger buffers.
- Reuse a task reference only within one workflow. Reuse across workflows is rejected.
- Timestamps must be ISO 8601 and include a UTC offset.
- Exact duplicate event payloads are skipped by the API.
- Event schemas intentionally allowlist metadata fields; prompts, outputs, credentials,
  and tool arguments are not accepted by either SDK.
- A local SDK test pass does not replace framework-version, migration,
  tenant-isolation, or deployment testing. The remote schema migration and
  database connection are verified, but live framework-to-API ingestion remains
  unverified in this environment.

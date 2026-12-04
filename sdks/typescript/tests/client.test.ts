import assert from "node:assert/strict";
import { test } from "node:test";

import {
  AgentGuardAPIError,
  AgentGuardClient,
  type AgentGuardEvent,
} from "../client.js";
import { createAgentGuardTracingProcessor } from "../integrations/openai-agents.js";
import { providerUsage } from "../providers.js";

const response = (accepted: number, rejected: unknown[] = []) =>
  new Response(
    JSON.stringify({
      accepted,
      skipped_duplicates: 0,
      task_ids: ["task-id"],
      workflow_ids: ["workflow-id"],
      rejected,
    }),
    { status: 200, headers: { "Content-Type": "application/json" } },
  );

test("upload authenticates with the workspace key and strips unapproved fields", async () => {
  let requestUrl = "";
  let request: RequestInit | undefined;
  const client = new AgentGuardClient({
    apiKey: "ag_live_test-secret",
    workspaceSlug: "my-workspace",
    baseUrl: "https://api.agentguard.test",
    fetchImpl: async (input, init) => {
      requestUrl = String(input);
      request = init;
      return response(1);
    },
  });
  const events = [
    {
      event: "llm_call",
      workflow: "support",
      task_ref: "task-1",
      prompt: "must not leave the process",
    } as unknown as AgentGuardEvent,
  ];

  const result = await client.upload(events);

  assert.equal(result.accepted, 1);
  assert.equal(
    requestUrl,
    "https://api.agentguard.test/api/v1/w/my-workspace/ingest/upload",
  );
  assert.equal(
    new Headers(request?.headers).get("X-AgentGuard-Key"),
    "ag_live_test-secret",
  );
  const payload = JSON.parse(String(request?.body)) as { events: Record<string, unknown>[] };
  assert.equal("prompt" in payload.events[0], false);
});

test("upload chunks requests at the API limit", async () => {
  const batchSizes: number[] = [];
  const client = new AgentGuardClient({
    apiKey: "ag_live_test-secret",
    workspaceSlug: "workspace",
    baseUrl: "https://api.agentguard.test",
    fetchImpl: async (_input, init) => {
      const body = JSON.parse(String(init?.body)) as { events: unknown[] };
      batchSizes.push(body.events.length);
      return response(
        body.events.length,
        body.events.length === 1
          ? [
              {
                entry_index: 0,
                error_code: "value_error",
                message: "invalid record",
                fingerprint: "a".repeat(64),
                quarantine_id: "quarantine-id",
              },
            ]
          : [],
      );
    },
  });
  const events = Array.from({ length: 1_001 }, (_, index) => ({
    event: "tool_call" as const,
    workflow: "support",
    task_ref: `task-${index}`,
  }));
  const result = await client.upload(events);
  assert.deepEqual(batchSizes, [1_000, 1]);
  assert.equal(result.accepted, 1_001);
  assert.equal(result.rejected[0].entry_index, 1_000);
});

test("provider usage rejects missing counts rather than inventing estimates", () => {
  assert.deepEqual(
    providerUsage("anthropic", {
      model: "claude",
      usage: { input_tokens: 5, output_tokens: 2 },
    }),
    { model: "claude", inputTokens: 5, outputTokens: 2 },
  );
  assert.throws(() => providerUsage("openai", { model: "gpt-4o" }), /does not include usage/);
});

test("API errors stay explicit and event validation rejects naive timestamps", async () => {
  const client = new AgentGuardClient({
    apiKey: "ag_live_test-secret",
    workspaceSlug: "workspace",
    baseUrl: "https://api.agentguard.test",
    fetchImpl: async () => new Response("{}", { status: 403 }),
  });
  await assert.rejects(
    client.upload([
      { event: "tool_call", workflow: "support", task_ref: "task-1" },
    ]),
    (error: unknown) =>
      error instanceof AgentGuardAPIError && error.statusCode === 403,
  );
  await assert.rejects(
    client.upload([
      {
        event: "tool_call",
        workflow: "support",
        task_ref: "task-1",
        occurred_at: "2026-01-01T10:00:00",
      },
    ]),
    /UTC offset/,
  );
});

test("OpenAI Agents tracing records generation and tool metadata without span content", async () => {
  let uploaded: { events: Record<string, unknown>[] } | undefined;
  const client = new AgentGuardClient({
    apiKey: "ag_live_test-secret",
    workspaceSlug: "workspace",
    baseUrl: "https://api.agentguard.test",
    fetchImpl: async (_input, init) => {
      uploaded = JSON.parse(String(init?.body)) as { events: Record<string, unknown>[] };
      return response(uploaded.events.length);
    },
  });
  const processor = createAgentGuardTracingProcessor(client);
  const trace = { traceId: "trace_123", name: "support" };
  await processor.onTraceStart(trace);
  const agentSpan = {
    traceId: trace.traceId,
    spanId: "agent-1",
    spanData: { type: "agent", name: "triage" },
  };
  const generationSpan = {
    traceId: trace.traceId,
    spanId: "generation-1",
    parentId: "agent-1",
    spanData: {
      type: "generation",
      model: "gpt-4o",
      usage: { inputTokens: 10, outputTokens: 4 },
      input: [{ content: "private prompt" }],
    },
  };
  await processor.onSpanStart(agentSpan);
  await processor.onSpanStart(generationSpan);
  await processor.onSpanEnd(generationSpan);
  await processor.onSpanEnd({
    traceId: trace.traceId,
    spanId: "tool-1",
    parentId: "agent-1",
    spanData: { type: "function", name: "lookup", input: "private args" },
  });
  await processor.onTraceEnd(trace);
  await processor.forceFlush();

  assert.equal(uploaded?.events.length, 2);
  assert.equal(uploaded?.events[0].agent_name, "triage");
  assert.equal(uploaded?.events[0].input_tokens, 10);
  assert.equal("input" in uploaded!.events[0], false);
  assert.equal(uploaded?.events[1].tool_name, "lookup");
  await processor.shutdown();
});

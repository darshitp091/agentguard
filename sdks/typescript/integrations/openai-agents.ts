import { AgentGuardClient, type AgentGuardTask } from "../client.js";

type TraceLike = {
  traceId: string;
  name: string;
};

type SpanLike = {
  traceId: string;
  spanId: string;
  parentId?: string | null;
  spanData: {
    type: string;
    name?: unknown;
    model?: unknown;
    usage?: unknown;
    input?: unknown;
    output?: unknown;
  };
};

type TraceProcessor = {
  onTraceStart(trace: TraceLike): Promise<void>;
  onTraceEnd(trace: TraceLike): Promise<void>;
  onSpanStart(span: SpanLike): Promise<void>;
  onSpanEnd(span: SpanLike): Promise<void>;
  forceFlush(): Promise<void>;
  shutdown(timeout?: number): Promise<void>;
};

function safeCount(value: unknown): number | undefined {
  return Number.isSafeInteger(value) && Number(value) >= 0 ? Number(value) : undefined;
}

function readUsage(usage: unknown, key: string): unknown {
  if (typeof usage !== "object" || usage === null) return undefined;
  return (usage as Record<string, unknown>)[key];
}

export function createAgentGuardTracingProcessor(
  client: AgentGuardClient,
): TraceProcessor {
  const tasks = new Map<string, AgentGuardTask>();
  const agentsBySpan = new Map<string, string | undefined>();
  const pendingTasks = new Map<string, AgentGuardTask>();
  let shutDown = false;

  return {
    async onTraceStart(trace) {
      if (shutDown) throw new Error("AgentGuard tracing processor has been shut down.");
      tasks.set(trace.traceId, client.task(trace.name, { taskRef: trace.traceId }));
    },
    async onTraceEnd(trace) {
      const task = tasks.get(trace.traceId);
      tasks.delete(trace.traceId);
      for (const key of agentsBySpan.keys()) {
        if (key.startsWith(`${trace.traceId}:`)) agentsBySpan.delete(key);
      }
      if (task) {
        pendingTasks.set(trace.traceId, task);
        await task.flush();
        pendingTasks.delete(trace.traceId);
      }
    },
    async onSpanStart(span) {
      const parentAgent = span.parentId
        ? agentsBySpan.get(`${span.traceId}:${span.parentId}`)
        : undefined;
      const agentName =
        span.spanData.type === "agent" && typeof span.spanData.name === "string"
          ? span.spanData.name
          : parentAgent;
      agentsBySpan.set(`${span.traceId}:${span.spanId}`, agentName);
    },
    async onSpanEnd(span) {
      const task = tasks.get(span.traceId);
      if (!task) return;
      const agentName = agentsBySpan.get(`${span.traceId}:${span.spanId}`);
      if (span.spanData.type === "generation") {
        const inputTokens = safeCount(readUsage(span.spanData.usage, "inputTokens"));
        const outputTokens = safeCount(readUsage(span.spanData.usage, "outputTokens"));
        if (inputTokens === undefined || outputTokens === undefined) return;
        task.recordLLM({
          model: typeof span.spanData.model === "string" ? span.spanData.model : undefined,
          inputTokens,
          outputTokens,
          agentName,
          spanId: span.spanId,
          parentSpanId: span.parentId ?? undefined,
        });
      } else if (span.spanData.type === "function" && typeof span.spanData.name === "string") {
        task.recordTool(span.spanData.name, {
          agentName,
          spanId: span.spanId,
          parentSpanId: span.parentId ?? undefined,
        });
      }
    },
    async forceFlush() {
      for (const [traceId, task] of tasks) pendingTasks.set(traceId, task);
      const results = await Promise.allSettled(
        [...pendingTasks].map(async ([traceId, task]) => {
          await task.flush();
          pendingTasks.delete(traceId);
        }),
      );
      const failed = results.find(
        (result): result is PromiseRejectedResult => result.status === "rejected",
      );
      if (failed) throw failed.reason;
    },
    async shutdown() {
      shutDown = true;
      for (const [traceId, task] of tasks) pendingTasks.set(traceId, task);
      tasks.clear();
      await this.forceFlush();
    },
  };
}

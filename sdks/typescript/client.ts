import { providerUsage, type ProviderName } from "./providers.js";

export const MAX_EVENTS_PER_UPLOAD = 1_000;

export type EventType = "llm_call" | "tool_call" | "retry" | "model_switch";

export type AgentGuardEvent = {
  event: EventType;
  task_ref: string;
  workflow: string;
  task_name?: string;
  model?: string;
  agent_name?: string;
  tool_name?: string;
  span_id?: string;
  parent_span_id?: string;
  input_tokens?: number;
  output_tokens?: number;
  cost?: number;
  occurred_at?: string;
};

export type UploadResponse = {
  accepted: number;
  skipped_duplicates: number;
  task_ids: string[];
  workflow_ids: string[];
  rejected: RejectedEntry[];
};

export type RejectedEntry = {
  entry_index: number;
  error_code: string;
  message: string;
  fingerprint: string;
  quarantine_id: string;
};

export type AgentGuardClientOptions = {
  apiKey: string;
  workspaceSlug: string;
  baseUrl?: string;
  timeoutMs?: number;
  maxRetries?: number;
  fetchImpl?: typeof fetch;
};

export class AgentGuardAPIError extends Error {
  constructor(
    message: string,
    public readonly statusCode: number,
  ) {
    super(message);
    this.name = "AgentGuardAPIError";
  }
}

const fieldLimits: Record<string, number> = {
  task_ref: 255,
  workflow: 160,
  task_name: 200,
  model: 120,
  agent_name: 120,
  tool_name: 120,
  span_id: 255,
  parent_span_id: 255,
};

const allowedFields = new Set([
  "event",
  "task_ref",
  "workflow",
  "task_name",
  "model",
  "agent_name",
  "tool_name",
  "span_id",
  "parent_span_id",
  "input_tokens",
  "output_tokens",
  "cost",
  "occurred_at",
]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function validateEvent(input: AgentGuardEvent | Record<string, unknown>): AgentGuardEvent {
  const event = Object.fromEntries(
    Object.entries(input).filter(([key]) => allowedFields.has(key)),
  ) as Record<string, unknown>;

  if (!["llm_call", "tool_call", "retry", "model_switch"].includes(String(event.event))) {
    throw new TypeError("Unsupported AgentGuard event type.");
  }
  for (const [field, limit] of Object.entries(fieldLimits)) {
    const value = event[field];
    if ((field === "task_ref" || field === "workflow") && typeof value !== "string") {
      throw new TypeError(`${field} is required.`);
    }
    if (value !== undefined && value !== null) {
      if (typeof value !== "string" || value.length > limit) {
        throw new TypeError(`${field} must be a string of at most ${limit} characters.`);
      }
      if ((field === "task_ref" || field === "workflow") && value.trim().length === 0) {
        throw new TypeError(`${field} is required.`);
      }
    }
  }
  for (const field of ["input_tokens", "output_tokens"] as const) {
    const value = event[field] ?? 0;
    if (!Number.isSafeInteger(value) || Number(value) < 0) {
      throw new TypeError(`${field} must be a non-negative safe integer.`);
    }
  }
  const cost = event.cost;
  if (
    cost !== undefined &&
    (typeof cost !== "number" || !Number.isFinite(cost) || cost < 0)
  ) {
    throw new TypeError("cost must be a non-negative number.");
  }
  const occurredAt = event.occurred_at;
  if (occurredAt !== undefined) {
    if (
      typeof occurredAt !== "string" ||
      !/(Z|[+-]\d{2}:\d{2})$/i.test(occurredAt) ||
      !Number.isFinite(Date.parse(occurredAt))
    ) {
      throw new TypeError("occurred_at must be a valid ISO 8601 timestamp with a UTC offset.");
    }
  }
  return event as AgentGuardEvent;
}

function validateUploadResponse(value: unknown): UploadResponse {
  if (
    !isRecord(value) ||
    !Number.isSafeInteger(value.accepted) ||
    !Number.isSafeInteger(value.skipped_duplicates) ||
    !Array.isArray(value.task_ids) ||
    !value.task_ids.every((id) => typeof id === "string") ||
    !Array.isArray(value.workflow_ids) ||
    !value.workflow_ids.every((id) => typeof id === "string") ||
    (value.rejected !== undefined &&
      (!Array.isArray(value.rejected) ||
        !value.rejected.every(
          (entry) =>
            isRecord(entry) &&
            Number.isSafeInteger(entry.entry_index) &&
            Number(entry.entry_index) >= 0 &&
            ["error_code", "message", "fingerprint", "quarantine_id"].every(
              (field) => typeof entry[field] === "string",
            ),
        )))
  ) {
    throw new AgentGuardAPIError("AgentGuard returned an invalid upload response.", 502);
  }
  return { ...value, rejected: value.rejected ?? [] } as UploadResponse;
}

function retryDelay(attempt: number, retryAfter: string | null): number {
  if (retryAfter !== null) {
    const parsed = Number(retryAfter);
    if (Number.isFinite(parsed)) {
      return Math.min(Math.max(parsed, 0), 10) * 1_000;
    }
    const parsedDate = Date.parse(retryAfter);
    if (Number.isFinite(parsedDate)) {
      return Math.min(Math.max(parsedDate - Date.now(), 0), 10_000);
    }
  }
  return Math.min(250 * 2 ** attempt + Math.random() * 100, 5_000);
}

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export class AgentGuardClient {
  readonly #apiKey: string;
  readonly #url: string;
  readonly #timeoutMs: number;
  readonly #maxRetries: number;
  readonly #fetch: typeof fetch;

  constructor(options: AgentGuardClientOptions) {
    const {
      apiKey,
      workspaceSlug,
      baseUrl = "http://localhost:8000",
      timeoutMs = 10_000,
      maxRetries = 2,
      fetchImpl = globalThis.fetch,
    } = options;
    if (!apiKey.startsWith("ag_live_")) {
      throw new TypeError("apiKey must be a live AgentGuard ingestion key.");
    }
    if (
      workspaceSlug.length < 1 ||
      workspaceSlug.length > 64 ||
      !/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/.test(workspaceSlug)
    ) {
      throw new TypeError("workspaceSlug must use lowercase letters, digits, and hyphens.");
    }
    const parsed = new URL(baseUrl);
    if (
      parsed.protocol !== "https:" &&
      !(parsed.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(parsed.hostname))
    ) {
      throw new TypeError("baseUrl must use HTTPS except for localhost development.");
    }
    if (parsed.username || parsed.password || parsed.search || parsed.hash) {
      throw new TypeError("baseUrl must not contain credentials, a query, or a fragment.");
    }
    if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) {
      throw new TypeError("timeoutMs must be positive.");
    }
    if (!Number.isInteger(maxRetries) || maxRetries < 0 || maxRetries > 5) {
      throw new TypeError("maxRetries must be between 0 and 5.");
    }
    if (typeof fetchImpl !== "function") {
      throw new TypeError("A Fetch-compatible implementation is required.");
    }
    this.#apiKey = apiKey;
    this.#url = new URL(
      `/api/v1/w/${encodeURIComponent(workspaceSlug)}/ingest/upload`,
      parsed,
    ).toString();
    this.#timeoutMs = timeoutMs;
    this.#maxRetries = maxRetries;
    this.#fetch = fetchImpl;
  }

  task(
    workflow: string,
    options: { taskRef?: string; taskName?: string; agentName?: string } = {},
  ): AgentGuardTask {
    return new AgentGuardTask(this, workflow, options);
  }

  async upload(events: readonly (AgentGuardEvent | Record<string, unknown>)[]): Promise<UploadResponse> {
    const validated = events.map(validateEvent);
    const total: UploadResponse = {
      accepted: 0,
      skipped_duplicates: 0,
      task_ids: [],
      workflow_ids: [],
      rejected: [],
    };
    for (let start = 0; start < validated.length; start += MAX_EVENTS_PER_UPLOAD) {
      const response = await this.#send(validated.slice(start, start + MAX_EVENTS_PER_UPLOAD));
      total.accepted += response.accepted;
      total.skipped_duplicates += response.skipped_duplicates;
      total.task_ids.push(...response.task_ids);
      total.workflow_ids.push(...response.workflow_ids);
      total.rejected.push(
        ...response.rejected.map((entry) => ({
          ...entry,
          entry_index: entry.entry_index + start,
        })),
      );
    }
    total.task_ids = [...new Set(total.task_ids)];
    total.workflow_ids = [...new Set(total.workflow_ids)];
    return total;
  }

  async #send(events: AgentGuardEvent[]): Promise<UploadResponse> {
    for (let attempt = 0; attempt <= this.#maxRetries; attempt += 1) {
      let response: Response;
      try {
        response = await this.#fetch(this.#url, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-AgentGuard-Key": this.#apiKey,
          },
          body: JSON.stringify({ events }),
          signal: AbortSignal.timeout(this.#timeoutMs),
        });
      } catch (error) {
        const retryable =
          error instanceof TypeError ||
          (error instanceof DOMException && error.name === "TimeoutError");
        if (!retryable) {
          throw error;
        }
        if (attempt === this.#maxRetries) {
          throw new AgentGuardAPIError("Could not reach the AgentGuard API.", 0);
        }
        await sleep(retryDelay(attempt, null));
        continue;
      }

      if ((response.status === 429 || response.status >= 500) && attempt < this.#maxRetries) {
        await sleep(retryDelay(attempt, response.headers.get("Retry-After")));
        continue;
      }
      if (!response.ok) {
        throw new AgentGuardAPIError(
          `AgentGuard rejected the event batch (HTTP ${response.status}).`,
          response.status,
        );
      }
      let payload: unknown;
      try {
        payload = await response.json();
      } catch {
        throw new AgentGuardAPIError("AgentGuard returned an invalid upload response.", 502);
      }
      return validateUploadResponse(payload);
    }
    throw new AgentGuardAPIError("AgentGuard could not accept the event batch.", 503);
  }
}

export class AgentGuardTask {
  readonly workflow: string;
  readonly taskRef: string;
  readonly taskName?: string;
  readonly agentName?: string;
  readonly #client: AgentGuardClient;
  readonly #events: AgentGuardEvent[] = [];

  constructor(
    client: AgentGuardClient,
    workflow: string,
    options: { taskRef?: string; taskName?: string; agentName?: string },
  ) {
    if (!workflow || workflow.length > 160) {
      throw new TypeError("workflow must contain 1 to 160 characters.");
    }
    this.#client = client;
    this.workflow = workflow;
    this.taskRef = options.taskRef ?? crypto.randomUUID();
    if (!this.taskRef.trim() || this.taskRef.length > 255) {
      throw new TypeError("taskRef must contain 1 to 255 characters.");
    }
    this.taskName = options.taskName;
    this.agentName = options.agentName;
  }

  recordLLM(options: {
    model?: string;
    inputTokens: number;
    outputTokens: number;
    cost?: number;
    agentName?: string;
    spanId?: string;
    parentSpanId?: string;
  }): void {
    this.#record("llm_call", {
      model: options.model,
      input_tokens: options.inputTokens,
      output_tokens: options.outputTokens,
      cost: options.cost,
      agent_name: options.agentName ?? this.agentName,
      span_id: options.spanId,
      parent_span_id: options.parentSpanId,
    });
  }

  recordTool(
    toolName: string,
    options: { agentName?: string; spanId?: string; parentSpanId?: string } = {},
  ): void {
    this.#record("tool_call", {
      tool_name: toolName,
      agent_name: options.agentName ?? this.agentName,
      span_id: options.spanId,
      parent_span_id: options.parentSpanId,
    });
  }

  recordRetry(options: {
    model?: string;
    agentName?: string;
    spanId?: string;
    parentSpanId?: string;
  } = {}): void {
    this.#record("retry", {
      model: options.model,
      agent_name: options.agentName ?? this.agentName,
      span_id: options.spanId,
      parent_span_id: options.parentSpanId,
    });
  }

  recordModelSwitch(options: {
    model: string;
    agentName?: string;
    spanId?: string;
    parentSpanId?: string;
  }): void {
    this.#record("model_switch", {
      model: options.model,
      agent_name: options.agentName ?? this.agentName,
      span_id: options.spanId,
      parent_span_id: options.parentSpanId,
    });
  }

  captureResponse(
    provider: ProviderName,
    response: unknown,
    options: { model?: string; cost?: number; agentName?: string; spanId?: string } = {},
  ): void {
    const usage = providerUsage(provider, response, options.model);
    this.recordLLM({
      ...usage,
      cost: options.cost,
      agentName: options.agentName,
      spanId: options.spanId,
    });
  }

  child(agentName: string, taskName = this.taskName): AgentGuardTask {
    return new AgentGuardTask(this.#client, this.workflow, {
      taskRef: this.taskRef,
      taskName,
      agentName,
    });
  }

  async flush(): Promise<UploadResponse> {
    if (this.#events.length === 0) {
      return {
        accepted: 0,
        skipped_duplicates: 0,
        task_ids: [],
        workflow_ids: [],
        rejected: [],
      };
    }
    const response = await this.#client.upload(this.#events);
    this.#events.length = 0;
    return response;
  }

  #record(
    event: EventType,
    fields: Partial<Omit<AgentGuardEvent, "event" | "task_ref" | "workflow">>,
  ): void {
    this.#events.push(
      validateEvent({
        event,
        workflow: this.workflow,
        task_ref: this.taskRef,
        task_name: this.taskName,
        occurred_at: new Date().toISOString(),
        ...fields,
      }),
    );
  }
}

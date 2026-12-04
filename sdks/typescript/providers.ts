export type ProviderName =
  | "openai"
  | "azure"
  | "azure_openai"
  | "openai_compatible"
  | "anthropic"
  | "claude"
  | "google"
  | "gemini"
  | "vertex";

export type ProviderUsage = {
  model?: string;
  inputTokens: number;
  outputTokens: number;
};

function field(value: unknown, key: string): unknown {
  if (typeof value !== "object" || value === null) return undefined;
  return (value as Record<string, unknown>)[key];
}

function firstNumber(value: unknown, ...keys: string[]): number | undefined {
  for (const key of keys) {
    const candidate = field(value, key);
    if (Number.isSafeInteger(candidate) && Number(candidate) >= 0) {
      return Number(candidate);
    }
  }
  return undefined;
}

export function providerUsage(
  provider: ProviderName,
  response: unknown,
  fallbackModel?: string,
): ProviderUsage {
  if (
    ![
      "openai",
      "azure",
      "azure_openai",
      "openai_compatible",
      "anthropic",
      "claude",
      "google",
      "gemini",
      "vertex",
    ].includes(provider)
  ) {
    throw new TypeError(`Unsupported provider: ${String(provider)}`);
  }
  let usage = field(response, "usage");
  let inputTokens: number | undefined;
  let outputTokens: number | undefined;
  if (provider === "anthropic" || provider === "claude") {
    inputTokens = firstNumber(usage, "input_tokens");
    outputTokens = firstNumber(usage, "output_tokens");
  } else if (provider === "google" || provider === "gemini" || provider === "vertex") {
    usage = field(response, "usageMetadata") ?? field(response, "usage_metadata") ?? usage;
    inputTokens = firstNumber(usage, "promptTokenCount", "prompt_token_count", "prompt_tokens");
    outputTokens = firstNumber(
      usage,
      "candidatesTokenCount",
      "candidates_token_count",
      "completion_tokens",
    );
  } else {
    inputTokens = firstNumber(usage, "prompt_tokens", "input_tokens");
    outputTokens = firstNumber(usage, "completion_tokens", "output_tokens");
  }
  if (inputTokens === undefined || outputTokens === undefined) {
    throw new TypeError(
      "The provider response does not include usage counts; no estimated usage was recorded.",
    );
  }
  const model = field(response, "model") ?? field(response, "modelVersion") ?? fallbackModel;
  return {
    ...(typeof model === "string" ? { model } : {}),
    inputTokens,
    outputTokens,
  };
}

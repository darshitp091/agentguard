from collections.abc import Mapping
from typing import Any


def _get(value: object, key: str) -> Any:
    if isinstance(value, Mapping):
        return value.get(key)
    return getattr(value, key, None)


def _nested(value: object, *keys: str) -> Any:
    current: Any = value
    for key in keys:
        if current is None:
            return None
        current = _get(current, key)
    return current


def provider_usage(provider: str, response: object, *, model: str | None = None) -> dict[str, Any]:
    """Extract usage metadata only; request and response content are never inspected."""
    provider_name = provider.strip().lower().replace("-", "_")
    usage = _get(response, "usage")
    if provider_name in {"anthropic", "claude"}:
        input_tokens = _get(usage, "input_tokens")
        output_tokens = _get(usage, "output_tokens")
    elif provider_name in {"google", "gemini", "vertex"}:
        usage = _get(response, "usage_metadata") or usage
        input_tokens = _get(usage, "prompt_token_count")
        output_tokens = _get(usage, "candidates_token_count")
        if input_tokens is None:
            input_tokens = _get(usage, "prompt_tokens")
        if output_tokens is None:
            output_tokens = _get(usage, "completion_tokens")
    elif provider_name in {"openai", "azure", "azure_openai", "openai_compatible"}:
        input_tokens = _get(usage, "prompt_tokens")
        output_tokens = _get(usage, "completion_tokens")
        if input_tokens is None:
            input_tokens = _get(usage, "input_tokens")
        if output_tokens is None:
            output_tokens = _get(usage, "output_tokens")
    else:
        raise ValueError(f"Unsupported provider: {provider}")

    if input_tokens is None or output_tokens is None:
        raise ValueError(
            "The provider response does not include usage counts; no estimated usage was recorded."
        )
    if (
        isinstance(input_tokens, bool)
        or isinstance(output_tokens, bool)
        or not isinstance(input_tokens, int)
        or not isinstance(output_tokens, int)
        or input_tokens < 0
        or output_tokens < 0
    ):
        raise ValueError("Provider usage counts must be non-negative integers.")
    response_model = _get(response, "model") or _get(response, "model_version") or model
    return {
        "model": response_model,
        "input_tokens": input_tokens,
        "output_tokens": output_tokens,
    }

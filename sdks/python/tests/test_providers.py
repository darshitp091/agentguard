from types import SimpleNamespace

import pytest

from agentguard_sdk.providers import provider_usage


@pytest.mark.parametrize(
    ("provider", "response", "model", "input_tokens", "output_tokens"),
    [
        (
            "openai",
            SimpleNamespace(
                model="gpt-4o",
                usage=SimpleNamespace(prompt_tokens=12, completion_tokens=8),
            ),
            "gpt-4o",
            12,
            8,
        ),
        (
            "azure",
            {"model": "deployment-name", "usage": {"input_tokens": 7, "output_tokens": 3}},
            "deployment-name",
            7,
            3,
        ),
        (
            "anthropic",
            SimpleNamespace(
                model="claude-model",
                usage=SimpleNamespace(input_tokens=4, output_tokens=2),
            ),
            "claude-model",
            4,
            2,
        ),
        (
            "google",
            SimpleNamespace(
                model_version="gemini-model",
                usage_metadata=SimpleNamespace(prompt_token_count=9, candidates_token_count=5),
            ),
            "gemini-model",
            9,
            5,
        ),
    ],
)
def test_provider_usage_extracts_counts_without_reading_content(
    provider: str,
    response: object,
    model: str,
    input_tokens: int,
    output_tokens: int,
) -> None:
    result = provider_usage(provider, response)
    assert result == {
        "model": model,
        "input_tokens": input_tokens,
        "output_tokens": output_tokens,
    }


def test_provider_usage_requires_actual_usage_and_rejects_unknown_provider() -> None:
    with pytest.raises(ValueError, match="does not include usage"):
        provider_usage("openai", {"model": "gpt-4o"})
    with pytest.raises(ValueError, match="Unsupported provider"):
        provider_usage("unknown", {})

from __future__ import annotations

import warnings
from collections.abc import Mapping, Sequence
from typing import Any

try:
    from langchain_core.callbacks import BaseCallbackHandler
except ImportError as error:
    raise ImportError(
        "Install the LangChain adapter with `pip install agentguard-sdk[langchain]`."
    ) from error

from agentguard_sdk.client import AgentGuardTask


def _read(value: object, key: str) -> Any:
    if isinstance(value, Mapping):
        return value.get(key)
    return getattr(value, key, None)


def _llm_usage(response: object) -> tuple[str | None, int, int] | None:
    llm_output = _read(response, "llm_output") or {}
    generations: Sequence[Any] = _read(response, "generations") or ()
    generation = next((item for group in generations for item in group), None)
    message = _read(generation, "message") if generation is not None else None
    usage = (
        _read(message, "usage_metadata")
        or _read(_read(message, "response_metadata"), "token_usage")
        or _read(llm_output, "token_usage")
        or _read(llm_output, "usage")
    )
    if not usage:
        return None
    input_tokens = _read(usage, "input_tokens")
    if input_tokens is None:
        input_tokens = _read(usage, "prompt_tokens")
    output_tokens = _read(usage, "output_tokens")
    if output_tokens is None:
        output_tokens = _read(usage, "completion_tokens")
    if (
        isinstance(input_tokens, bool)
        or isinstance(output_tokens, bool)
        or not isinstance(input_tokens, int)
        or not isinstance(output_tokens, int)
        or input_tokens < 0
        or output_tokens < 0
    ):
        return None
    model = (
        _read(llm_output, "model_name")
        or _read(llm_output, "model")
        or _read(_read(message, "response_metadata"), "model_name")
    )
    return model if isinstance(model, str) else None, input_tokens, output_tokens


class AgentGuardCallbackHandler(BaseCallbackHandler):
    """Captures LangChain/LangGraph callback usage without inspecting prompts."""

    def __init__(self, task: AgentGuardTask, *, strict_usage: bool = False) -> None:
        self._task = task
        self._strict_usage = strict_usage
        self.raise_error = strict_usage

    def on_llm_end(self, response: object, **kwargs: Any) -> None:
        usage = _llm_usage(response)
        if usage is None:
            message = (
                "LangChain did not return token-usage metadata. Enable usage reporting "
                "on the model provider; AgentGuard did not guess token counts."
            )
            if self._strict_usage:
                raise ValueError(message)
            warnings.warn(message, RuntimeWarning, stacklevel=2)
            return
        model, input_tokens, output_tokens = usage
        self._task.record_llm(
            model=model,
            input_tokens=input_tokens,
            output_tokens=output_tokens,
            span_id=str(kwargs["run_id"]) if kwargs.get("run_id") else None,
            parent_span_id=(
                str(kwargs["parent_run_id"]) if kwargs.get("parent_run_id") else None
            ),
        )

    def on_tool_end(self, output: object, **kwargs: Any) -> None:
        del output
        name = kwargs.get("name")
        if not isinstance(name, str) or not name:
            name = "tool"
        self._task.record_tool(
            name,
            span_id=str(kwargs["run_id"]) if kwargs.get("run_id") else None,
            parent_span_id=(
                str(kwargs["parent_run_id"]) if kwargs.get("parent_run_id") else None
            ),
        )

    def on_retry(self, retry_state: object, **kwargs: Any) -> None:
        del retry_state
        self._task.record_retry(
            model=kwargs.get("model_name"),
            span_id=str(kwargs["run_id"]) if kwargs.get("run_id") else None,
            parent_span_id=(
                str(kwargs["parent_run_id"]) if kwargs.get("parent_run_id") else None
            ),
        )


LangGraphCallbackHandler = AgentGuardCallbackHandler

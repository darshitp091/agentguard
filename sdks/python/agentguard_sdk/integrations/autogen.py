from __future__ import annotations

import logging
import threading
import warnings
from collections.abc import Iterator, Mapping
from contextlib import contextmanager
from contextvars import ContextVar
from typing import Any

from agentguard_sdk.client import AgentGuardTask

_ACTIVE_TASK: ContextVar[AgentGuardTask | None] = ContextVar(
    "agentguard_autogen_task", default=None
)
_ACTIVE_TASKS: dict[AgentGuardTask, int] = {}
_ACTIVE_TASKS_LOCK = threading.Lock()
_HANDLERS: dict[str, AgentGuardAutoGenHandler] = {}
_HANDLERS_LOCK = threading.Lock()


def _current_task() -> AgentGuardTask | None:
    task = _ACTIVE_TASK.get()
    if task is not None:
        return task
    with _ACTIVE_TASKS_LOCK:
        if len(_ACTIVE_TASKS) == 1:
            return next(iter(_ACTIVE_TASKS))
        if len(_ACTIVE_TASKS) > 1:
            warnings.warn(
                "AutoGen event context is missing while multiple AgentGuard tasks are active; "
                "the event was omitted to avoid cross-task attribution.",
                RuntimeWarning,
                stacklevel=2,
            )
    return None


class AgentGuardAutoGenHandler(logging.Handler):
    """Capture scoped AutoGen events without serializing message content."""

    def __init__(self, logger_name: str) -> None:
        super().__init__(level=logging.INFO)
        self.logger_name = logger_name

    @contextmanager
    def track(self, task: AgentGuardTask) -> Iterator[None]:
        token = _ACTIVE_TASK.set(task)
        with _ACTIVE_TASKS_LOCK:
            _ACTIVE_TASKS[task] = _ACTIVE_TASKS.get(task, 0) + 1
        try:
            yield
        finally:
            _ACTIVE_TASK.reset(token)
            with _ACTIVE_TASKS_LOCK:
                active_count = _ACTIVE_TASKS[task] - 1
                if active_count:
                    _ACTIVE_TASKS[task] = active_count
                else:
                    _ACTIVE_TASKS.pop(task)

    def emit(self, record: logging.LogRecord) -> None:
        task = _current_task()
        if task is None:
            return
        event = record.msg
        fields = getattr(event, "kwargs", event)
        if not isinstance(fields, Mapping):
            return
        event_type = fields.get("type")
        if event_type in {"LLMCall", "LLMStreamEnd"}:
            prompt_tokens = fields.get("prompt_tokens")
            completion_tokens = fields.get("completion_tokens")
            if not _is_token_count(prompt_tokens) or not _is_token_count(completion_tokens):
                warnings.warn(
                    "AutoGen emitted invalid usage counts; the event was not recorded.",
                    RuntimeWarning,
                    stacklevel=2,
                )
                return
            agent_id = fields.get("agent_id")
            task.record_llm(
                model=_model_name(fields),
                input_tokens=prompt_tokens,
                output_tokens=completion_tokens,
                agent_name=agent_id if isinstance(agent_id, str) else None,
            )
        elif event_type == "ToolCall":
            tool_name = fields.get("tool_name")
            if isinstance(tool_name, str) and tool_name:
                agent_id = fields.get("agent_id")
                task.record_tool(
                    tool_name,
                    agent_name=agent_id if isinstance(agent_id, str) else None,
                )


def attach_autogen_handler(
    *,
    logger_name: str | None = None,
) -> AgentGuardAutoGenHandler:
    """Attach one process-wide handler to AutoGen's event logger."""
    if logger_name is None:
        try:
            from autogen_core import EVENT_LOGGER_NAME
        except ImportError as error:
            raise ImportError(
                "Install the AutoGen adapter with `pip install agentguard-sdk[autogen]`."
            ) from error
        logger_name = EVENT_LOGGER_NAME
    with _HANDLERS_LOCK:
        handler = _HANDLERS.get(logger_name)
        if handler is None:
            handler = AgentGuardAutoGenHandler(logger_name)
            logging.getLogger(logger_name).addHandler(handler)
            _HANDLERS[logger_name] = handler
        return handler


def detach_autogen_handler(handler: AgentGuardAutoGenHandler) -> None:
    """Remove a previously attached AutoGen event handler during process shutdown."""
    with _HANDLERS_LOCK:
        logging.getLogger(handler.logger_name).removeHandler(handler)
        if _HANDLERS.get(handler.logger_name) is handler:
            _HANDLERS.pop(handler.logger_name)
        handler.close()


def _is_token_count(value: object) -> bool:
    return isinstance(value, int) and not isinstance(value, bool) and value >= 0


def _model_name(fields: Mapping[str, Any]) -> str | None:
    model = fields.get("model") or fields.get("model_name")
    return model if isinstance(model, str) else None



from __future__ import annotations

import threading
import warnings
from collections.abc import AsyncIterator, Iterator, Mapping
from contextlib import asynccontextmanager, contextmanager
from contextvars import ContextVar, Token
from typing import Any

try:
    from crewai.events import (
        BaseEventListener,
        LLMCallCompletedEvent,
        ToolUsageFinishedEvent,
    )
    from crewai.events.event_bus import CrewAIEventsBus
except ImportError as error:
    raise ImportError(
        "Install the CrewAI adapter with `pip install agentguard-sdk[crewai]`."
    ) from error

from agentguard_sdk.client import AgentGuardTask

_ACTIVE_TASK: ContextVar[AgentGuardTask | None] = ContextVar(
    "agentguard_crewai_task", default=None
)
_ACTIVE_TASKS: dict[AgentGuardTask, int] = {}
_ACTIVE_TASKS_LOCK = threading.Lock()
_LISTENER: AgentGuardCrewAIListener | None = None
_LISTENER_LOCK = threading.Lock()


def _read(value: object, key: str) -> Any:
    if isinstance(value, Mapping):
        return value.get(key)
    return getattr(value, key, None)


def _count(usage: object, *keys: str) -> int | None:
    for key in keys:
        value = _read(usage, key)
        if isinstance(value, int) and not isinstance(value, bool) and value >= 0:
            return value
    return None


def _current_task() -> AgentGuardTask | None:
    task = _ACTIVE_TASK.get()
    if task is not None:
        return task
    with _ACTIVE_TASKS_LOCK:
        if len(_ACTIVE_TASKS) == 1:
            return next(iter(_ACTIVE_TASKS))
        if len(_ACTIVE_TASKS) > 1:
            warnings.warn(
                "CrewAI event context is missing while multiple AgentGuard tasks are active; "
                "the event was omitted to avoid cross-task attribution.",
                RuntimeWarning,
                stacklevel=2,
            )
    return None


def _track_task(task: AgentGuardTask) -> Token[AgentGuardTask | None]:
    token = _ACTIVE_TASK.set(task)
    with _ACTIVE_TASKS_LOCK:
        _ACTIVE_TASKS[task] = _ACTIVE_TASKS.get(task, 0) + 1
    return token


def _untrack_task(task: AgentGuardTask, token: Token[AgentGuardTask | None]) -> None:
    _ACTIVE_TASK.reset(token)
    with _ACTIVE_TASKS_LOCK:
        active_count = _ACTIVE_TASKS[task] - 1
        if active_count:
            _ACTIVE_TASKS[task] = active_count
        else:
            _ACTIVE_TASKS.pop(task)


class AgentGuardCrewAIListener(BaseEventListener):
    """Captures CrewAI LLM usage and tool names, excluding prompts and outputs."""

    def __init__(self) -> None:
        super().__init__()

    @contextmanager
    def track(self, task: AgentGuardTask) -> Iterator[None]:
        token = _track_task(task)
        try:
            yield
        finally:
            _untrack_task(task, token)

    @asynccontextmanager
    async def track_async(self, task: AgentGuardTask) -> AsyncIterator[None]:
        token = _track_task(task)
        try:
            yield
        finally:
            _untrack_task(task, token)

    def setup_listeners(self, event_bus: CrewAIEventsBus) -> None:
        @event_bus.on(LLMCallCompletedEvent)
        def on_llm_call_completed(_source: object, event: object) -> None:
            task = _current_task()
            if task is None:
                return
            usage = _read(event, "usage")
            input_tokens = _count(usage, "prompt_tokens", "input_tokens")
            output_tokens = _count(usage, "completion_tokens", "output_tokens")
            if input_tokens is None or output_tokens is None:
                warnings.warn(
                    "CrewAI did not provide token usage for a completed LLM call; "
                    "AgentGuard did not estimate the counts.",
                    RuntimeWarning,
                    stacklevel=2,
                )
                return
            agent = _read(event, "agent_role") or _read(event, "agent_id")
            task.record_llm(
                model=_read(event, "model"),
                input_tokens=input_tokens,
                output_tokens=output_tokens,
                agent_name=agent if isinstance(agent, str) else None,
                span_id=_read(event, "call_id"),
            )

        @event_bus.on(ToolUsageFinishedEvent)
        def on_tool_usage_finished(_source: object, event: object) -> None:
            task = _current_task()
            if task is None:
                return
            tool_name = _read(event, "tool_name")
            if not isinstance(tool_name, str) or not tool_name:
                return
            agent = _read(event, "agent_role") or _read(event, "agent_id")
            task.record_tool(
                tool_name,
                agent_name=agent if isinstance(agent, str) else None,
            )


def install_crewai_listener() -> AgentGuardCrewAIListener:
    """Install CrewAI's process-wide listener once and reuse it across agent runs."""
    global _LISTENER
    if _LISTENER is None:
        with _LISTENER_LOCK:
            if _LISTENER is None:
                _LISTENER = AgentGuardCrewAIListener()
    return _LISTENER

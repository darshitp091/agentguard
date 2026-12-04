from __future__ import annotations

import threading
import warnings
from collections.abc import Mapping
from concurrent.futures import Future, ThreadPoolExecutor
from typing import Any

try:
    from agents.tracing import TracingProcessor
except ImportError as error:
    raise ImportError(
        "Install the OpenAI Agents adapter with "
        "`pip install agentguard-sdk[openai-agents]`."
    ) from error

from agentguard_sdk.client import AgentGuardAPIError, AgentGuardClient, AgentGuardTask


def _read(value: object, key: str) -> Any:
    if isinstance(value, Mapping):
        return value.get(key)
    return getattr(value, key, None)


def _usage_count(usage: object, key: str) -> int | None:
    value = _read(usage, key)
    if isinstance(value, int) and not isinstance(value, bool) and value >= 0:
        return value
    return None


class AgentGuardTracingProcessor(TracingProcessor):
    """Exports usage counts and tool names from OpenAI Agents SDK traces only."""

    def __init__(self, client: AgentGuardClient) -> None:
        self._client = client
        self._lock = threading.Lock()
        self._tasks: dict[str, AgentGuardTask] = {}
        self._span_agents: dict[tuple[str, str], str | None] = {}
        self._uploads: dict[int, tuple[AgentGuardTask, Future[dict[str, Any]] | None]] = {}
        self._flush_lock = threading.Lock()
        self._executor = ThreadPoolExecutor(max_workers=1, thread_name_prefix="agentguard-upload")
        self._closed = False

    def on_trace_start(self, trace: object) -> None:
        trace_id = _read(trace, "trace_id")
        name = _read(trace, "name")
        if not isinstance(trace_id, str) or not isinstance(name, str) or not name:
            warnings.warn("OpenAI Agents emitted a trace without a usable id or name.", stacklevel=2)
            return
        with self._lock:
            if self._closed:
                warnings.warn("AgentGuard tracing processor is already shut down.", stacklevel=2)
                return
            self._tasks[trace_id] = self._client.task(name, task_ref=trace_id)

    def on_trace_end(self, trace: object) -> None:
        trace_id = _read(trace, "trace_id")
        if not isinstance(trace_id, str):
            return
        with self._lock:
            task = self._tasks.pop(trace_id, None)
            if task is not None:
                self._uploads[id(task)] = (task, self._executor.submit(task.flush))
            for key in [key for key in self._span_agents if key[0] == trace_id]:
                self._span_agents.pop(key, None)

    def on_span_start(self, span: object) -> None:
        trace_id = _read(span, "trace_id")
        span_id = _read(span, "span_id")
        span_data = _read(span, "span_data")
        if not isinstance(trace_id, str) or not isinstance(span_id, str):
            return
        parent_id = _read(span, "parent_id")
        with self._lock:
            parent_agent = self._span_agents.get((trace_id, parent_id)) if parent_id else None
            agent_name = _read(span_data, "name") if _read(span_data, "type") == "agent" else parent_agent
            self._span_agents[(trace_id, span_id)] = (
                agent_name if isinstance(agent_name, str) else None
            )

    def on_span_end(self, span: object) -> None:
        trace_id = _read(span, "trace_id")
        span_id = _read(span, "span_id")
        span_data = _read(span, "span_data")
        if not isinstance(trace_id, str) or not isinstance(span_id, str):
            return
        span_type = _read(span_data, "type")
        with self._lock:
            task = self._tasks.get(trace_id)
            agent_name = self._span_agents.get((trace_id, span_id))
            parent_id = _read(span, "parent_id")
            if task is None:
                return
            if span_type == "generation":
                usage = _read(span_data, "usage")
                input_tokens = _usage_count(usage, "input_tokens")
                output_tokens = _usage_count(usage, "output_tokens")
                if input_tokens is None or output_tokens is None:
                    warnings.warn(
                        "OpenAI Agents generation span has no valid usage counts; "
                        "AgentGuard did not estimate the counts.",
                        RuntimeWarning,
                        stacklevel=2,
                    )
                    return
                task.record_llm(
                    model=_read(span_data, "model"),
                    input_tokens=input_tokens,
                    output_tokens=output_tokens,
                    agent_name=agent_name,
                    span_id=span_id,
                    parent_span_id=parent_id if isinstance(parent_id, str) else None,
                )
            elif span_type == "function":
                name = _read(span_data, "name")
                if isinstance(name, str) and name:
                    task.record_tool(
                        name,
                        agent_name=agent_name,
                        span_id=span_id,
                        parent_span_id=parent_id if isinstance(parent_id, str) else None,
                    )

    def force_flush(self) -> None:
        with self._flush_lock:
            with self._lock:
                uploads = list(self._uploads.items())
            errors: list[AgentGuardAPIError] = []
            for task_id, (task, upload) in uploads:
                if upload is None:
                    upload = self._executor.submit(task.flush)
                    with self._lock:
                        self._uploads[task_id] = (task, upload)
                try:
                    upload.result()
                except AgentGuardAPIError as error:
                    errors.append(error)
                    with self._lock:
                        self._uploads[task_id] = (task, None)
                else:
                    with self._lock:
                        self._uploads.pop(task_id, None)
            if errors:
                raise errors[0]

    def shutdown(self) -> None:
        with self._lock:
            self._closed = True
            active_tasks = list(self._tasks.values())
            self._tasks.clear()
            for task in active_tasks:
                self._uploads[id(task)] = (task, self._executor.submit(task.flush))
        try:
            self.force_flush()
        finally:
            self._executor.shutdown(wait=True)


def add_agentguard_trace_processor(
    client: AgentGuardClient,
    *,
    replace_default: bool = False,
) -> AgentGuardTracingProcessor:
    """Register AgentGuard with the OpenAI Agents SDK's global trace provider."""
    from agents.tracing import add_trace_processor, set_trace_processors

    processor = AgentGuardTracingProcessor(client)
    if replace_default:
        set_trace_processors([processor])
    else:
        add_trace_processor(processor)
    return processor

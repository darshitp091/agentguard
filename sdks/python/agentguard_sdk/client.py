from __future__ import annotations

import asyncio
import math
import random
import time
from collections.abc import Mapping, Sequence
from datetime import UTC, datetime
from typing import Any, Self
from urllib.parse import quote, urlsplit
from uuid import uuid4

import httpx

from agentguard_sdk.providers import provider_usage

MAX_EVENTS_PER_UPLOAD = 1000
ALLOWED_EVENTS = frozenset({"llm_call", "tool_call", "retry", "model_switch"})
_STRING_LIMITS = {
    "task_ref": 255,
    "workflow": 160,
    "task_name": 200,
    "model": 120,
    "agent_name": 120,
    "tool_name": 120,
    "span_id": 255,
    "parent_span_id": 255,
}
_EVENT_FIELDS = frozenset(
    {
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
    }
)


class AgentGuardAPIError(RuntimeError):
    def __init__(self, status_code: int, message: str) -> None:
        super().__init__(message)
        self.status_code = status_code


def _validate_event(event: Mapping[str, Any]) -> dict[str, Any]:
    result = {key: value for key, value in event.items() if key in _EVENT_FIELDS}
    if result.get("event") not in ALLOWED_EVENTS:
        raise ValueError("Unsupported AgentGuard event type.")
    for field, limit in _STRING_LIMITS.items():
        value = result.get(field)
        if field in {"task_ref", "workflow"} and (
            not isinstance(value, str) or not value.strip()
        ):
            raise ValueError(f"{field} is required.")
        if value is not None and (not isinstance(value, str) or len(value) > limit):
            raise ValueError(f"{field} must be a string of at most {limit} characters.")
    for field in ("input_tokens", "output_tokens"):
        value = result.get(field, 0)
        if isinstance(value, bool) or not isinstance(value, int) or value < 0:
            raise ValueError(f"{field} must be a non-negative integer.")
    cost = result.get("cost")
    if cost is not None and (
        isinstance(cost, bool)
        or not isinstance(cost, (int, float))
        or not math.isfinite(cost)
        or cost < 0
    ):
        raise ValueError("cost must be a non-negative number.")
    occurred_at = result.get("occurred_at")
    if occurred_at is not None:
        if not isinstance(occurred_at, str):
            raise ValueError("occurred_at must be an ISO 8601 string.")
        try:
            timestamp = datetime.fromisoformat(occurred_at)
        except ValueError as error:
            raise ValueError("occurred_at must be a valid ISO 8601 timestamp.") from error
        if timestamp.utcoffset() is None:
            raise ValueError("occurred_at must include a UTC offset.")
    return result


class _ClientBase:
    def __init__(
        self,
        *,
        api_key: str,
        workspace_slug: str,
        base_url: str,
        timeout: float,
    ) -> None:
        if not api_key.startswith("ag_live_"):
            raise ValueError("api_key must be a live AgentGuard ingestion key.")
        if not workspace_slug or len(workspace_slug) > 64:
            raise ValueError("workspace_slug must contain 1 to 64 characters.")
        if not (
            workspace_slug[0].isalnum()
            and workspace_slug[-1].isalnum()
            and all(char in "abcdefghijklmnopqrstuvwxyz0123456789-" for char in workspace_slug)
        ):
            raise ValueError("workspace_slug must use lowercase letters, digits, and hyphens.")
        if timeout <= 0:
            raise ValueError("timeout must be positive.")
        parsed_url = urlsplit(base_url)
        if (
            parsed_url.scheme != "https"
            and not (
                parsed_url.scheme == "http"
                and parsed_url.hostname in {"localhost", "127.0.0.1", "::1"}
            )
        ):
            raise ValueError("base_url must use HTTPS except for localhost development.")
        if parsed_url.username or parsed_url.password or parsed_url.query or parsed_url.fragment:
            raise ValueError("base_url must not contain credentials, a query, or a fragment.")
        self._api_key = api_key
        self._workspace_slug = quote(workspace_slug, safe="")
        self._base_url = base_url.rstrip("/")
        self._timeout = timeout
        self._path = f"/api/v1/w/{self._workspace_slug}/ingest/upload"

    def _resolve_task_ref(self, workflow: str, task_ref: str | None) -> str:
        if not workflow or len(workflow) > _STRING_LIMITS["workflow"]:
            raise ValueError("workflow must contain 1 to 160 characters.")
        resolved_task_ref = task_ref or str(uuid4())
        if not resolved_task_ref.strip() or len(resolved_task_ref) > _STRING_LIMITS["task_ref"]:
            raise ValueError("task_ref must contain 1 to 255 characters.")
        return resolved_task_ref

    def _event(
        self,
        event_type: str,
        *,
        workflow: str,
        task_ref: str,
        task_name: str | None,
        agent_name: str | None,
        input_tokens: int = 0,
        output_tokens: int = 0,
        tool_name: str | None = None,
        model: str | None = None,
        cost: float | None = None,
        span_id: str | None = None,
        parent_span_id: str | None = None,
    ) -> dict[str, Any]:
        event: dict[str, Any] = {
            "event": event_type,
            "workflow": workflow,
            "task_ref": task_ref,
            "input_tokens": input_tokens,
            "output_tokens": output_tokens,
            "occurred_at": datetime.now(UTC).isoformat(),
        }
        optional_fields = {
            "task_name": task_name,
            "agent_name": agent_name,
            "tool_name": tool_name,
            "model": model,
            "cost": cost,
            "span_id": span_id,
            "parent_span_id": parent_span_id,
        }
        event.update({key: value for key, value in optional_fields.items() if value is not None})
        return _validate_event(event)


class AgentGuardClient(_ClientBase):
    """Synchronous client for server-side agent workflows."""

    def __init__(
        self,
        *,
        api_key: str,
        workspace_slug: str,
        base_url: str = "http://localhost:8000",
        timeout: float = 10,
        max_retries: int = 2,
        http_client: httpx.Client | None = None,
    ) -> None:
        super().__init__(
            api_key=api_key,
            workspace_slug=workspace_slug,
            base_url=base_url,
            timeout=timeout,
        )
        if max_retries < 0 or max_retries > 5:
            raise ValueError("max_retries must be between 0 and 5.")
        self._max_retries = max_retries
        self._http = http_client or httpx.Client(base_url=self._base_url, timeout=timeout)
        self._owns_http = http_client is None

    def task(
        self,
        workflow: str,
        *,
        task_ref: str | None = None,
        task_name: str | None = None,
        agent_name: str | None = None,
    ) -> AgentGuardTask:
        resolved_task_ref = self._resolve_task_ref(workflow, task_ref)
        return AgentGuardTask(
            self,
            workflow=workflow,
            task_ref=resolved_task_ref,
            task_name=task_name,
            agent_name=agent_name,
        )

    def upload(self, events: Sequence[Mapping[str, Any]]) -> dict[str, Any]:
        validated = [_validate_event(event) for event in events]
        if not validated:
            return {
                "accepted": 0,
                "skipped_duplicates": 0,
                "task_ids": [],
                "workflow_ids": [],
                "rejected": [],
            }
        totals: dict[str, Any] = {
            "accepted": 0,
            "skipped_duplicates": 0,
            "task_ids": [],
            "workflow_ids": [],
            "rejected": [],
        }
        for start in range(0, len(validated), MAX_EVENTS_PER_UPLOAD):
            chunk = validated[start : start + MAX_EVENTS_PER_UPLOAD]
            response = self._send(chunk)
            totals["accepted"] += response["accepted"]
            totals["skipped_duplicates"] += response["skipped_duplicates"]
            totals["task_ids"].extend(response["task_ids"])
            totals["workflow_ids"].extend(response["workflow_ids"])
            totals["rejected"].extend(
                {**entry, "entry_index": entry["entry_index"] + start}
                for entry in response["rejected"]
            )
        totals["task_ids"] = list(dict.fromkeys(totals["task_ids"]))
        totals["workflow_ids"] = list(dict.fromkeys(totals["workflow_ids"]))
        return totals

    def _send(self, events: list[dict[str, Any]]) -> dict[str, Any]:
        headers = {"X-AgentGuard-Key": self._api_key}
        for attempt in range(self._max_retries + 1):
            try:
                response = self._http.post(self._path, headers=headers, json={"events": events})
            except httpx.TransportError as error:
                if attempt == self._max_retries:
                    raise AgentGuardAPIError(0, "Could not reach the AgentGuard API.") from error
                time.sleep(_retry_delay(attempt))
                continue
            if (
                attempt < self._max_retries
                and (response.status_code == 429 or response.status_code >= 500)
            ):
                time.sleep(_retry_delay(attempt, response.headers.get("Retry-After")))
                continue
            if not response.is_success:
                raise AgentGuardAPIError(
                    response.status_code,
                    f"AgentGuard rejected the event batch (HTTP {response.status_code}).",
                )
            try:
                payload = response.json()
                if not isinstance(payload, dict) or not {
                    "accepted",
                    "skipped_duplicates",
                    "task_ids",
                    "workflow_ids",
                }.issubset(payload):
                    raise ValueError
                _validate_upload_response(payload)
                return payload
            except (ValueError, TypeError) as error:
                raise AgentGuardAPIError(
                    response.status_code,
                    "AgentGuard returned an invalid upload response.",
                ) from error
        raise AgentGuardAPIError(503, "AgentGuard could not accept the event batch.")

    def close(self) -> None:
        if self._owns_http:
            self._http.close()

    def __enter__(self) -> Self:
        return self

    def __exit__(self, *_: object) -> None:
        self.close()


class AgentGuardTask:
    def __init__(
        self,
        client: AgentGuardClient,
        *,
        workflow: str,
        task_ref: str,
        task_name: str | None,
        agent_name: str | None,
    ) -> None:
        self._client = client
        self.workflow = workflow
        self.task_ref = task_ref
        self.task_name = task_name
        self.agent_name = agent_name
        self._events: list[dict[str, Any]] = []

    def record_llm(
        self,
        *,
        model: str | None,
        input_tokens: int,
        output_tokens: int,
        cost: float | None = None,
        agent_name: str | None = None,
        span_id: str | None = None,
        parent_span_id: str | None = None,
    ) -> None:
        self._record(
            "llm_call",
            model=model,
            input_tokens=input_tokens,
            output_tokens=output_tokens,
            cost=cost,
            agent_name=agent_name or self.agent_name,
            span_id=span_id,
            parent_span_id=parent_span_id,
        )

    def record_tool(
        self,
        tool_name: str,
        *,
        cost: float | None = None,
        agent_name: str | None = None,
        span_id: str | None = None,
        parent_span_id: str | None = None,
    ) -> None:
        self._record(
            "tool_call",
            tool_name=tool_name,
            cost=cost,
            agent_name=agent_name or self.agent_name,
            span_id=span_id,
            parent_span_id=parent_span_id,
        )

    def record_retry(
        self,
        *,
        model: str | None = None,
        agent_name: str | None = None,
        span_id: str | None = None,
        parent_span_id: str | None = None,
    ) -> None:
        self._record(
            "retry",
            model=model,
            agent_name=agent_name or self.agent_name,
            span_id=span_id,
            parent_span_id=parent_span_id,
        )

    def record_model_switch(
        self,
        *,
        model: str | None,
        agent_name: str | None = None,
        span_id: str | None = None,
        parent_span_id: str | None = None,
    ) -> None:
        self._record(
            "model_switch",
            model=model,
            agent_name=agent_name or self.agent_name,
            span_id=span_id,
            parent_span_id=parent_span_id,
        )

    def capture_response(
        self,
        provider: str,
        response: object,
        *,
        model: str | None = None,
        cost: float | None = None,
        agent_name: str | None = None,
        span_id: str | None = None,
        parent_span_id: str | None = None,
    ) -> None:
        usage = provider_usage(provider, response, model=model)
        self.record_llm(
            model=usage["model"],
            input_tokens=usage["input_tokens"],
            output_tokens=usage["output_tokens"],
            cost=cost,
            agent_name=agent_name,
            span_id=span_id,
            parent_span_id=parent_span_id,
        )

    def _record(self, event_type: str, **fields: Any) -> None:
        self._events.append(
            self._client._event(
                event_type,
                workflow=self.workflow,
                task_ref=self.task_ref,
                task_name=self.task_name,
                **fields,
            )
        )

    def flush(self) -> dict[str, Any]:
        if not self._events:
            return {
                "accepted": 0,
                "skipped_duplicates": 0,
                "task_ids": [],
                "workflow_ids": [],
                "rejected": [],
            }
        result = self._client.upload(self._events)
        self._events.clear()
        return result

    def child(self, agent_name: str, *, task_name: str | None = None) -> AgentGuardTask:
        return AgentGuardTask(
            self._client,
            workflow=self.workflow,
            task_ref=self.task_ref,
            task_name=task_name or self.task_name,
            agent_name=agent_name,
        )

    def __enter__(self) -> Self:
        return self

    def __exit__(self, exc_type: object, exc: BaseException | None, _traceback: object) -> bool:
        try:
            self.flush()
        except Exception as tracking_error:
            if exc is None:
                raise
            exc.add_note(f"AgentGuard event delivery also failed: {tracking_error}")
        return False


class AsyncAgentGuardClient(_ClientBase):
    """Asynchronous client for async agent frameworks."""

    def __init__(
        self,
        *,
        api_key: str,
        workspace_slug: str,
        base_url: str = "http://localhost:8000",
        timeout: float = 10,
        max_retries: int = 2,
        http_client: httpx.AsyncClient | None = None,
    ) -> None:
        super().__init__(
            api_key=api_key,
            workspace_slug=workspace_slug,
            base_url=base_url,
            timeout=timeout,
        )
        if max_retries < 0 or max_retries > 5:
            raise ValueError("max_retries must be between 0 and 5.")
        self._max_retries = max_retries
        self._http = http_client or httpx.AsyncClient(base_url=self._base_url, timeout=timeout)
        self._owns_http = http_client is None

    def task(
        self,
        workflow: str,
        *,
        task_ref: str | None = None,
        task_name: str | None = None,
        agent_name: str | None = None,
    ) -> AsyncAgentGuardTask:
        resolved_task_ref = self._resolve_task_ref(workflow, task_ref)
        return AsyncAgentGuardTask(
            self,
            workflow=workflow,
            task_ref=resolved_task_ref,
            task_name=task_name,
            agent_name=agent_name,
        )

    async def upload(self, events: Sequence[Mapping[str, Any]]) -> dict[str, Any]:
        validated = [_validate_event(event) for event in events]
        if not validated:
            return {
                "accepted": 0,
                "skipped_duplicates": 0,
                "task_ids": [],
                "workflow_ids": [],
                "rejected": [],
            }
        totals: dict[str, Any] = {
            "accepted": 0,
            "skipped_duplicates": 0,
            "task_ids": [],
            "workflow_ids": [],
            "rejected": [],
        }
        for start in range(0, len(validated), MAX_EVENTS_PER_UPLOAD):
            response = await self._send(validated[start : start + MAX_EVENTS_PER_UPLOAD])
            totals["accepted"] += response["accepted"]
            totals["skipped_duplicates"] += response["skipped_duplicates"]
            totals["task_ids"].extend(response["task_ids"])
            totals["workflow_ids"].extend(response["workflow_ids"])
            totals["rejected"].extend(
                {**entry, "entry_index": entry["entry_index"] + start}
                for entry in response["rejected"]
            )
        totals["task_ids"] = list(dict.fromkeys(totals["task_ids"]))
        totals["workflow_ids"] = list(dict.fromkeys(totals["workflow_ids"]))
        return totals

    async def _send(self, events: list[dict[str, Any]]) -> dict[str, Any]:
        headers = {"X-AgentGuard-Key": self._api_key}
        for attempt in range(self._max_retries + 1):
            try:
                response = await self._http.post(self._path, headers=headers, json={"events": events})
            except httpx.TransportError as error:
                if attempt == self._max_retries:
                    raise AgentGuardAPIError(0, "Could not reach the AgentGuard API.") from error
                await asyncio.sleep(_retry_delay(attempt))
                continue
            if (
                attempt < self._max_retries
                and (response.status_code == 429 or response.status_code >= 500)
            ):
                await asyncio.sleep(_retry_delay(attempt, response.headers.get("Retry-After")))
                continue
            if not response.is_success:
                raise AgentGuardAPIError(
                    response.status_code,
                    f"AgentGuard rejected the event batch (HTTP {response.status_code}).",
                )
            try:
                payload = response.json()
                if not isinstance(payload, dict) or not {
                    "accepted",
                    "skipped_duplicates",
                    "task_ids",
                    "workflow_ids",
                }.issubset(payload):
                    raise ValueError
                _validate_upload_response(payload)
                return payload
            except (ValueError, TypeError) as error:
                raise AgentGuardAPIError(
                    response.status_code,
                    "AgentGuard returned an invalid upload response.",
                ) from error
        raise AgentGuardAPIError(503, "AgentGuard could not accept the event batch.")

    async def aclose(self) -> None:
        if self._owns_http:
            await self._http.aclose()

    async def __aenter__(self) -> Self:
        return self

    async def __aexit__(self, *_: object) -> None:
        await self.aclose()


class AsyncAgentGuardTask(AgentGuardTask):
    def __init__(
        self,
        client: AsyncAgentGuardClient,
        *,
        workflow: str,
        task_ref: str,
        task_name: str | None,
        agent_name: str | None,
    ) -> None:
        super().__init__(
            client,
            workflow=workflow,
            task_ref=task_ref,
            task_name=task_name,
            agent_name=agent_name,
        )
        self._async_client = client

    async def flush(self) -> dict[str, Any]:
        if not self._events:
            return {
                "accepted": 0,
                "skipped_duplicates": 0,
                "task_ids": [],
                "workflow_ids": [],
                "rejected": [],
            }
        result = await self._async_client.upload(self._events)
        self._events.clear()
        return result

    def child(self, agent_name: str, *, task_name: str | None = None) -> AsyncAgentGuardTask:
        return AsyncAgentGuardTask(
            self._async_client,
            workflow=self.workflow,
            task_ref=self.task_ref,
            task_name=task_name or self.task_name,
            agent_name=agent_name,
        )

    async def __aenter__(self) -> Self:
        return self

    async def __aexit__(
        self,
        exc_type: object,
        exc: BaseException | None,
        _traceback: object,
    ) -> bool:
        try:
            await self.flush()
        except Exception as tracking_error:
            if exc is None:
                raise
            exc.add_note(f"AgentGuard event delivery also failed: {tracking_error}")
        return False


def _retry_delay(attempt: int, retry_after: str | None = None) -> float:
    if retry_after:
        try:
            return min(max(float(retry_after), 0), 10)
        except ValueError:
            pass
    return min((0.25 * (2**attempt)) + random.uniform(0, 0.1), 5)


def _validate_upload_response(payload: dict[str, Any]) -> None:
    rejected = payload.get("rejected", [])
    if (
        isinstance(payload["accepted"], bool)
        or not isinstance(payload["accepted"], int)
        or isinstance(payload["skipped_duplicates"], bool)
        or not isinstance(payload["skipped_duplicates"], int)
        or not isinstance(payload["task_ids"], list)
        or not all(isinstance(item, str) for item in payload["task_ids"])
        or not isinstance(payload["workflow_ids"], list)
        or not all(isinstance(item, str) for item in payload["workflow_ids"])
        or not isinstance(rejected, list)
        or not all(
            isinstance(entry, dict)
            and isinstance(entry.get("entry_index"), int)
            and not isinstance(entry.get("entry_index"), bool)
            and entry["entry_index"] >= 0
            and all(
                isinstance(entry.get(field), str)
                for field in ("error_code", "message", "fingerprint", "quarantine_id")
            )
            for entry in rejected
        )
    ):
        raise ValueError("Invalid AgentGuard upload response structure.")
    payload["rejected"] = rejected

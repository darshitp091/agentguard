"""Ingestion service: normalizes and stores raw events, then triggers attribution.

Implements `specs/backend.md` (`ingestion.py`) and the hashing requirements of
`specs/hashing.md`:
1. Log deduplication — each event is hashed (SHA-256 of its canonical JSON) and
   duplicate re-uploads are skipped via the unique
   `(workspace_id, normalized_hash)` constraint on `log_entries`.
2. Idempotency keys — `POST /ingest/event` accepts an `Idempotency-Key` header;
   the key is hashed (never stored raw) and a retried request with the same key
   and same payload hash is treated as a duplicate instead of double-counting.
3. Webhook signature verification is billing's concern (`services/billing.py`).
"""

from __future__ import annotations

import asyncio
import hashlib
import json
from collections.abc import AsyncIterator
from contextlib import AsyncExitStack, asynccontextmanager
from datetime import UTC, datetime
from decimal import Decimal
from threading import Lock
from typing import Any
from uuid import UUID
from weakref import WeakValueDictionary

from pydantic import ValidationError
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.private_access import WorkspaceAccess
from app.models import IngestQuarantine, LogEntry, Task, Workflow
from app.schemas.ingest import (
    IngestEvent,
    IngestEventResponse,
    IngestQuarantineItem,
    IngestQuarantineResponse,
    IngestRejectedEntry,
    IngestUploadResponse,
)
from app.services.attribution import AttributionEvent, compute_task_metrics


class TaskWorkflowConflict(Exception):
    """Raised when a previously seen task reference is reused by another workflow."""


_task_locks_guard = Lock()
_task_ref_locks: WeakValueDictionary[tuple[UUID, str], asyncio.Lock] = (
    WeakValueDictionary()
)


@asynccontextmanager
async def _lock_task_ref(
    session: AsyncSession,
    workspace_id: UUID,
    task_ref: str,
) -> AsyncIterator[None]:
    """Serialize task aggregation in-process and across PostgreSQL workers."""
    lock_key = (workspace_id, task_ref)
    with _task_locks_guard:
        lock = _task_ref_locks.get(lock_key)
        if lock is None:
            lock = asyncio.Lock()
            _task_ref_locks[lock_key] = lock

    await lock.acquire()
    try:
        if session.get_bind().dialect.name == "postgresql":
            digest = hashlib.sha256(
                workspace_id.bytes + b"\0" + task_ref.encode("utf-8")
            ).digest()
            advisory_key = int.from_bytes(digest[:8], byteorder="big", signed=True)
            await session.execute(select(func.pg_advisory_xact_lock(advisory_key)))
        yield
    finally:
        lock.release()


def _canonical_json(data: dict[str, Any]) -> str:
    return json.dumps(data, sort_keys=True, separators=(",", ":"), ensure_ascii=False)


def _sha256(text: str) -> str:
    return hashlib.sha256(text.encode("utf-8")).hexdigest()


def event_payload_hash(event: IngestEvent, idempotency_key: str | None) -> str:
    """SHA-256 of the canonical event payload; the hashed idempotency key is part
    of the content so a retried identical request maps to the same hash."""
    data = event.model_dump(mode="json")
    if idempotency_key:
        data["idempotency_key_hash"] = _sha256(idempotency_key)
    return _sha256(_canonical_json(data))


def event_to_attribution_event(event: IngestEvent) -> AttributionEvent:
    return AttributionEvent(
        event_type=event.event,
        model=event.model,
        input_tokens=event.input_tokens,
        output_tokens=event.output_tokens,
        explicit_cost=(
            Decimal(str(event.cost)).quantize(Decimal("0.000000001"))
            if event.cost is not None
            else None
        ),
        occurred_at=event.occurred_at,
    )


def _log_entry_columns(event: IngestEvent) -> dict[str, Any]:
    occurred_at = event.occurred_at or datetime.now(UTC)
    return {
        "source": "api",
        "event_type": event.event,
        "task_ref": event.task_ref,
        "occurred_at": occurred_at,
        "payload": event.model_dump(mode="json"),
    }


async def get_or_create_workflow(
    session: AsyncSession,
    workspace_id: UUID,
    name: str,
) -> Workflow:
    workflow = await session.scalar(
        select(Workflow).where(
            Workflow.workspace_id == workspace_id,
            Workflow.name == name,
        )
    )
    if workflow is None:
        workflow = Workflow(workspace_id=workspace_id, name=name)
        session.add(workflow)
        await session.flush()
    return workflow


async def _get_or_create_task(
    session: AsyncSession,
    workspace_id: UUID,
    workflow_id: UUID,
    task_ref: str,
    task_name: str | None,
) -> Task:
    task = await session.scalar(
        select(Task).where(
            Task.workspace_id == workspace_id,
            Task.external_ref == task_ref,
        )
    )
    if task is None:
        task = Task(
            workspace_id=workspace_id,
            workflow_id=workflow_id,
            external_ref=task_ref,
            name=task_name or task_ref,
        )
        session.add(task)
        await session.flush()
    else:
        if task.workflow_id != workflow_id:
            raise TaskWorkflowConflict
        if task_name:
            task.name = task_name
    return task


async def load_task_events(
    session: AsyncSession,
    workspace_id: UUID,
    task_refs: set[str],
) -> dict[tuple[str, str], list[IngestEvent]]:
    if not task_refs:
        return {}
    entries = await session.scalars(
        select(LogEntry)
        .where(
            LogEntry.workspace_id == workspace_id,
            LogEntry.task_ref.in_(task_refs),
        )
        .order_by(LogEntry.occurred_at, LogEntry.created_at, LogEntry.id)
    )
    grouped: dict[tuple[str, str], list[IngestEvent]] = {}
    for entry in entries:
        payload = dict(entry.payload)
        occurred_at = entry.occurred_at or entry.created_at
        if occurred_at.tzinfo is None:
            occurred_at = occurred_at.replace(tzinfo=UTC)
        payload["occurred_at"] = occurred_at.isoformat()
        event = IngestEvent.model_validate(payload)
        grouped.setdefault((entry.task_ref or "", event.workflow), []).append(event)
    return grouped


async def rebuild_task(
    session: AsyncSession,
    workspace_id: UUID,
    workflow_id: UUID,
    task_ref: str,
    task_name: str | None,
    events: list[IngestEvent],
) -> Task:
    """Recompute one task's metrics from its ingested events and upsert the row.

    All queries are filtered by `workspace_id` — the tenant-scoping rule of
    `specs/security.md`; there is no cross-tenant path here by construction.
    """
    task = await _get_or_create_task(session, workspace_id, workflow_id, task_ref, task_name)
    metrics = compute_task_metrics([event_to_attribution_event(event) for event in events])
    task.total_cost = metrics.total_cost.quantize(Decimal("0.000000001"))
    task.unpriced_event_count = metrics.unpriced_event_count
    task.input_tokens = metrics.input_tokens
    task.output_tokens = metrics.output_tokens
    task.retry_count = metrics.retry_count
    task.model_switch_count = metrics.model_switch_count
    task.started_at = metrics.started_at
    task.completed_at = metrics.completed_at
    if metrics.unpriced_event_count:
        task.status = "needs_pricing"
    else:
        task.status = "completed"
    await session.flush()
    return task


async def ingest_event(
    session: AsyncSession,
    access: WorkspaceAccess,
    event: IngestEvent,
    idempotency_key: str | None,
) -> IngestEventResponse:
    async with _lock_task_ref(session, access.workspace_id, event.task_ref):
        return await _ingest_event_locked(session, access, event, idempotency_key)


async def _ingest_event_locked(
    session: AsyncSession,
    access: WorkspaceAccess,
    event: IngestEvent,
    idempotency_key: str | None,
) -> IngestEventResponse:
    payload_hash = event_payload_hash(event, idempotency_key)

    existing = await session.scalar(
        select(LogEntry.id).where(
            LogEntry.workspace_id == access.workspace_id,
            LogEntry.normalized_hash == payload_hash,
        )
    )
    workflow = await get_or_create_workflow(session, access.workspace_id, event.workflow)
    if existing is not None:
        task_id = await session.scalar(
            select(Task.id).where(
                Task.workspace_id == access.workspace_id,
                Task.external_ref == event.task_ref,
            )
        )
        return IngestEventResponse(
            log_entry_id=existing,
            duplicate=True,
            task_id=task_id,
            workflow_id=workflow.id,
        )

    log_entry = LogEntry(
        workspace_id=access.workspace_id,
        normalized_hash=payload_hash,
        **_log_entry_columns(event),
    )
    session.add(log_entry)
    try:
        await session.flush()
        stored_events = await load_task_events(
            session,
            access.workspace_id,
            {event.task_ref},
        )
        task = await rebuild_task(
            session,
            access.workspace_id,
            workflow.id,
            event.task_ref,
            event.task_name,
            stored_events.get((event.task_ref, event.workflow), []),
        )
        await session.commit()
    except TaskWorkflowConflict:
        await session.rollback()
        raise
    except IntegrityError:
        await session.rollback()
        retry_id = await session.scalar(
            select(LogEntry.id).where(
                LogEntry.workspace_id == access.workspace_id,
                LogEntry.normalized_hash == payload_hash,
            )
        )
        if retry_id is None:
            raise
        retry_workflow_id = await session.scalar(
            select(Workflow.id).where(
                Workflow.workspace_id == access.workspace_id,
                Workflow.name == event.workflow,
            )
        )
        if retry_workflow_id is None:
            raise
        return IngestEventResponse(
            log_entry_id=retry_id,
            duplicate=True,
            task_id=await session.scalar(
                select(Task.id).where(
                    Task.workspace_id == access.workspace_id,
                    Task.external_ref == event.task_ref,
                )
            ),
            workflow_id=retry_workflow_id,
        )
    return IngestEventResponse(
        log_entry_id=log_entry.id,
        duplicate=False,
        task_id=task.id,
        workflow_id=workflow.id,
    )


async def ingest_upload(
    session: AsyncSession,
    workspace_id: UUID,
    raw_events: list[Any],
) -> IngestUploadResponse:
    batch_fingerprint = _sha256(_canonical_json({"events": raw_events}))
    valid_events: list[IngestEvent] = []
    rejected: list[IngestRejectedEntry] = []

    for entry_index, raw_event in enumerate(raw_events):
        try:
            valid_events.append(IngestEvent.model_validate(raw_event))
        except ValidationError as error:
            errors = error.errors(
                include_input=False,
                include_context=False,
                include_url=False,
            )
            error_code = str(errors[0]["type"])[:64]
            reason = "; ".join(
                f"{'.'.join(str(part) for part in item['loc'])}: {item['msg']}"
                for item in errors
            )[:500]
            entry_fingerprint = _sha256(_canonical_json({"entry": raw_event}))
            quarantine = await session.scalar(
                select(IngestQuarantine).where(
                    IngestQuarantine.workspace_id == workspace_id,
                    IngestQuarantine.batch_fingerprint == batch_fingerprint,
                    IngestQuarantine.entry_index == entry_index,
                )
            )
            if quarantine is None:
                quarantine = IngestQuarantine(
                    workspace_id=workspace_id,
                    batch_fingerprint=batch_fingerprint,
                    entry_index=entry_index,
                    entry_fingerprint=entry_fingerprint,
                    error_code=error_code,
                    reason=reason,
                )
                session.add(quarantine)
                await session.flush()
            rejected.append(
                IngestRejectedEntry(
                    entry_index=entry_index,
                    error_code=error_code,
                    message=reason,
                    fingerprint=entry_fingerprint,
                    quarantine_id=quarantine.id,
                )
            )

    if not valid_events:
        await session.commit()
        return IngestUploadResponse(
            accepted=0,
            skipped_duplicates=0,
            task_ids=[],
            workflow_ids=[],
            rejected=rejected,
        )

    async with AsyncExitStack() as lock_stack:
        for task_ref in sorted({event.task_ref for event in valid_events}):
            await lock_stack.enter_async_context(
                _lock_task_ref(session, workspace_id, task_ref)
            )
        response = await _ingest_upload_locked(session, workspace_id, valid_events)
    return response.model_copy(update={"rejected": rejected})


async def list_quarantined_entries(
    session: AsyncSession,
    workspace_id: UUID,
    limit: int,
) -> IngestQuarantineResponse:
    entries = await session.scalars(
        select(IngestQuarantine)
        .where(IngestQuarantine.workspace_id == workspace_id)
        .order_by(IngestQuarantine.created_at.desc(), IngestQuarantine.id)
        .limit(limit)
    )
    return IngestQuarantineResponse(
        entries=[
            IngestQuarantineItem(
                id=entry.id,
                entry_index=entry.entry_index,
                error_code=entry.error_code,
                reason=entry.reason,
                entry_fingerprint=entry.entry_fingerprint,
                created_at=entry.created_at,
            )
            for entry in entries
        ]
    )


async def _ingest_upload_locked(
    session: AsyncSession,
    workspace_id: UUID,
    events: list[IngestEvent],
) -> IngestUploadResponse:
    accepted = 0
    skipped = 0
    task_batches: dict[tuple[UUID, str], list[IngestEvent]] = {}
    workflows: dict[UUID, str] = {}

    for event in events:
        payload_hash = event_payload_hash(event, None)
        existing = await session.scalar(
            select(LogEntry.id).where(
                LogEntry.workspace_id == workspace_id,
                LogEntry.normalized_hash == payload_hash,
            )
        )
        if existing is not None:
            skipped += 1
            continue
        workflow = await get_or_create_workflow(session, workspace_id, event.workflow)
        workflows[workflow.id] = workflow.name
        log_entry = LogEntry(
            workspace_id=workspace_id,
            normalized_hash=payload_hash,
            **_log_entry_columns(event),
        )
        session.add(log_entry)
        accepted += 1
        task_batches.setdefault((workflow.id, event.task_ref), []).append(event)

    try:
        await session.flush()
        stored_events = await load_task_events(
            session,
            workspace_id,
            {task_ref for _, task_ref in task_batches},
        )
        task_ids: list[UUID] = []
        for (workflow_id, task_ref), batch in task_batches.items():
            task_name = next((event.task_name for event in batch if event.task_name), None)
            workflow_name = workflows[workflow_id]
            task = await rebuild_task(
                session,
                workspace_id,
                workflow_id,
                task_ref,
                task_name,
                stored_events.get((task_ref, workflow_name), []),
            )
            task_ids.append(task.id)
        await session.commit()
    except TaskWorkflowConflict:
        await session.rollback()
        raise
    except IntegrityError:
        # Rare concurrent duplicate; safest is to reject the batch so the client
        # can re-upload — partial attribution is worse than none.
        await session.rollback()
        raise

    return IngestUploadResponse(
        accepted=accepted,
        skipped_duplicates=skipped,
        task_ids=task_ids,
        workflow_ids=list(workflows),
    )


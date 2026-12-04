"""Scheduled recovery and cost-drift alert evaluation."""

from __future__ import annotations

import hashlib
from datetime import UTC, datetime, timedelta
from decimal import Decimal
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import Alert, LogEntry, Task, Workflow
from app.schemas.ingest import IngestEvent
from app.services import ingestion

BASELINE_DAYS = 7
MIN_BASELINE_TASKS = 3
DRIFT_MULTIPLIER = Decimal("1.5")
ALERT_AFTER_CONSECUTIVE_TASKS = 3
REBASE_DAYS = 7
type DriftTask = tuple[UUID, datetime, Decimal]


def _aware(value: datetime) -> datetime:
    return value.replace(tzinfo=UTC) if value.tzinfo is None else value


def _has_sustained_new_pattern(streak: list[DriftTask]) -> bool:
    active_days = {completed_at.date() for _, completed_at, _ in streak}
    return any(
        all(day + timedelta(days=offset) in active_days for offset in range(REBASE_DAYS))
        for day in active_days
    )


async def reconcile_orphaned_events(session: AsyncSession) -> int:
    """Rebuild tasks for persisted log groups that have no corresponding task."""
    task_exists = (
        select(Task.id)
        .where(
            Task.workspace_id == LogEntry.workspace_id,
            Task.external_ref == LogEntry.task_ref,
        )
        .exists()
    )
    entries = await session.scalars(
        select(LogEntry)
        .where(LogEntry.task_ref.is_not(None), ~task_exists)
        .order_by(LogEntry.created_at, LogEntry.id)
        .limit(500)
    )
    groups: dict[tuple[UUID, str, str], list[IngestEvent]] = {}
    for entry in entries:
        event = IngestEvent.model_validate(entry.payload)
        key = (entry.workspace_id, event.task_ref, event.workflow)
        groups.setdefault(key, []).append(event)

    rebuilt = 0
    for (workspace_id, task_ref, workflow_name), group_events in groups.items():
        workflow = await ingestion.get_or_create_workflow(
            session,
            workspace_id,
            workflow_name,
        )
        stored_events = await ingestion.load_task_events(
            session,
            workspace_id,
            {task_ref},
        )
        task = await ingestion.rebuild_task(
            session,
            workspace_id,
            workflow.id,
            task_ref,
            next(
                (
                    event.task_name
                    for event in group_events
                    if event.task_name
                ),
                None,
            ),
            stored_events.get((task_ref, workflow_name), []),
        )
        if task.id is not None:
            rebuilt += 1

    await session.commit()
    return rebuilt


async def evaluate_cost_drift(session: AsyncSession, now: datetime | None = None) -> int:
    """Create one idempotent alert for a sustained increase over a seven-day baseline."""
    current_time = now or datetime.now(UTC)
    workflows = await session.scalars(select(Workflow).order_by(Workflow.id))
    created = 0

    for workflow in workflows:
        tasks = await session.scalars(
            select(Task)
            .where(
                Task.workspace_id == workflow.workspace_id,
                Task.workflow_id == workflow.id,
                Task.status == "completed",
                Task.unpriced_event_count == 0,
                Task.completed_at.is_not(None),
                Task.completed_at >= current_time - timedelta(days=30),
                Task.total_cost > 0,
            )
            .order_by(Task.completed_at, Task.id)
        )
        normal_history: list[DriftTask] = []
        streak: list[DriftTask] = []
        streak_baseline: Decimal | None = None

        for task in tasks:
            if task.completed_at is None:
                continue
            completed_at = _aware(task.completed_at)
            drift_task = (task.id, completed_at, task.total_cost)

            baseline_cutoff = completed_at - timedelta(days=BASELINE_DAYS)
            baseline_values = [
                cost
                for _, timestamp, cost in normal_history
                if baseline_cutoff <= timestamp < completed_at
            ]

            if streak_baseline is None:
                if len(baseline_values) < MIN_BASELINE_TASKS:
                    streak = []
                    normal_history.append(drift_task)
                    continue
                streak_baseline = sum(baseline_values, Decimal(0)) / len(baseline_values)

            if drift_task[2] > streak_baseline * DRIFT_MULTIPLIER:
                streak.append(drift_task)
                if _has_sustained_new_pattern(streak):
                    normal_history.extend(streak)
                    streak = []
                    streak_baseline = None
                continue

            streak = []
            streak_baseline = None
            normal_history.append(drift_task)

        if len(streak) < ALERT_AFTER_CONSECUTIVE_TASKS or streak_baseline is None:
            continue

        fingerprint = hashlib.sha256(
            f"{workflow.id}:{streak[0][0]}".encode()
        ).hexdigest()
        existing_alert = await session.scalar(
            select(Alert.id).where(Alert.source_fingerprint == fingerprint)
        )
        if existing_alert is not None:
            continue

        latest_cost = streak[-1][2]
        increase_percent = (
            (latest_cost - streak_baseline) / streak_baseline * Decimal(100)
        ).quantize(Decimal("0.1"))
        session.add(
            Alert(
                workspace_id=workflow.workspace_id,
                workflow_id=workflow.id,
                severity="warning",
                title="Workflow cost is trending higher",
                description=(
                    f"{len(streak)} consecutive fully priced tasks exceeded the "
                    f"seven-day baseline of {streak_baseline:.6f} by more than 50%. "
                    f"The latest task cost {latest_cost:.6f}, "
                    f"{increase_percent}% above that baseline."
                ),
                source_fingerprint=fingerprint,
            )
        )
        created += 1

    await session.commit()
    return created

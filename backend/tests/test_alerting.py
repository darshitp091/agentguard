from datetime import UTC, datetime, timedelta
from decimal import Decimal
from uuid import uuid4

import pytest
from sqlalchemy import select

from app import worker
from app.core.config import Settings
from app.models import Alert, JobRun, LogEntry, Task, Workflow, Workspace
from app.schemas.ingest import IngestEvent
from app.services.alerting import (
    _has_sustained_new_pattern,
    evaluate_cost_drift,
    reconcile_orphaned_events,
)


@pytest.mark.asyncio
async def test_cost_drift_alert_requires_three_tasks_and_is_idempotent(api_client) -> None:
    _, session_factory = api_client
    now = datetime.now(UTC)
    async with session_factory() as session:
        workspace = Workspace(slug="drift-space", name="Drift Space")
        session.add(workspace)
        await session.flush()
        workflow = Workflow(workspace_id=workspace.id, name="Support workflow")
        session.add(workflow)
        await session.flush()

        costs = [
            (now - timedelta(days=6), Decimal(10)),
            (now - timedelta(days=5), Decimal(10)),
            (now - timedelta(days=4), Decimal(10)),
            (now - timedelta(days=2), Decimal(16)),
            (now - timedelta(days=1), Decimal(16)),
            (now, Decimal(16)),
        ]
        session.add_all(
            [
                Task(
                    workspace_id=workspace.id,
                    workflow_id=workflow.id,
                    name=f"Task {index}",
                    status="completed",
                    total_cost=cost,
                    unpriced_event_count=0,
                    completed_at=completed_at,
                )
                for index, (completed_at, cost) in enumerate(costs)
            ]
        )
        await session.commit()

        created_count = await evaluate_cost_drift(session, now)
        repeated_count = await evaluate_cost_drift(session, now)
        alerts = list(await session.scalars(select(Alert)))

    assert created_count == 1
    assert repeated_count == 0
    assert len(alerts) == 1
    assert alerts[0].workspace_id == workspace.id
    assert alerts[0].workflow_id == workflow.id
    assert alerts[0].source_fingerprint is not None
    assert "seven-day baseline of 10.000000" in alerts[0].description


@pytest.mark.asyncio
async def test_cost_drift_alert_ignores_unpriced_tasks(api_client) -> None:
    _, session_factory = api_client
    now = datetime.now(UTC)
    async with session_factory() as session:
        workspace = Workspace(slug="unpriced-drift", name="Unpriced Drift")
        session.add(workspace)
        await session.flush()
        workflow = Workflow(workspace_id=workspace.id, name="Unpriced workflow")
        session.add(workflow)
        await session.flush()
        session.add_all(
            [
                Task(
                    workspace_id=workspace.id,
                    workflow_id=workflow.id,
                    name=f"Task {index}",
                    status="completed" if index < 3 else "needs_pricing",
                    total_cost=Decimal("10" if index < 3 else "20"),
                    unpriced_event_count=0 if index < 3 else 1,
                    completed_at=now - timedelta(days=6 - index),
                )
                for index in range(6)
            ]
        )
        await session.commit()

        created_count = await evaluate_cost_drift(session, now)
        alerts = list(await session.scalars(select(Alert)))

    assert created_count == 0
    assert alerts == []


def test_rebaseline_requires_seven_consecutive_days() -> None:
    start = datetime(2026, 1, 1, tzinfo=UTC)
    consecutive = [
        (uuid4(), start + timedelta(days=offset), Decimal(20))
        for offset in range(7)
    ]
    intermittent = [
        (uuid4(), start + timedelta(days=offset * 2), Decimal(20))
        for offset in range(7)
    ]

    assert _has_sustained_new_pattern(consecutive)
    assert not _has_sustained_new_pattern(intermittent)


@pytest.mark.asyncio
async def test_ingestion_recovery_rebuilds_orphaned_task_from_persisted_event(api_client) -> None:
    _, session_factory = api_client
    now = datetime.now(UTC)
    event = IngestEvent(
        event="llm_call",
        task_ref="orphaned-task",
        workflow="orphaned-workflow",
        cost=0.25,
        occurred_at=now,
    )
    async with session_factory() as session:
        workspace = Workspace(slug="recovery-space", name="Recovery Space")
        session.add(workspace)
        await session.flush()
        session.add(
            LogEntry(
                workspace_id=workspace.id,
                source="api",
                event_type=event.event,
                task_ref=event.task_ref,
                occurred_at=now,
                normalized_hash="a" * 64,
                payload=event.model_dump(mode="json"),
            )
        )
        await session.commit()

        rebuilt_count = await reconcile_orphaned_events(session)
        repeat_count = await reconcile_orphaned_events(session)
        task = await session.scalar(
            select(Task).where(
                Task.workspace_id == workspace.id,
                Task.external_ref == event.task_ref,
            )
        )

    assert rebuilt_count == 1
    assert repeat_count == 0
    assert task is not None
    assert task.total_cost == Decimal("0.250000000")
    assert task.status == "completed"


@pytest.mark.asyncio
async def test_worker_records_successful_job_run(api_client, monkeypatch) -> None:
    _, session_factory = api_client
    monkeypatch.setattr(
        worker,
        "get_settings",
        lambda: Settings(database_url="sqlite+aiosqlite:///:memory:"),
    )
    monkeypatch.setattr(worker, "_create_session_factory", lambda _database_url: session_factory)

    async def action(_session) -> int:
        return 2

    await worker.run_job("alerting", action)

    async with session_factory() as session:
        job_run = await session.scalar(select(JobRun).where(JobRun.job_name == "alerting"))
    assert job_run is not None
    assert job_run.status == "succeeded"
    assert job_run.error_message is None


@pytest.mark.asyncio
async def test_worker_retries_three_times_and_persists_failure(api_client, monkeypatch) -> None:
    _, session_factory = api_client
    monkeypatch.setattr(
        worker,
        "get_settings",
        lambda: Settings(database_url="sqlite+aiosqlite:///:memory:"),
    )
    monkeypatch.setattr(worker, "_create_session_factory", lambda _database_url: session_factory)

    async def no_wait(_seconds: int) -> None:
        return None

    monkeypatch.setattr(worker.asyncio, "sleep", no_wait)
    attempts = 0

    async def action(_session) -> int:
        nonlocal attempts
        attempts += 1
        raise RuntimeError("sensitive exception details should not be persisted")

    with pytest.raises(RuntimeError):
        await worker.run_job("ingestion", action)

    async with session_factory() as session:
        job_run = await session.scalar(select(JobRun).where(JobRun.job_name == "ingestion"))
    assert attempts == 3
    assert job_run is not None
    assert job_run.status == "failed"
    assert job_run.error_message == "Failed after 3 attempts (RuntimeError)"

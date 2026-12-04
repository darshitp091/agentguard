import asyncio
from decimal import Decimal
from uuid import UUID

import pytest
from conftest import add_workspace
from sqlalchemy import select

from app.schemas.ingest import IngestEvent
from app.services.ingestion import event_payload_hash

def make_event(
    task_ref: str = "task-1",
    workflow: str = "support-triage",
    event: str = "llm_call",
    model: str | None = "gpt-4o",
    input_tokens: int = 1000,
    output_tokens: int = 500,
    cost: float | None = None,
    occurred_at: str | None = "2026-11-29T10:00:00Z",
    task_name: str | None = None,
) -> IngestEvent:
    return IngestEvent(
        event=event,
        task_ref=task_ref,
        workflow=workflow,
        task_name=task_name,
        model=model,
        input_tokens=input_tokens,
        output_tokens=output_tokens,
        cost=cost,
        occurred_at=occurred_at,
    )


async def test_ingest_event_creates_workflow_task_and_log(authorized_api_client):
    client, session_factory = authorized_api_client
    workspace, _ = await add_workspace(session_factory, "ingest-basic")

    body = make_event(
        task_name="Refund lookup",
        input_tokens=2_000_000,
        output_tokens=1_000_000,
    ).model_dump(mode="json")
    response = await client.post(f"/api/v1/w/{workspace.slug}/ingest/event", json=body)
    assert response.status_code == 200, response.text
    data = response.json()
    assert data["duplicate"] is False
    assert data["task_id"] is not None

    from app.models import LogEntry, Task

    async with session_factory() as session:
        task = await session.get(Task, UUID(data["task_id"]))
        assert task is not None
        assert task.total_cost == Decimal("0E-9")
        assert task.unpriced_event_count == 1
        assert task.input_tokens == 2_000_000
        assert task.output_tokens == 1_000_000
        assert task.retry_count == 0
        assert task.model_switch_count == 0
        assert task.status == "needs_pricing"

        entries = (
            await session.scalars(
                select(LogEntry).where(LogEntry.workspace_id == workspace.id)
            )
        ).all()
        assert len(entries) == 1
        assert entries[0].task_ref == "task-1"


async def test_ingested_data_never_crosses_workspace_boundary(authorized_api_client):
    """Data ingested into workspace A must never be returned by queries scoped to
    workspace B (`specs/security.md` testing requirement)."""
    client, session_factory = authorized_api_client
    workspace_a, _ = await add_workspace(session_factory, "alpha")
    workspace_b, _ = await add_workspace(session_factory, "beta")

    body = make_event().model_dump(mode="json")
    stored = await client.post(f"/api/v1/w/{workspace_a.slug}/ingest/event", json=body)
    assert stored.status_code == 200, stored.text
    task_id = UUID(stored.json()["task_id"])

    beta_workflows = await client.get(f"/api/v1/w/{workspace_b.slug}/workflows")
    assert beta_workflows.status_code == 200
    assert [wf["name"] for wf in beta_workflows.json()] == []

    cross_task = await client.get(f"/api/v1/w/{workspace_b.slug}/tasks/{task_id}")
    assert cross_task.status_code == 404

    from app.services import workflows as workflow_service

    async with session_factory() as session:
        fetched = await workflow_service.get_task(session, workspace_b.id, task_id)
        assert fetched is None


async def test_replayed_event_is_treated_as_duplicate(authorized_api_client):
    client, session_factory = authorized_api_client
    workspace, _ = await add_workspace(session_factory, "ingest-dedupe")

    body = make_event(cost=1.25).model_dump(mode="json")
    first = await client.post(f"/api/v1/w/{workspace.slug}/ingest/event", json=body)
    assert first.status_code == 200
    second = await client.post(f"/api/v1/w/{workspace.slug}/ingest/event", json=body)
    assert second.status_code == 200
    assert second.json()["duplicate"] is True

    from app.models import LogEntry

    async with session_factory() as session:
        entry_ids = (
            await session.scalars(
                select(LogEntry.id).where(LogEntry.workspace_id == workspace.id)
            )
        ).all()
        assert len(entry_ids) == 1


async def test_concurrent_event_and_upload_ingestion_preserve_task_metrics(
    authorized_api_client,
):
    client, session_factory = authorized_api_client
    workspace, _ = await add_workspace(session_factory, "ingest-concurrent")
    task_ref = "concurrent-task"
    event_path = f"/api/v1/w/{workspace.slug}/ingest/event"
    upload_path = f"/api/v1/w/{workspace.slug}/ingest/upload"
    single_event = make_event(
        task_ref=task_ref,
        input_tokens=1_000,
        output_tokens=500,
        cost=1.25,
        occurred_at="2026-11-29T10:00:00Z",
    )
    batch_event = make_event(
        task_ref=task_ref,
        event="tool_call",
        input_tokens=3_000,
        output_tokens=1_500,
        cost=2.5,
        occurred_at="2026-11-29T10:01:00Z",
    )

    single_response, upload_response = await asyncio.gather(
        client.post(event_path, json=single_event.model_dump(mode="json")),
        client.post(
            upload_path,
            json={"events": [batch_event.model_dump(mode="json")]},
        ),
    )
    assert single_response.status_code == 200, single_response.text
    assert upload_response.status_code == 200, upload_response.text
    single_data = single_response.json()
    upload_data = upload_response.json()
    assert single_data["task_id"] == upload_data["task_ids"][0]

    from app.models import Task

    async with session_factory() as session:
        task = await session.get(Task, UUID(single_data["task_id"]))
        assert task is not None
        assert task.total_cost == Decimal("3.750000000")
        assert task.input_tokens == 4_000
        assert task.output_tokens == 2_000


async def test_incremental_event_ingestion_rebuilds_task_from_full_history(authorized_api_client):
    client, session_factory = authorized_api_client
    workspace, _ = await add_workspace(session_factory, "ingest-incremental")
    base_path = f"/api/v1/w/{workspace.slug}/ingest/event"

    first = make_event(
        task_ref="task-incremental",
        cost=0.5,
        input_tokens=100,
        output_tokens=20,
        occurred_at="2026-11-29T10:00:00Z",
    )
    second = make_event(
        task_ref="task-incremental",
        event="retry",
        cost=0.25,
        input_tokens=10,
        output_tokens=5,
        occurred_at="2026-11-29T10:01:00Z",
    )
    first_response = await client.post(base_path, json=first.model_dump(mode="json"))
    second_response = await client.post(base_path, json=second.model_dump(mode="json"))

    assert first_response.status_code == 200
    assert second_response.status_code == 200
    assert first_response.json()["task_id"] == second_response.json()["task_id"]

    from app.models import Task

    async with session_factory() as session:
        task = await session.get(Task, UUID(first_response.json()["task_id"]))
        assert task is not None
        assert task.total_cost == Decimal("0.750000000")
        assert task.unpriced_event_count == 0
        assert task.status == "completed"
        assert task.input_tokens == 110
        assert task.output_tokens == 25
        assert task.retry_count == 1


async def test_task_reference_cannot_be_reused_for_another_workflow(authorized_api_client):
    client, session_factory = authorized_api_client
    workspace, _ = await add_workspace(session_factory, "ingest-workflow-conflict")
    path = f"/api/v1/w/{workspace.slug}/ingest/event"
    first = make_event(task_ref="shared-ref", workflow="workflow-one", cost=0.25)
    conflicting = make_event(task_ref="shared-ref", workflow="workflow-two", cost=0.5)

    assert (await client.post(path, json=first.model_dump(mode="json"))).status_code == 200
    response = await client.post(path, json=conflicting.model_dump(mode="json"))

    assert response.status_code == 409
    assert response.json()["detail"] == (
        "A task reference cannot be reused by a different workflow."
    )


async def test_upload_deduplicates_and_batches_attribution(authorized_api_client):
    client, session_factory = authorized_api_client
    workspace, _ = await add_workspace(session_factory, "ingest-upload")

    events = [
        make_event(task_ref="task-a", cost=0.5, occurred_at="2026-11-29T10:00:00Z"),
        make_event(
            task_ref="task-a",
            event="retry",
            cost=0.25,
            occurred_at="2026-11-29T10:05:00Z",
        ),
        make_event(task_ref="task-a", cost=0.5, occurred_at="2026-11-29T10:00:00Z"),
    ]
    response = await client.post(
        f"/api/v1/w/{workspace.slug}/ingest/upload",
        json={"events": [event.model_dump(mode="json") for event in events]},
    )
    assert response.status_code == 200, response.text
    data = response.json()
    assert data["accepted"] == 2
    assert data["skipped_duplicates"] == 1
    assert len(data["task_ids"]) == 1

    from app.models import Task

    async with session_factory() as session:
        task = await session.get(Task, UUID(data["task_ids"][0]))
        assert task is not None
        assert task.retry_count == 1
        assert task.total_cost == Decimal("0.750000000")
        assert task.status == "completed"


async def test_upload_quarantines_invalid_entries_without_storing_raw_payload(
    authorized_api_client,
):
    client, session_factory = authorized_api_client
    workspace, _ = await add_workspace(session_factory, "ingest-quarantine")
    other_workspace, _ = await add_workspace(session_factory, "ingest-quarantine-other")
    events = [
        make_event(task_ref="valid-event", cost=0.25).model_dump(mode="json"),
        {
            "event": "llm_call",
            "task_ref": "invalid-event",
            "workflow": "support-triage",
            "input_tokens": -1,
            "prompt": "must not be persisted or returned",
        },
    ]
    path = f"/api/v1/w/{workspace.slug}/ingest/upload"

    response = await client.post(path, json={"events": events})

    assert response.status_code == 200, response.text
    result = response.json()
    assert result["accepted"] == 1
    assert result["skipped_duplicates"] == 0
    assert len(result["rejected"]) == 1
    rejected = result["rejected"][0]
    assert rejected["entry_index"] == 1
    assert rejected["quarantine_id"]
    assert "must not be persisted or returned" not in response.text

    repeated = await client.post(path, json={"events": events})
    assert repeated.status_code == 200, repeated.text
    assert repeated.json()["rejected"][0]["quarantine_id"] == rejected["quarantine_id"]
    assert repeated.json()["skipped_duplicates"] == 1

    quarantine_response = await client.get(
        f"/api/v1/w/{workspace.slug}/ingest/quarantine"
    )
    assert quarantine_response.status_code == 200, quarantine_response.text
    quarantine_entries = quarantine_response.json()["entries"]
    assert len(quarantine_entries) == 1
    assert quarantine_entries[0]["id"] == rejected["quarantine_id"]
    assert quarantine_entries[0]["entry_fingerprint"] == rejected["fingerprint"]
    assert "must not be persisted or returned" not in quarantine_response.text
    other_workspace_response = await client.get(
        f"/api/v1/w/{other_workspace.slug}/ingest/quarantine"
    )
    assert other_workspace_response.status_code == 200
    assert other_workspace_response.json()["entries"] == []

    from app.models import IngestQuarantine

    async with session_factory() as session:
        rows = list(await session.scalars(select(IngestQuarantine)))
        assert len(rows) == 1
        assert "payload" not in IngestQuarantine.__table__.columns


async def test_workflow_totals_exclude_tasks_with_missing_event_costs(authorized_api_client):
    client, session_factory = authorized_api_client
    workspace, _ = await add_workspace(session_factory, "ingest-cost-quality")
    path = f"/api/v1/w/{workspace.slug}/ingest/event"

    complete = await client.post(
        path,
        json=make_event(task_ref="fully-costed", cost=1.25).model_dump(mode="json"),
    )
    incomplete = await client.post(
        path,
        json=make_event(
            task_ref="missing-cost",
            model=None,
            cost=None,
        ).model_dump(mode="json"),
    )
    assert complete.status_code == 200
    assert incomplete.status_code == 200
    assert incomplete.json()["task_id"] is not None

    workflow_id = complete.json()["workflow_id"]
    response = await client.get(
        f"/api/v1/w/{workspace.slug}/workflows/{workflow_id}"
    )
    assert response.status_code == 200
    data = response.json()
    assert data["task_count"] == 2
    assert data["costed_task_count"] == 1
    assert data["incomplete_task_count"] == 1
    assert Decimal(data["total_cost"]) == Decimal("1.250000000")
    assert len(data["cost_trend"]) == 1


def test_event_hash_is_sensitive_to_idempotency_key():
    """hashing.md #2: the same payload under different idempotency keys must not
    collide, and a retried request with the same key must map to the same hash."""
    event = make_event()
    assert event_payload_hash(event, "key-1") != event_payload_hash(event, "key-2")
    assert event_payload_hash(event, "key-1") == event_payload_hash(event, "key-1")
    assert event_payload_hash(event, None) != event_payload_hash(event, "key-1")


async def test_ingest_event_requires_timezone_for_occurred_at():
    with pytest.raises(ValueError, match="UTC offset"):
        make_event(occurred_at="2026-11-29T10:00:00")

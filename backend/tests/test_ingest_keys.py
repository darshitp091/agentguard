from uuid import UUID

import pytest
from conftest import add_workspace
from fastapi import Request
from sqlalchemy import select

from app import main
from app.core.private_access import WorkspaceAccess, require_workspace_owner
from app.models import Workspace, WorkspaceIngestKey


@pytest.mark.asyncio
async def test_workspace_ingest_key_is_one_time_scoped_and_revocable(api_client) -> None:
    client, session_factory = api_client
    workspace, _ = await add_workspace(session_factory, "ingest-key-owner")

    async def resolve_workspace_owner(request: Request) -> WorkspaceAccess:
        slug = request.path_params["workspace_slug"]
        async with session_factory() as session:
            row = await session.scalar(select(Workspace).where(Workspace.slug == slug))
            assert row is not None
            return WorkspaceAccess(row.id, row.slug, "owner")

    main.app.dependency_overrides[require_workspace_owner] = resolve_workspace_owner
    path = f"/api/v1/w/{workspace.slug}/ingest/keys"

    created = await client.post(path, json={"name": "production agent"})
    assert created.status_code == 201, created.text
    secret = created.json()["key"]
    key_id = created.json()["id"]
    assert secret.startswith("ag_live_")

    listed = await client.get(path)
    assert listed.status_code == 200
    assert len(listed.json()) == 1
    assert "key" not in listed.json()[0]

    async with session_factory() as session:
        stored_key = await session.get(WorkspaceIngestKey, UUID(key_id))
        assert stored_key is not None
        assert stored_key.key_hash != secret
        assert stored_key.key_prefix == secret[:16]
        assert stored_key.workspace_id == workspace.id

    event = {
        "event": "llm_call",
        "task_ref": "task-1",
        "workflow": "support-agent",
        "model": "gpt-4o",
        "input_tokens": 10,
        "output_tokens": 5,
    }
    headers = {"X-AgentGuard-Key": secret}
    accepted = await client.post(
        f"/api/v1/w/{workspace.slug}/ingest/event",
        json=event,
        headers=headers,
    )
    assert accepted.status_code == 200, accepted.text

    other_workspace, _ = await add_workspace(session_factory, "different-workspace")
    cross_workspace = await client.post(
        f"/api/v1/w/{other_workspace.slug}/ingest/event",
        json=event,
        headers=headers,
    )
    assert cross_workspace.status_code == 401

    revoked = await client.delete(f"{path}/{key_id}")
    assert revoked.status_code == 204
    rejected = await client.post(
        f"/api/v1/w/{workspace.slug}/ingest/event",
        json=event,
        headers=headers,
    )
    assert rejected.status_code == 401

    async with session_factory() as session:
        stored_key = await session.get(WorkspaceIngestKey, UUID(key_id))
        assert stored_key is not None
        assert stored_key.revoked_at is not None

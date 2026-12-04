from datetime import UTC, datetime, timedelta
from uuid import uuid4

import pytest
from sqlalchemy import select

from app import main
from app.core.auth import AuthenticatedUser, require_authenticated_user
from app.core.config import Settings
from app.models import (
    JobRun,
    Task,
    User,
    Workflow,
    Workspace,
    WorkspaceInvitation,
    WorkspaceMembership,
)


@pytest.mark.asyncio
@pytest.mark.parametrize(
    ("method", "path"),
    [
        ("GET", "/api/v1/w/acme/workflows"),
        ("GET", "/api/v1/w/acme/alerts"),
        ("GET", "/api/v1/w/acme/billing"),
    ],
)
async def test_private_api_fails_closed_without_auth_provider(api_client, method, path) -> None:
    client, _ = api_client
    response = await client.request(method, path)
    assert response.status_code == 503
    assert response.json()["detail"] == (
        "Private workspace APIs are disabled until an authentication provider is configured."
    )


@pytest.mark.asyncio
async def test_health_fails_until_monitored_jobs_have_recent_success(api_client) -> None:
    client, _ = api_client

    response = await client.get("/health")

    assert response.status_code == 503
    assert response.json() == {
        "status": "unhealthy",
        "checks": {
            "database": {"status": "ok", "detail": "Database query succeeded"},
            "ingestion": {"status": "failed", "detail": "Job has never run"},
            "alerting": {"status": "failed", "detail": "Job has never run"},
        },
    }


@pytest.mark.asyncio
async def test_liveness_probe_does_not_depend_on_database_or_worker_jobs(api_client) -> None:
    client, _ = api_client

    response = await client.get("/health/live")

    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


@pytest.mark.asyncio
async def test_health_requires_successful_job_runs_within_the_configured_window(api_client) -> None:
    client, session_factory = api_client
    async with session_factory() as session:
        ingestion_run = JobRun(job_name="ingestion", status="succeeded")
        session.add_all(
            [
                ingestion_run,
                JobRun(job_name="alerting", status="succeeded"),
            ]
        )
        await session.commit()

    healthy_response = await client.get("/health")
    assert healthy_response.status_code == 200
    assert healthy_response.json()["status"] == "ok"

    async with session_factory() as session:
        ingestion_run = await session.get(JobRun, ingestion_run.id)
        assert ingestion_run is not None
        ingestion_run.finished_at = datetime.now(UTC) - timedelta(hours=1, seconds=1)
        await session.commit()

    stale_response = await client.get("/health")
    assert stale_response.status_code == 503
    assert stale_response.json()["checks"]["ingestion"] == {
        "status": "failed",
        "detail": "Last successful run is stale",
    }


@pytest.mark.asyncio
async def test_workspace_access_resolves_membership_and_hides_unknown_workspace(api_client) -> None:
    client, session_factory = api_client
    auth_user_id = uuid4()
    async with session_factory() as session:
        workspace = Workspace(slug="member-space", name="Member Space")
        user = User(supabase_user_id=str(auth_user_id))
        session.add_all([workspace, user])
        await session.flush()
        session.add(
            WorkspaceMembership(
                workspace_id=workspace.id,
                user_id=user.id,
                role="owner",
                verified_at=datetime.now(UTC),
            )
        )
        await session.commit()

    active_user_id = auth_user_id

    async def resolve_authenticated_user() -> AuthenticatedUser:
        return AuthenticatedUser(auth_user_id=active_user_id, email="owner@example.test")

    main.app.dependency_overrides[require_authenticated_user] = resolve_authenticated_user

    member_response = await client.get("/api/v1/w/member-space/settings/workspace")
    assert member_response.status_code == 200
    assert member_response.json()["id"] == str(workspace.id)
    assert member_response.json()["slug"] == "member-space"
    assert member_response.json()["can_manage"] is True

    active_user_id = uuid4()
    non_member_response = await client.get("/api/v1/w/member-space/settings/workspace")
    unknown_workspace_response = await client.get("/api/v1/w/unknown-space/settings/workspace")

    assert non_member_response.status_code == 403
    assert unknown_workspace_response.status_code == 403
    assert non_member_response.json() == unknown_workspace_response.json() == {
        "detail": "Workspace not found or access is not available."
    }


@pytest.mark.asyncio
async def test_cors_allows_browser_workspace_settings_updates(api_client) -> None:
    client, _ = api_client
    cors_middleware = next(
        middleware for middleware in main.app.user_middleware if middleware.cls.__name__ == "CORSMiddleware"
    )
    allowed_origin = cors_middleware.kwargs["allow_origins"][0]

    response = await client.options(
        "/api/v1/w/example/settings/workspace",
        headers={
            "Origin": allowed_origin,
            "Access-Control-Request-Method": "PUT",
            "Access-Control-Request-Headers": "authorization,content-type",
        },
    )

    assert response.status_code == 200
    assert "PUT" in response.headers["access-control-allow-methods"]


@pytest.mark.asyncio
async def test_workspace_member_cannot_update_settings(api_client) -> None:
    client, session_factory = api_client
    auth_user_id = uuid4()
    async with session_factory() as session:
        workspace = Workspace(slug="member-edit", name="Member Edit")
        user = User(supabase_user_id=str(auth_user_id), email="member@example.test")
        session.add_all([workspace, user])
        await session.flush()
        session.add(
            WorkspaceMembership(
                workspace_id=workspace.id,
                user_id=user.id,
                role="member",
                verified_at=datetime.now(UTC),
            )
        )
        session.add(
            WorkspaceInvitation(
                workspace_id=workspace.id,
                email="private-invite@example.test",
                role="member",
                token_hash="a" * 64,
                invited_by_user_id=user.id,
                expires_at=datetime.now(UTC) + timedelta(days=7),
            )
        )
        await session.commit()

    async def resolve_authenticated_user() -> AuthenticatedUser:
        return AuthenticatedUser(auth_user_id=auth_user_id, email="member@example.test")

    main.app.dependency_overrides[require_authenticated_user] = resolve_authenticated_user
    team_response = await client.get("/api/v1/w/member-edit/settings/team")
    read_response = await client.get("/api/v1/w/member-edit/settings/workspace")
    update_response = await client.put(
        "/api/v1/w/member-edit/settings/workspace",
        json={"name": "Changed", "timezone": "UTC", "currency": "USD"},
    )

    assert team_response.status_code == 200
    assert team_response.json()["invitations"] == []
    assert read_response.status_code == 200
    assert read_response.json()["can_manage"] is False
    assert update_response.status_code == 403


@pytest.mark.asyncio
async def test_workspace_currency_cannot_change_after_tasks_exist(api_client) -> None:
    client, session_factory = api_client
    auth_user_id = uuid4()
    async with session_factory() as session:
        workspace = Workspace(slug="currency-lock", name="Currency Lock")
        user = User(supabase_user_id=str(auth_user_id), email="owner@example.test")
        session.add_all([workspace, user])
        await session.flush()
        session.add(
            WorkspaceMembership(
                workspace_id=workspace.id,
                user_id=user.id,
                role="owner",
                verified_at=datetime.now(UTC),
            )
        )
        workflow = Workflow(workspace_id=workspace.id, name="Recorded workflow")
        session.add(workflow)
        await session.flush()
        session.add(
            Task(
                workspace_id=workspace.id,
                workflow_id=workflow.id,
                name="Recorded task",
            )
        )
        await session.commit()

    async def resolve_authenticated_user() -> AuthenticatedUser:
        return AuthenticatedUser(auth_user_id=auth_user_id, email="owner@example.test")

    main.app.dependency_overrides[require_authenticated_user] = resolve_authenticated_user
    response = await client.put(
        "/api/v1/w/currency-lock/settings/workspace",
        json={"name": "Currency Lock", "timezone": "UTC", "currency": "CAD"},
    )

    assert response.status_code == 409, response.text
    assert response.json()["detail"] == (
        "Workspace currency cannot change after task costs have been recorded."
    )


@pytest.mark.asyncio
async def test_workspace_owner_can_invite_verified_email_once(
    api_client,
    monkeypatch,
) -> None:
    from app.api import team as team_api
    from app.services import team as team_service

    client, session_factory = api_client
    owner_auth_id = uuid4()
    invitee_auth_id = uuid4()
    async with session_factory() as session:
        workspace = Workspace(slug="invite-space", name="Invite Space")
        owner = User(supabase_user_id=str(owner_auth_id), email="owner@example.test")
        session.add_all([workspace, owner])
        await session.flush()
        session.add(
            WorkspaceMembership(
                workspace_id=workspace.id,
                user_id=owner.id,
                role="owner",
                verified_at=datetime.now(UTC),
            )
        )
        await session.commit()

    active_identity = {
        "auth_user_id": owner_auth_id,
        "email": "owner@example.test",
    }

    async def resolve_authenticated_user() -> AuthenticatedUser:
        return AuthenticatedUser(**active_identity)

    main.app.dependency_overrides[require_authenticated_user] = resolve_authenticated_user
    monkeypatch.setattr(
        team_api,
        "get_settings",
        lambda: Settings(
            app_url="https://agentguard.example",
            smtp_host="smtp.example.test",
            alert_email_from="AgentGuard <alerts@example.test>",
        ),
    )
    delivered: dict[str, str] = {}

    async def capture_invitation(_settings, recipient, _workspace_name, token):
        delivered["recipient"] = recipient
        delivered["token"] = token

    monkeypatch.setattr(team_service, "send_workspace_invitation", capture_invitation)
    create_response = await client.post(
        "/api/v1/w/invite-space/settings/team/invitations",
        json={"email": "  teammate@example.test  ", "role": "member"},
    )
    assert create_response.status_code == 201
    assert create_response.json()["email"] == "teammate@example.test"
    assert "token" not in create_response.json()
    assert delivered["recipient"] == "teammate@example.test"

    active_identity.update(
        auth_user_id=invitee_auth_id,
        email="TEAMMATE@example.test",
    )
    accept_response = await client.post(
        "/api/v1/invitations/accept",
        json={"token": delivered["token"]},
    )
    assert accept_response.status_code == 200
    assert accept_response.json()["workspace_slug"] == "invite-space"
    assert accept_response.json()["role"] == "member"

    replay_response = await client.post(
        "/api/v1/invitations/accept",
        json={"token": delivered["token"]},
    )
    assert replay_response.status_code == 404

    async with session_factory() as session:
        membership = await session.scalar(
            select(WorkspaceMembership).where(
                WorkspaceMembership.workspace_id == workspace.id,
                WorkspaceMembership.user_id != owner.id,
                WorkspaceMembership.verified_at.is_not(None),
            )
        )
        assert membership is not None
        assert membership.role == "member"

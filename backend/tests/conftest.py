from collections.abc import AsyncIterator
from datetime import UTC, datetime
from uuid import UUID, uuid4

import pytest_asyncio
from fastapi import HTTPException, Request, status
from httpx import ASGITransport, AsyncClient
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

from app import main
from app.core import auth
from app.core.config import Settings
from app.core.private_access import (
    WorkspaceAccess,
    require_ingestion_access,
    require_workspace_access,
)
from app.db.base import Base
from app.db.session import get_db_session
from app.models import User, Workspace, WorkspaceMembership


@pytest_asyncio.fixture
async def api_client(
    monkeypatch,
) -> AsyncIterator[tuple[AsyncClient, async_sessionmaker[AsyncSession]]]:
    settings = Settings(
        database_url="sqlite+aiosqlite:///:memory:",
        supabase_url="",
        supabase_publishable_key="",
    )
    monkeypatch.setattr(main, "get_settings", lambda: settings)
    monkeypatch.setattr(auth, "get_settings", lambda: settings)

    engine = create_async_engine(settings.database_url)
    async with engine.begin() as connection:
        await connection.run_sync(Base.metadata.create_all)

    session_factory = async_sessionmaker(engine, expire_on_commit=False)

    async def override_session() -> AsyncIterator[AsyncSession]:
        async with session_factory() as session:
            yield session

    main.app.dependency_overrides[get_db_session] = override_session
    async with AsyncClient(
        transport=ASGITransport(app=main.app),
        base_url="http://test",
    ) as client:
        yield client, session_factory

    main.app.dependency_overrides.clear()
    await engine.dispose()


@pytest_asyncio.fixture
async def authorized_api_client(api_client):
    client, session_factory = api_client

    async def resolve_test_workspace_access(request: Request) -> WorkspaceAccess:
        slug = request.path_params.get("workspace_slug")
        if not isinstance(slug, str):
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND)

        async with session_factory() as session:
            workspace = await session.scalar(select(Workspace).where(Workspace.slug == slug))
            if workspace is None:
                raise HTTPException(status_code=status.HTTP_404_NOT_FOUND)
            membership = await session.scalar(
                select(WorkspaceMembership).where(
                    WorkspaceMembership.workspace_id == workspace.id,
                    WorkspaceMembership.verified_at.is_not(None),
                )
            )
            if membership is None:
                raise HTTPException(status_code=status.HTTP_403_FORBIDDEN)
            return WorkspaceAccess(
                workspace_id=workspace.id,
                workspace_slug=workspace.slug,
                role=membership.role,
            )

    main.app.dependency_overrides[require_ingestion_access] = resolve_test_workspace_access
    main.app.dependency_overrides[require_workspace_access] = resolve_test_workspace_access
    yield client, session_factory


async def add_workspace(
    session_factory: async_sessionmaker[AsyncSession],
    slug: str,
) -> tuple[Workspace, UUID]:
    async with session_factory() as session:
        workspace = Workspace(slug=slug, name=slug)
        user = User(supabase_user_id=f"test-user-{uuid4()}")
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
        await session.commit()
        return workspace, user.id

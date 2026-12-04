from uuid import UUID

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import Task, Workspace
from app.schemas.settings import WorkspaceSettingsUpdate


class WorkspaceCurrencyLockedError(Exception):
    """Workspace currency cannot change after cost records exist."""


async def get_workspace_settings(
    session: AsyncSession,
    workspace_id: UUID,
) -> Workspace | None:
    return await session.scalar(select(Workspace).where(Workspace.id == workspace_id))


async def update_workspace_settings(
    session: AsyncSession,
    workspace_id: UUID,
    settings_data: WorkspaceSettingsUpdate,
) -> Workspace | None:
    workspace = await get_workspace_settings(session, workspace_id)
    if workspace is None:
        return None

    if settings_data.currency != workspace.currency:
        has_tasks = await session.scalar(
            select(Task.id)
            .where(Task.workspace_id == workspace_id)
            .limit(1)
        )
        if has_tasks is not None:
            raise WorkspaceCurrencyLockedError

    workspace.name = settings_data.name
    workspace.timezone = settings_data.timezone
    workspace.currency = settings_data.currency
    await session.commit()
    await session.refresh(workspace)
    return workspace

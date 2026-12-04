from datetime import UTC, datetime

from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.auth import AuthenticatedUser
from app.models import User, Workspace, WorkspaceMembership
from app.schemas.workspaces import WorkspaceCreate, WorkspaceSummary


async def list_user_workspaces(
    session: AsyncSession,
    identity: AuthenticatedUser,
) -> list[WorkspaceSummary]:
    result = await session.execute(
        select(Workspace.id, Workspace.slug, Workspace.name, WorkspaceMembership.role)
        .join(WorkspaceMembership, WorkspaceMembership.workspace_id == Workspace.id)
        .join(User, User.id == WorkspaceMembership.user_id)
        .where(
            User.supabase_user_id == str(identity.auth_user_id),
            WorkspaceMembership.verified_at.is_not(None),
        )
        .order_by(Workspace.name)
    )
    return [WorkspaceSummary.model_validate(row._mapping) for row in result]


async def create_user_workspace(
    session: AsyncSession,
    identity: AuthenticatedUser,
    workspace_data: WorkspaceCreate,
) -> WorkspaceSummary:
    user = await session.scalar(
        select(User).where(User.supabase_user_id == str(identity.auth_user_id))
    )
    if user is None:
        user = User(
            supabase_user_id=str(identity.auth_user_id),
            email=identity.email.casefold() if identity.email else None,
        )
        session.add(user)
        await session.flush()
    elif identity.email:
        user.email = identity.email.casefold()

    try:
        workspace = Workspace(slug=workspace_data.slug, name=workspace_data.name)
        session.add(workspace)
        await session.flush()
        membership = WorkspaceMembership(
            workspace_id=workspace.id,
            user_id=user.id,
            role="owner",
            verified_at=datetime.now(UTC),
        )
        session.add(membership)
        user.last_active_workspace_id = workspace.id
        await session.commit()
    except IntegrityError:
        await session.rollback()
        raise

    return WorkspaceSummary(
        id=workspace.id,
        slug=workspace.slug,
        name=workspace.name,
        role=membership.role,
    )

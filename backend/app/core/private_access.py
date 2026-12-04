import hashlib
from dataclasses import dataclass
from datetime import UTC, datetime
from typing import Annotated
from uuid import UUID

from fastapi import Depends, HTTPException, Request, status
from sqlalchemy import select

from app.core.auth import AuthenticatedUserDependency, require_authenticated_user
from app.db.session import SessionDependency
from app.models import User, Workspace, WorkspaceIngestKey, WorkspaceMembership


@dataclass(frozen=True, slots=True)
class WorkspaceAccess:
    workspace_id: UUID
    workspace_slug: str
    role: str
    user_id: UUID | None = None


async def require_workspace_access(
    identity: AuthenticatedUserDependency,
    request: Request,
    session: SessionDependency,
) -> WorkspaceAccess:
    workspace_slug = request.path_params.get("workspace_slug")
    if not isinstance(workspace_slug, str):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Workspace not found")

    result = await session.execute(
        select(
            Workspace.id.label("workspace_id"),
            Workspace.slug.label("workspace_slug"),
            WorkspaceMembership.role.label("role"),
            User.id.label("user_id"),
        )
        .join(WorkspaceMembership, WorkspaceMembership.workspace_id == Workspace.id)
        .join(User, User.id == WorkspaceMembership.user_id)
        .where(
            Workspace.slug == workspace_slug,
            User.supabase_user_id == str(identity.auth_user_id),
            WorkspaceMembership.verified_at.is_not(None),
        )
    )
    row = result.mappings().first()
    if row is None:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Workspace not found or access is not available.",
        )
    return WorkspaceAccess(
        workspace_id=row["workspace_id"],
        workspace_slug=row["workspace_slug"],
        role=row["role"],
        user_id=row["user_id"],
    )


WorkspaceDependency = Annotated[WorkspaceAccess, Depends(require_workspace_access)]


async def require_billing_owner(access: WorkspaceDependency) -> WorkspaceAccess:
    if access.role != "owner":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Workspace owner access is required for billing",
        )
    return access


BillingOwnerDependency = Annotated[WorkspaceAccess, Depends(require_billing_owner)]


async def require_workspace_owner(access: WorkspaceDependency) -> WorkspaceAccess:
    if access.role != "owner":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Workspace owner access is required",
        )
    return access


WorkspaceOwnerDependency = Annotated[WorkspaceAccess, Depends(require_workspace_owner)]


async def require_ingestion_access(
    request: Request,
    session: SessionDependency,
) -> WorkspaceAccess:
    workspace_slug = request.path_params.get("workspace_slug")
    if not isinstance(workspace_slug, str):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Workspace not found")

    ingest_key = request.headers.get("x-agentguard-key")
    if ingest_key:
        key_hash = hashlib.sha256(ingest_key.encode("utf-8")).hexdigest()
        result = await session.execute(
            select(WorkspaceIngestKey, Workspace.id, Workspace.slug)
            .join(Workspace, Workspace.id == WorkspaceIngestKey.workspace_id)
            .where(
                Workspace.slug == workspace_slug,
                WorkspaceIngestKey.key_hash == key_hash,
                WorkspaceIngestKey.revoked_at.is_(None),
            )
        )
        row = result.first()
        if row is None:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="The ingestion key is invalid or revoked.",
                headers={"WWW-Authenticate": "AgentGuard-Key"},
            )
        key = row[0]
        key.last_used_at = datetime.now(UTC)
        await session.flush()
        return WorkspaceAccess(
            workspace_id=row.id,
            workspace_slug=row.slug,
            role="integration",
        )

    identity = await require_authenticated_user(request.headers.get("authorization"))
    result = await session.execute(
        select(Workspace.id, Workspace.slug, WorkspaceMembership.role)
        .join(WorkspaceMembership, WorkspaceMembership.workspace_id == Workspace.id)
        .join(User, User.id == WorkspaceMembership.user_id)
        .where(
            Workspace.slug == workspace_slug,
            User.supabase_user_id == str(identity.auth_user_id),
            WorkspaceMembership.verified_at.is_not(None),
        )
    )
    row = result.first()
    if row is None:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Workspace not found or access is not available.",
        )
    return WorkspaceAccess(
        workspace_id=row.id,
        workspace_slug=row.slug,
        role=row.role,
    )


IngestionWorkspaceDependency = Annotated[
    WorkspaceAccess,
    Depends(require_ingestion_access),
]

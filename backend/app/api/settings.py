from fastapi import APIRouter, HTTPException, status

from app.core.private_access import WorkspaceDependency, WorkspaceOwnerDependency
from app.db.session import SessionDependency
from app.schemas.settings import WorkspaceSettingsRead, WorkspaceSettingsUpdate
from app.services import settings as settings_service

router = APIRouter(prefix="/w/{workspace_slug}", tags=["settings"])


@router.get("/settings/workspace", response_model=WorkspaceSettingsRead)
async def read_workspace_settings(
    session: SessionDependency,
    access: WorkspaceDependency,
) -> WorkspaceSettingsRead:
    workspace = await settings_service.get_workspace_settings(session, access.workspace_id)
    if workspace is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Workspace not found")
    return WorkspaceSettingsRead.model_validate(workspace).model_copy(
        update={"can_manage": access.role == "owner"}
    )


@router.put("/settings/workspace", response_model=WorkspaceSettingsRead)
async def update_workspace_settings(
    settings_data: WorkspaceSettingsUpdate,
    session: SessionDependency,
    access: WorkspaceOwnerDependency,
) -> WorkspaceSettingsRead:
    try:
        workspace = await settings_service.update_workspace_settings(
            session,
            access.workspace_id,
            settings_data,
        )
    except settings_service.WorkspaceCurrencyLockedError as error:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Workspace currency cannot change after task costs have been recorded.",
        ) from error
    if workspace is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Workspace not found")
    return WorkspaceSettingsRead.model_validate(workspace).model_copy(
        update={"can_manage": True}
    )

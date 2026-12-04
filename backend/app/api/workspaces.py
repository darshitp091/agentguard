from fastapi import APIRouter, HTTPException, status
from sqlalchemy.exc import IntegrityError

from app.core.auth import AuthenticatedUserDependency
from app.db.session import SessionDependency
from app.schemas.workspaces import WorkspaceCreate, WorkspaceSummary
from app.services import workspaces as workspace_service

router = APIRouter(tags=["workspaces"])


@router.get("/workspaces", response_model=list[WorkspaceSummary])
async def read_workspaces(
    session: SessionDependency,
    identity: AuthenticatedUserDependency,
) -> list[WorkspaceSummary]:
    return await workspace_service.list_user_workspaces(session, identity)


@router.post(
    "/workspaces",
    response_model=WorkspaceSummary,
    status_code=status.HTTP_201_CREATED,
)
async def create_workspace(
    workspace_data: WorkspaceCreate,
    session: SessionDependency,
    identity: AuthenticatedUserDependency,
) -> WorkspaceSummary:
    try:
        return await workspace_service.create_user_workspace(
            session,
            identity,
            workspace_data,
        )
    except IntegrityError as error:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="That workspace URL is already in use.",
        ) from error

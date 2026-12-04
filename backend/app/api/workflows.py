from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, HTTPException, Query, status

from app.core.private_access import WorkspaceDependency
from app.db.session import SessionDependency
from app.schemas.tasks import TaskPage, TaskRead
from app.schemas.workflows import WorkflowDetail, WorkflowRead
from app.services import workflows as workflow_service

router = APIRouter(prefix="/w/{workspace_slug}", tags=["workflows"])


@router.get("/workflows", response_model=list[WorkflowRead])
async def read_workflows(
    session: SessionDependency,
    access: WorkspaceDependency,
) -> list[WorkflowRead]:
    workflows = await workflow_service.list_workflows(session, access.workspace_id)
    return [WorkflowRead.model_validate(workflow) for workflow in workflows]


@router.get("/workflows/{workflow_id}", response_model=WorkflowDetail)
async def read_workflow(
    workflow_id: UUID,
    session: SessionDependency,
    access: WorkspaceDependency,
) -> WorkflowDetail:
    detail = await workflow_service.get_workflow_detail(
        session,
        access.workspace_id,
        workflow_id,
    )
    if detail is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Workflow not found")
    return WorkflowDetail.model_validate(detail)


@router.get("/workflows/{workflow_id}/tasks", response_model=TaskPage)
async def read_workflow_tasks(
    workflow_id: UUID,
    session: SessionDependency,
    access: WorkspaceDependency,
    limit: Annotated[int, Query(ge=1, le=100)] = 25,
    offset: Annotated[int, Query(ge=0)] = 0,
) -> TaskPage:
    page = await workflow_service.list_workflow_tasks(
        session,
        access.workspace_id,
        workflow_id,
        limit,
        offset,
    )
    if page is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Workflow not found")
    return TaskPage.model_validate(page)


@router.get("/tasks/{task_id}", response_model=TaskRead)
async def read_task(
    task_id: UUID,
    session: SessionDependency,
    access: WorkspaceDependency,
) -> TaskRead:
    task = await workflow_service.get_task(session, access.workspace_id, task_id)
    if task is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Task not found")
    return TaskRead.model_validate(task)

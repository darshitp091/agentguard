from datetime import date
from decimal import Decimal
from typing import Any
from uuid import UUID

from sqlalchemy import case, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import Task, Workflow


async def list_workflows(
    session: AsyncSession,
    workspace_id: UUID,
) -> list[Workflow]:
    result = await session.scalars(
        select(Workflow)
        .where(Workflow.workspace_id == workspace_id)
        .order_by(Workflow.created_at.desc(), Workflow.id)
    )
    return list(result)


async def get_workflow_detail(
    session: AsyncSession,
    workspace_id: UUID,
    workflow_id: UUID,
) -> dict[str, Any] | None:
    workflow = await session.scalar(
        select(Workflow).where(
            Workflow.id == workflow_id,
            Workflow.workspace_id == workspace_id,
        )
    )
    if workflow is None:
        return None

    complete_cost = Task.status == "completed"
    totals = await session.execute(
        select(
            func.count(Task.id),
            func.count(case((complete_cost, 1))),
            func.coalesce(func.sum(case((complete_cost, Task.total_cost), else_=0)), 0),
        ).where(
            Task.workspace_id == workspace_id,
            Task.workflow_id == workflow_id,
        )
    )
    task_count, costed_task_count, total_cost = totals.one()

    day_expression = func.date(Task.completed_at)
    trend_rows = await session.execute(
        select(
            day_expression.label("day"),
            func.sum(Task.total_cost).label("total_cost"),
        )
        .where(
            Task.workspace_id == workspace_id,
            Task.workflow_id == workflow_id,
            Task.status == "completed",
            Task.completed_at.is_not(None),
        )
        .group_by(day_expression)
        .order_by(day_expression)
    )
    cost_trend = [
        {"date": date.fromisoformat(str(day)), "total_cost": Decimal(total or 0)}
        for day, total in trend_rows
    ]

    return {
        "workflow": workflow,
        "task_count": task_count,
        "costed_task_count": costed_task_count,
        "incomplete_task_count": task_count - costed_task_count,
        "total_cost": Decimal(total_cost or 0),
        "cost_trend": cost_trend,
    }


async def list_workflow_tasks(
    session: AsyncSession,
    workspace_id: UUID,
    workflow_id: UUID,
    limit: int,
    offset: int,
) -> dict[str, Any] | None:
    workflow = await session.scalar(
        select(Workflow.id).where(
            Workflow.id == workflow_id,
            Workflow.workspace_id == workspace_id,
        )
    )
    if workflow is None:
        return None

    total = await session.scalar(
        select(func.count(Task.id)).where(
            Task.workspace_id == workspace_id,
            Task.workflow_id == workflow_id,
        )
    )
    items = await session.scalars(
        select(Task)
        .where(
            Task.workspace_id == workspace_id,
            Task.workflow_id == workflow_id,
        )
        .order_by(Task.created_at.desc(), Task.id)
        .limit(limit)
        .offset(offset)
    )
    return {
        "items": list(items),
        "total": total or 0,
        "limit": limit,
        "offset": offset,
    }


async def get_task(
    session: AsyncSession,
    workspace_id: UUID,
    task_id: UUID,
) -> Task | None:
    return await session.scalar(
        select(Task).where(
            Task.id == task_id,
            Task.workspace_id == workspace_id,
        )
    )

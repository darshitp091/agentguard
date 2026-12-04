from datetime import date, datetime
from decimal import Decimal
from uuid import UUID

from pydantic import BaseModel, ConfigDict


class WorkflowRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    name: str
    description: str | None
    status: str
    created_at: datetime
    updated_at: datetime


class CostPoint(BaseModel):
    date: date
    total_cost: Decimal


class WorkflowDetail(BaseModel):
    workflow: WorkflowRead
    task_count: int
    costed_task_count: int
    incomplete_task_count: int
    total_cost: Decimal
    cost_trend: list[CostPoint]

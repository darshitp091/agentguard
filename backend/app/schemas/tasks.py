from datetime import datetime
from decimal import Decimal
from uuid import UUID

from pydantic import BaseModel, ConfigDict


class TaskRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    workflow_id: UUID
    name: str
    status: str
    total_cost: Decimal
    unpriced_event_count: int | None
    input_tokens: int
    output_tokens: int
    retry_count: int
    model_switch_count: int
    started_at: datetime | None
    completed_at: datetime | None
    created_at: datetime


class TaskPage(BaseModel):
    items: list[TaskRead]
    total: int
    limit: int
    offset: int

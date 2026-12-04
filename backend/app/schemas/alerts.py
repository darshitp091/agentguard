from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, ConfigDict


class AlertRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    workflow_id: UUID | None
    severity: str
    title: str
    description: str
    status: str
    created_at: datetime
    acknowledged_at: datetime | None

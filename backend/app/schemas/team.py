from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator


class TeamMemberRead(BaseModel):
    user_id: UUID
    email: str | None
    role: str
    joined_at: datetime | None


class TeamInvitationRead(BaseModel):
    id: UUID
    email: str
    role: str
    created_at: datetime
    expires_at: datetime
    status: Literal["pending", "accepted", "revoked", "expired"]


class TeamOverviewRead(BaseModel):
    members: list[TeamMemberRead]
    invitations: list[TeamInvitationRead]
    can_manage: bool


class TeamInvitationCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    email: str = Field(
        min_length=6,
        max_length=254,
        pattern=r"^[^@\s]+@[^@\s]+\.[^@\s]+$",
    )
    role: Literal["member"] = "member"

    @field_validator("email", mode="before")
    @classmethod
    def trim_email(cls, value: str) -> str:
        return value.strip() if isinstance(value, str) else value


class TeamInvitationAccept(BaseModel):
    model_config = ConfigDict(extra="forbid")

    token: str = Field(min_length=32, max_length=128)


class TeamInvitationAccepted(BaseModel):
    workspace_id: UUID
    workspace_slug: str
    role: Literal["member"]

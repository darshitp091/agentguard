from datetime import datetime
from typing import Any
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator


class IngestEvent(BaseModel):
    """One raw ingested event (a tool call, retry, or model invocation).

    `task_ref` is the client-supplied correlation key that ties events belonging to
    one logical task together; it is scoped to the workspace and never used as a
    tenant boundary. See `specs/backend.md` and `specs/hashing.md`.
    """

    model_config = ConfigDict(extra="forbid")

    event: str = Field(pattern="^(llm_call|tool_call|retry|model_switch)$")
    task_ref: str = Field(min_length=1, max_length=255)
    workflow: str = Field(min_length=1, max_length=160)
    task_name: str | None = Field(default=None, max_length=200)
    model: str | None = Field(default=None, max_length=120)
    agent_name: str | None = Field(default=None, max_length=120)
    tool_name: str | None = Field(default=None, max_length=120)
    span_id: str | None = Field(default=None, max_length=255)
    parent_span_id: str | None = Field(default=None, max_length=255)
    input_tokens: int = Field(default=0, ge=0)
    output_tokens: int = Field(default=0, ge=0)
    # Explicit provider-reported cost in the workspace currency. Omitted costs
    # remain unpriced; token counts are never used to invent a cost.
    cost: float | None = Field(default=None, ge=0)
    occurred_at: datetime | None = None

    @field_validator("occurred_at")
    @classmethod
    def require_timezone_offset(cls, value: datetime | None) -> datetime | None:
        if value is not None and value.utcoffset() is None:
            raise ValueError("occurred_at must include a UTC offset.")
        return value


class IngestEventResponse(BaseModel):
    log_entry_id: UUID
    duplicate: bool
    task_id: UUID | None
    workflow_id: UUID


class IngestUploadRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    # Validate entries individually so malformed rows can be quarantined.
    events: list[Any] = Field(min_length=1, max_length=1000)


class IngestRejectedEntry(BaseModel):
    entry_index: int
    error_code: str
    message: str
    fingerprint: str
    quarantine_id: UUID


class IngestQuarantineItem(BaseModel):
    id: UUID
    entry_index: int
    error_code: str
    reason: str
    entry_fingerprint: str
    created_at: datetime


class IngestQuarantineResponse(BaseModel):
    entries: list[IngestQuarantineItem]


class IngestUploadResponse(BaseModel):
    accepted: int
    skipped_duplicates: int
    task_ids: list[UUID]
    workflow_ids: list[UUID]
    rejected: list[IngestRejectedEntry] = Field(default_factory=list)
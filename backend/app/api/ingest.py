from fastapi import APIRouter, Header, HTTPException, Query, status

from app.core.private_access import IngestionWorkspaceDependency
from app.db.session import SessionDependency
from app.schemas.ingest import (
    IngestEvent,
    IngestEventResponse,
    IngestQuarantineResponse,
    IngestUploadRequest,
    IngestUploadResponse,
)
from app.services import ingestion as ingestion_service
from app.services.ingestion import TaskWorkflowConflict

router = APIRouter(prefix="/w/{workspace_slug}", tags=["ingest"])


@router.post("/ingest/event", response_model=IngestEventResponse)
async def ingest_event(
    event: IngestEvent,
    session: SessionDependency,
    access: IngestionWorkspaceDependency,
    idempotency_key: str | None = Header(default=None, alias="Idempotency-Key"),
) -> IngestEventResponse:
    try:
        return await ingestion_service.ingest_event(session, access, event, idempotency_key)
    except TaskWorkflowConflict as error:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="A task reference cannot be reused by a different workflow.",
        ) from error


@router.post("/ingest/upload", response_model=IngestUploadResponse)
async def ingest_upload(
    upload: IngestUploadRequest,
    session: SessionDependency,
    access: IngestionWorkspaceDependency,
) -> IngestUploadResponse:
    try:
        return await ingestion_service.ingest_upload(session, access.workspace_id, upload.events)
    except TaskWorkflowConflict as error:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="A task reference cannot be reused by a different workflow.",
        ) from error


@router.get("/ingest/quarantine", response_model=IngestQuarantineResponse)
async def list_quarantined_entries(
    session: SessionDependency,
    access: IngestionWorkspaceDependency,
    limit: int = Query(default=100, ge=1, le=500),
) -> IngestQuarantineResponse:
    return await ingestion_service.list_quarantined_entries(
        session,
        access.workspace_id,
        limit,
    )

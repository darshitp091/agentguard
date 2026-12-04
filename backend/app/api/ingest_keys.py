from uuid import UUID

from fastapi import APIRouter, HTTPException, status

from app.core.private_access import WorkspaceOwnerDependency
from app.db.session import SessionDependency
from app.schemas.ingest_keys import IngestKeyCreate, IngestKeyCreated, IngestKeyRead
from app.services import ingest_keys as ingest_key_service

router = APIRouter(prefix="/w/{workspace_slug}/ingest/keys", tags=["ingest keys"])


@router.get("", response_model=list[IngestKeyRead])
async def read_ingest_keys(
    session: SessionDependency,
    access: WorkspaceOwnerDependency,
) -> list[IngestKeyRead]:
    return await ingest_key_service.list_ingest_keys(session, access)


@router.post(
    "",
    response_model=IngestKeyCreated,
    status_code=status.HTTP_201_CREATED,
)
async def create_ingest_key(
    key_data: IngestKeyCreate,
    session: SessionDependency,
    access: WorkspaceOwnerDependency,
) -> IngestKeyCreated:
    return await ingest_key_service.create_ingest_key(session, access, key_data)


@router.delete("/{key_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_ingest_key(
    key_id: UUID,
    session: SessionDependency,
    access: WorkspaceOwnerDependency,
) -> None:
    revoked = await ingest_key_service.revoke_ingest_key(session, access, key_id)
    if not revoked:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Ingestion key not found")

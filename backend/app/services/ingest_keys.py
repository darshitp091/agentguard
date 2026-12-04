import hashlib
import secrets
from datetime import UTC, datetime
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.private_access import WorkspaceAccess
from app.models import WorkspaceIngestKey
from app.schemas.ingest_keys import IngestKeyCreate, IngestKeyCreated, IngestKeyRead


def _key_hash(key: str) -> str:
    return hashlib.sha256(key.encode("utf-8")).hexdigest()


async def create_ingest_key(
    session: AsyncSession,
    access: WorkspaceAccess,
    key_data: IngestKeyCreate,
) -> IngestKeyCreated:
    key_secret = f"ag_live_{secrets.token_urlsafe(32)}"
    key = WorkspaceIngestKey(
        workspace_id=access.workspace_id,
        name=key_data.name,
        key_prefix=key_secret[:16],
        key_hash=_key_hash(key_secret),
    )
    session.add(key)
    await session.commit()
    await session.refresh(key)
    return IngestKeyCreated(
        id=key.id,
        name=key.name,
        key_prefix=key.key_prefix,
        created_at=key.created_at,
        last_used_at=key.last_used_at,
        revoked_at=key.revoked_at,
        key=key_secret,
    )


async def list_ingest_keys(
    session: AsyncSession,
    access: WorkspaceAccess,
) -> list[IngestKeyRead]:
    result = await session.scalars(
        select(WorkspaceIngestKey)
        .where(WorkspaceIngestKey.workspace_id == access.workspace_id)
        .order_by(WorkspaceIngestKey.created_at.desc())
    )
    return [IngestKeyRead.model_validate(key) for key in result]


async def revoke_ingest_key(
    session: AsyncSession,
    access: WorkspaceAccess,
    key_id: UUID,
) -> bool:
    key = await session.scalar(
        select(WorkspaceIngestKey).where(
            WorkspaceIngestKey.id == key_id,
            WorkspaceIngestKey.workspace_id == access.workspace_id,
        )
    )
    if key is None:
        return False
    if key.revoked_at is None:
        key.revoked_at = datetime.now(UTC)
        await session.commit()
    return True

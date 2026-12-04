from datetime import UTC, datetime
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import Alert


async def list_alerts(session: AsyncSession, workspace_id: UUID) -> list[Alert]:
    result = await session.scalars(
        select(Alert)
        .where(Alert.workspace_id == workspace_id)
        .order_by(Alert.created_at.desc(), Alert.id)
    )
    return list(result)


async def acknowledge_alert(
    session: AsyncSession,
    workspace_id: UUID,
    alert_id: UUID,
) -> Alert | None:
    alert = await session.scalar(
        select(Alert).where(
            Alert.id == alert_id,
            Alert.workspace_id == workspace_id,
        )
    )
    if alert is None:
        return None

    if alert.status == "active":
        alert.status = "acknowledged"
        alert.acknowledged_at = datetime.now(UTC)
        await session.commit()
        await session.refresh(alert)
    return alert

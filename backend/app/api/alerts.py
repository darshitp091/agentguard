from uuid import UUID

from fastapi import APIRouter, HTTPException, status

from app.core.private_access import WorkspaceDependency
from app.db.session import SessionDependency
from app.schemas.alerts import AlertRead
from app.services import alerts as alert_service

router = APIRouter(prefix="/w/{workspace_slug}", tags=["alerts"])


@router.get("/alerts", response_model=list[AlertRead])
async def read_alerts(
    session: SessionDependency,
    access: WorkspaceDependency,
) -> list[AlertRead]:
    alerts = await alert_service.list_alerts(session, access.workspace_id)
    return [AlertRead.model_validate(alert) for alert in alerts]


@router.post("/alerts/{alert_id}/acknowledge", response_model=AlertRead)
async def acknowledge_alert(
    alert_id: UUID,
    session: SessionDependency,
    access: WorkspaceDependency,
) -> AlertRead:
    alert = await alert_service.acknowledge_alert(session, access.workspace_id, alert_id)
    if alert is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Alert not found")
    return AlertRead.model_validate(alert)

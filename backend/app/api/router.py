from fastapi import APIRouter

from app.api import alerts, billing, ingest, ingest_keys, settings, team, workflows, workspaces

router = APIRouter()
router.include_router(workspaces.router)
router.include_router(workflows.router)
router.include_router(alerts.router)
router.include_router(settings.router)
router.include_router(team.router)
router.include_router(billing.router)
router.include_router(ingest.router)
router.include_router(ingest_keys.router)

from datetime import UTC, datetime

from sqlalchemy import select
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings
from app.models import JobRun
from app.schemas.health import HealthCheck, HealthResponse


async def get_health(session: AsyncSession, settings: Settings) -> HealthResponse:
    checks: dict[str, HealthCheck] = {}
    try:
        await session.execute(select(1))
    except SQLAlchemyError:
        checks["database"] = HealthCheck(status="failed", detail="Database query failed")
        return HealthResponse(status="unhealthy", checks=checks)

    checks["database"] = HealthCheck(status="ok", detail="Database query succeeded")
    intervals = {
        "ingestion": settings.ingestion_health_interval_seconds,
        "alerting": settings.alerting_health_interval_seconds,
    }
    now = datetime.now(UTC)

    for job_name, interval_seconds in intervals.items():
        try:
            latest_run = await session.scalar(
                select(JobRun)
                .where(JobRun.job_name == job_name)
                .order_by(JobRun.finished_at.desc(), JobRun.id)
                .limit(1)
            )
        except SQLAlchemyError:
            checks[job_name] = HealthCheck(
                status="failed",
                detail="Could not read the latest job status",
            )
            continue

        if latest_run is None:
            checks[job_name] = HealthCheck(status="failed", detail="Job has never run")
            continue
        if latest_run.status != "succeeded":
            checks[job_name] = HealthCheck(status="failed", detail="Latest job run failed")
            continue

        finished_at = latest_run.finished_at
        if finished_at.tzinfo is None:
            finished_at = finished_at.replace(tzinfo=UTC)
        age_seconds = (now - finished_at).total_seconds()
        if age_seconds > interval_seconds:
            checks[job_name] = HealthCheck(status="failed", detail="Last successful run is stale")
            continue

        checks[job_name] = HealthCheck(status="ok", detail="Last successful run is current")

    is_healthy = all(check.status == "ok" for check in checks.values())
    return HealthResponse(
        status="ok" if is_healthy else "unhealthy",
        checks=checks,
    )

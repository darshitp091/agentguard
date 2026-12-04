"""Run the scheduled ingestion recovery and alerting worker.

Start one worker process with `python -m app.worker` from the backend directory.
"""

from __future__ import annotations

import asyncio
import logging
from collections.abc import Awaitable, Callable
from datetime import UTC, datetime

from apscheduler.schedulers.asyncio import AsyncIOScheduler
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.core.observability import initialize_sentry
from app.db.session import _create_session_factory
from app.models import JobRun
from app.services.alerting import evaluate_cost_drift, reconcile_orphaned_events

logger = logging.getLogger(__name__)
type JobAction = Callable[[AsyncSession], Awaitable[int]]
MAX_ATTEMPTS = 3
BACKOFF_SECONDS = (1, 2)


async def run_job(job_name: str, action: JobAction) -> None:
    settings = get_settings()
    database_url = settings.database_url.strip()
    if not database_url:
        raise RuntimeError("DATABASE_URL must be configured to run background jobs")
    session_factory = _create_session_factory(database_url)

    for attempt in range(1, MAX_ATTEMPTS + 1):
        try:
            async with session_factory() as session:
                processed = await action(session)
            async with session_factory() as session:
                session.add(
                    JobRun(
                        job_name=job_name,
                        status="succeeded",
                        finished_at=datetime.now(UTC),
                        error_message=None,
                    )
                )
                await session.commit()
            logger.info("%s job succeeded; processed=%s", job_name, processed)
            return
        except Exception as error:
            if attempt < MAX_ATTEMPTS:
                logger.warning(
                    "%s job attempt %s/%s failed (%s); retrying",
                    job_name,
                    attempt,
                    MAX_ATTEMPTS,
                    type(error).__name__,
                )
                await asyncio.sleep(BACKOFF_SECONDS[attempt - 1])
                continue

            async with session_factory() as session:
                session.add(
                    JobRun(
                        job_name=job_name,
                        status="failed",
                        finished_at=datetime.now(UTC),
                        error_message=f"Failed after {MAX_ATTEMPTS} attempts ({type(error).__name__})",
                    )
                )
                await session.commit()
            logger.exception("%s job failed after %s attempts", job_name, MAX_ATTEMPTS)
            raise


async def run_worker() -> None:
    settings = get_settings()
    scheduler = AsyncIOScheduler(timezone="UTC")
    scheduler.add_job(
        run_job,
        "interval",
        seconds=max(1, settings.ingestion_health_interval_seconds // 2),
        args=("ingestion", reconcile_orphaned_events),
        id="ingestion",
        max_instances=1,
        coalesce=True,
        next_run_time=datetime.now(UTC),
    )
    scheduler.add_job(
        run_job,
        "interval",
        seconds=max(1, settings.alerting_health_interval_seconds // 2),
        args=("alerting", evaluate_cost_drift),
        id="alerting",
        max_instances=1,
        coalesce=True,
        next_run_time=datetime.now(UTC),
    )
    scheduler.start()
    logger.info("AgentGuard worker started")
    try:
        await asyncio.Event().wait()
    finally:
        scheduler.shutdown(wait=True)
        logger.info("AgentGuard worker stopped")


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO)
    initialize_sentry()
    asyncio.run(run_worker())

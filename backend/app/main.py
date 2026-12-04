from typing import Annotated

from fastapi import Depends, FastAPI, Request, Response
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy.ext.asyncio import AsyncSession
from starlette.middleware.base import RequestResponseEndpoint

from app.api.router import router as api_router
from app.core.config import get_settings
from app.core.observability import initialize_sentry
from app.db.session import get_db_session
from app.schemas.health import HealthResponse
from app.services.health import get_health

settings = get_settings()
initialize_sentry(settings)

app = FastAPI(title="AgentGuard API", version="0.1.0")
configured_origins = [
    origin.strip()
    for origin in (
        f"{settings.app_url},{settings.cors_origins}"
    ).split(",")
    if origin.strip()
]
if "http://localhost:3000" not in configured_origins:
    configured_origins.append("http://localhost:3000")

app.add_middleware(
    CORSMiddleware,
    allow_origins=configured_origins,
    allow_credentials=True,
    allow_methods=["DELETE", "GET", "OPTIONS", "POST", "PUT"],
    allow_headers=[
        "Authorization",
        "Content-Type",
        "Idempotency-Key",
        "Stripe-Signature",
        "X-AgentGuard-Key",
    ],
)
app.include_router(api_router, prefix="/api/v1")


@app.middleware("http")
async def add_security_headers(
    request: Request,
    call_next: RequestResponseEndpoint,
) -> Response:
    response = await call_next(request)
    if get_settings().app_env == "production":
        response.headers["Strict-Transport-Security"] = "max-age=31536000; includeSubDomains"
    return response


@app.get("/health", response_model=HealthResponse)
async def health_check(
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> Response:
    report = await get_health(session, get_settings())
    status_code = 200 if report.status == "ok" else 503
    return JSONResponse(status_code=status_code, content=report.model_dump(mode="json"))


@app.get("/health/live", include_in_schema=False)
async def liveness_check() -> dict[str, str]:
    return {"status": "ok"}

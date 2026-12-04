import logging
from typing import Annotated

import stripe
from fastapi import APIRouter, Header, HTTPException, Request, status

from app.core.config import get_settings
from app.core.private_access import BillingOwnerDependency
from app.db.session import SessionDependency
from app.schemas.billing import (
    BillingCancellationRead,
    BillingCheckoutCreate,
    BillingCheckoutRead,
    BillingOverviewRead,
    BillingPortalRead,
)
from app.services import billing as billing_service

logger = logging.getLogger(__name__)


def require_billing_enabled() -> None:
    if not get_settings().billing_enabled:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Billing is paused until a payment provider is enabled.",
        )


router = APIRouter(tags=["billing"])


@router.get(
    "/w/{workspace_slug}/billing",
    response_model=BillingOverviewRead,
)
async def read_billing(
    session: SessionDependency,
    access: BillingOwnerDependency,
) -> BillingOverviewRead:
    require_billing_enabled()
    try:
        return await billing_service.get_billing_overview(
            session,
            get_settings(),
            access.workspace_id,
        )
    except billing_service.BillingConfigurationError as exc:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(exc)) from exc
    except stripe.StripeError as exc:
        logger.exception("Could not retrieve Stripe billing details")
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Stripe could not retrieve billing details. Try again shortly.",
        ) from exc


@router.post(
    "/w/{workspace_slug}/billing/checkout",
    response_model=BillingCheckoutRead,
)
async def start_checkout(
    request: BillingCheckoutCreate,
    session: SessionDependency,
    access: BillingOwnerDependency,
) -> BillingCheckoutRead:
    require_billing_enabled()
    try:
        checkout_url = await billing_service.create_checkout_session(
            session,
            get_settings(),
            access,
            request.plan_key,
        )
    except billing_service.BillingConfigurationError as exc:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(exc)) from exc
    except billing_service.SubscriptionConflictError as exc:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=str(exc)) from exc
    except stripe.StripeError as exc:
        logger.exception("Could not create Stripe Checkout session")
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Stripe could not start checkout. Try again shortly.",
        ) from exc
    return BillingCheckoutRead(checkout_url=checkout_url)


@router.post(
    "/w/{workspace_slug}/billing/subscription/cancel",
    response_model=BillingCancellationRead,
)
async def cancel_workspace_subscription(
    session: SessionDependency,
    access: BillingOwnerDependency,
) -> BillingCancellationRead:
    require_billing_enabled()
    try:
        return await billing_service.cancel_subscription(
            session,
            get_settings(),
            access.workspace_id,
        )
    except billing_service.BillingConfigurationError as exc:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(exc)) from exc
    except billing_service.SubscriptionNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    except stripe.StripeError as exc:
        logger.exception("Could not cancel Stripe subscription")
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Stripe could not schedule cancellation. Try again shortly.",
        ) from exc


@router.post(
    "/w/{workspace_slug}/billing/portal",
    response_model=BillingPortalRead,
)
async def open_billing_portal(
    session: SessionDependency,
    access: BillingOwnerDependency,
) -> BillingPortalRead:
    require_billing_enabled()
    try:
        portal_url = await billing_service.create_billing_portal_session(
            session,
            get_settings(),
            access.workspace_id,
            access.workspace_slug,
        )
    except billing_service.BillingConfigurationError as exc:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(exc)) from exc
    except billing_service.SubscriptionNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    except stripe.StripeError as exc:
        logger.exception("Could not create Stripe Billing Portal session")
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Stripe could not open billing management. Try again shortly.",
        ) from exc
    return BillingPortalRead(portal_url=portal_url)


@router.post("/webhooks/stripe", status_code=status.HTTP_200_OK)
async def stripe_webhook(
    request: Request,
    session: SessionDependency,
    stripe_signature: Annotated[str | None, Header(alias="Stripe-Signature")] = None,
) -> dict[str, bool]:
    require_billing_enabled()
    settings = get_settings()
    if not settings.stripe_webhook_secret.strip():
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Stripe webhooks are not configured",
        )
    if not stripe_signature:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Missing Stripe signature")

    payload = await request.body()
    try:
        event = stripe.Webhook.construct_event(
            payload=payload,
            sig_header=stripe_signature,
            secret=settings.stripe_webhook_secret,
        )
    except (ValueError, stripe.SignatureVerificationError) as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid Stripe webhook signature or payload",
        ) from exc

    try:
        processed = await billing_service.process_webhook_event(session, event)
    except (TypeError, ValueError) as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
    return {"received": True, "processed": processed}

import asyncio
import logging
from collections.abc import Mapping
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from typing import Any
from uuid import UUID

import stripe
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings
from app.core.private_access import WorkspaceAccess
from app.models import StripeWebhookEvent, Workspace, WorkspaceBilling
from app.schemas.billing import (
    BillingCancellationRead,
    BillingInvoiceRead,
    BillingOverviewRead,
    BillingTaxLineRead,
)

logger = logging.getLogger(__name__)
TRIAL_DAYS = 7
ACTIVE_SUBSCRIPTION_STATUSES = {"active", "trialing", "past_due", "incomplete", "unpaid"}
PAYMENT_FAILURE_REASONS = {
    "authentication_required": "Your bank requires additional payment verification.",
    "card_declined": "The card was declined by your bank.",
    "expired_card": "The card on file has expired.",
    "incorrect_cvc": "The card security code was not accepted.",
    "insufficient_funds": "The card does not have enough available funds.",
    "processing_error": "The payment processor could not complete the charge.",
}


@dataclass(frozen=True, slots=True)
class Plan:
    name: str
    monthly_price_cents: int
    price_id_setting: str


PLAN_CATALOG = {
    "starter": Plan("Starter", 2700, "stripe_price_id_starter"),
    "team": Plan("Team", 8700, "stripe_price_id_team"),
    "agency": Plan("Agency", 23700, "stripe_price_id_agency"),
}


class BillingConfigurationError(Exception):
    pass


class SubscriptionConflictError(Exception):
    pass


class SubscriptionNotFoundError(Exception):
    pass


def _client(settings: Settings) -> stripe.StripeClient:
    secret_key = settings.stripe_secret_key.strip()
    if not secret_key:
        raise BillingConfigurationError("Stripe is not configured")
    return stripe.StripeClient(secret_key)


def _value(obj: Any, key: str, default: Any = None) -> Any:
    if isinstance(obj, Mapping):
        return obj.get(key, default)
    getter = getattr(obj, "get", None)
    if getter is not None:
        return getter(key, default)
    return getattr(obj, key, default)


def _stripe_id(value: Any) -> str | None:
    if isinstance(value, str):
        return value
    identifier = _value(value, "id")
    return identifier if isinstance(identifier, str) else None


def _from_timestamp(value: Any) -> datetime | None:
    if isinstance(value, (int, float)):
        return datetime.fromtimestamp(value, tz=UTC)
    return None


def _plan_key(value: Any) -> str | None:
    return value if isinstance(value, str) and value in PLAN_CATALOG else None


def _field_datetime(value: datetime | None) -> datetime | None:
    if value is not None and value.tzinfo is None:
        return value.replace(tzinfo=UTC)
    return value


async def _call_stripe(function: Any, *args: Any) -> Any:
    return await asyncio.to_thread(function, *args)


async def create_checkout_session(
    session: AsyncSession,
    settings: Settings,
    access: WorkspaceAccess,
    plan_key: str,
) -> str:
    plan = PLAN_CATALOG[plan_key]
    price_id = getattr(settings, plan.price_id_setting).strip()
    if not price_id:
        raise BillingConfigurationError("The selected Stripe price is not configured")

    client = _client(settings)
    price = await _call_stripe(client.v1.prices.retrieve, price_id)
    recurring = _value(price, "recurring", {}) or {}
    if (
        not _value(price, "active", False)
        or _value(price, "unit_amount") != plan.monthly_price_cents
        or str(_value(price, "currency", "")).lower() != "usd"
        or _value(recurring, "interval") != "month"
        or _value(price, "tax_behavior") != "exclusive"
    ):
        raise BillingConfigurationError(
            "The selected Stripe price must be active, monthly, USD, and tax-exclusive"
        )

    await session.scalar(
        select(Workspace.id)
        .where(Workspace.id == access.workspace_id)
        .with_for_update()
    )
    billing = await session.scalar(
        select(WorkspaceBilling)
        .where(WorkspaceBilling.workspace_id == access.workspace_id)
        .with_for_update()
    )
    if billing and billing.subscription_status in ACTIVE_SUBSCRIPTION_STATUSES:
        raise SubscriptionConflictError("This workspace already has a subscription")

    if billing and billing.checkout_session_id:
        existing_checkout = await _call_stripe(
            client.v1.checkout.sessions.retrieve,
            billing.checkout_session_id,
        )
        checkout_status = _value(existing_checkout, "status")
        existing_url = _value(existing_checkout, "url")
        if checkout_status == "open" and isinstance(existing_url, str):
            if billing.pending_plan_key != plan_key:
                raise SubscriptionConflictError(
                    "Finish or cancel the existing checkout before choosing another plan"
                )
            return existing_url
        if checkout_status == "complete":
            raise SubscriptionConflictError("Checkout completed; subscription status is updating")
        billing.checkout_session_id = None
        billing.checkout_session_url = None
        billing.checkout_expires_at = None
        billing.pending_plan_key = None

    if billing is None:
        billing = WorkspaceBilling(workspace_id=access.workspace_id)
        session.add(billing)
        await session.flush()

    metadata = {
        "workspace_id": str(access.workspace_id),
        "plan_key": plan_key,
    }
    app_url = settings.app_url.rstrip("/")
    params: dict[str, Any] = {
        "mode": "subscription",
        "line_items": [{"price": price_id, "quantity": 1}],
        "success_url": f"{app_url}/w/{access.workspace_slug}/settings?billing=success",
        "cancel_url": f"{app_url}/w/{access.workspace_slug}/settings?billing=cancelled",
        "client_reference_id": str(access.workspace_id),
        "metadata": metadata,
        "subscription_data": {
            "trial_period_days": TRIAL_DAYS,
            "metadata": metadata,
        },
        "payment_method_collection": "always",
        "automatic_tax": {"enabled": True},
        "billing_address_collection": "required",
    }
    if billing.stripe_customer_id:
        params["customer"] = billing.stripe_customer_id

    checkout = await _call_stripe(client.v1.checkout.sessions.create, params)
    checkout_url = _value(checkout, "url")
    checkout_id = _stripe_id(checkout)
    if not isinstance(checkout_url, str) or not checkout_id:
        raise BillingConfigurationError("Stripe did not return a usable checkout session")

    billing.checkout_session_id = checkout_id
    billing.checkout_session_url = checkout_url
    billing.checkout_expires_at = _from_timestamp(_value(checkout, "expires_at"))
    billing.pending_plan_key = plan_key
    await session.commit()
    return checkout_url


async def cancel_subscription(
    session: AsyncSession,
    settings: Settings,
    workspace_id: UUID,
) -> BillingCancellationRead:
    billing = await session.scalar(
        select(WorkspaceBilling)
        .where(WorkspaceBilling.workspace_id == workspace_id)
        .with_for_update()
    )
    if not billing or not billing.stripe_subscription_id:
        raise SubscriptionNotFoundError("No subscription is attached to this workspace")
    if billing.subscription_status not in ACTIVE_SUBSCRIPTION_STATUSES:
        raise SubscriptionNotFoundError("No active subscription can be canceled")
    if billing.cancel_at_period_end:
        return BillingCancellationRead(
            cancel_at_period_end=True,
            current_period_ends_at=_field_datetime(billing.current_period_ends_at),
            trial_ends_at=_field_datetime(billing.trial_ends_at),
        )

    client = _client(settings)
    subscription = await _call_stripe(
        client.v1.subscriptions.update,
        billing.stripe_subscription_id,
        {"cancel_at_period_end": True},
    )
    billing.cancel_at_period_end = bool(_value(subscription, "cancel_at_period_end", True))
    billing.current_period_ends_at = _from_timestamp(
        _value(subscription, "current_period_end")
    ) or billing.current_period_ends_at
    billing.trial_ends_at = _from_timestamp(_value(subscription, "trial_end")) or billing.trial_ends_at
    await session.commit()
    return BillingCancellationRead(
        cancel_at_period_end=billing.cancel_at_period_end,
        current_period_ends_at=_field_datetime(billing.current_period_ends_at),
        trial_ends_at=_field_datetime(billing.trial_ends_at),
    )


async def create_billing_portal_session(
    session: AsyncSession,
    settings: Settings,
    workspace_id: UUID,
    workspace_slug: str,
) -> str:
    billing = await session.get(WorkspaceBilling, workspace_id)
    if not billing or not billing.stripe_customer_id:
        raise SubscriptionNotFoundError("No Stripe customer is attached to this workspace")
    client = _client(settings)
    portal = await _call_stripe(
        client.v1.billing_portal.sessions.create,
        {
            "customer": billing.stripe_customer_id,
            "return_url": f"{settings.app_url.rstrip('/')}/w/{workspace_slug}/settings",
        },
    )
    portal_url = _value(portal, "url")
    if not isinstance(portal_url, str):
        raise BillingConfigurationError("Stripe did not return a usable billing portal URL")
    return portal_url


async def get_billing_overview(
    session: AsyncSession,
    settings: Settings,
    workspace_id: UUID,
) -> BillingOverviewRead:
    billing = await session.get(WorkspaceBilling, workspace_id)
    now = datetime.now(UTC)
    checkout_expiry = _field_datetime(billing.checkout_expires_at) if billing else None
    if billing and checkout_expiry and checkout_expiry <= now:
        billing.checkout_session_id = None
        billing.checkout_session_url = None
        billing.checkout_expires_at = None
        billing.pending_plan_key = None
        await session.commit()

    invoices: list[BillingInvoiceRead] = []
    if billing and billing.stripe_customer_id:
        client = _client(settings)
        invoice_list = await _call_stripe(
            client.v1.invoices.list,
            {"customer": billing.stripe_customer_id, "status": "paid", "limit": 12},
        )
        for invoice in _value(invoice_list, "data", []) or []:
            subtotal = _value(invoice, "subtotal_excluding_tax")
            if subtotal is None:
                subtotal = _value(invoice, "subtotal", 0)
            tax_lines: list[BillingTaxLineRead] = []
            for tax in _value(invoice, "total_tax_amounts", []) or []:
                tax_rate = _value(tax, "tax_rate")
                label = _value(tax_rate, "display_name") or _value(tax_rate, "description")
                tax_lines.append(
                    BillingTaxLineRead(
                        label=label if isinstance(label, str) else "Applicable tax",
                        amount_cents=int(_value(tax, "amount", 0) or 0),
                    )
                )
            total_tax = sum(line.amount_cents for line in tax_lines)
            created_at = _from_timestamp(_value(invoice, "created")) or datetime.now(UTC)
            invoices.append(
                BillingInvoiceRead(
                    id=str(_value(invoice, "id", "")),
                    number=_value(invoice, "number"),
                    created_at=created_at,
                    currency=str(_value(invoice, "currency", "usd")).lower(),
                    subtotal_cents=int(subtotal or 0),
                    tax_cents=total_tax,
                    tax_lines=tax_lines,
                    total_cents=int(_value(invoice, "total", 0) or 0),
                    hosted_invoice_url=_value(invoice, "hosted_invoice_url"),
                )
            )

    plan_key = _plan_key(billing.plan_key) if billing else None
    plan = PLAN_CATALOG.get(plan_key) if plan_key else None
    trial_end = _field_datetime(billing.trial_ends_at) if billing else None
    trial_reminder_due = bool(
        billing
        and billing.subscription_status == "trialing"
        and not billing.cancel_at_period_end
        and (
            billing.trial_reminder_at
            or (trial_end and now <= trial_end <= now + timedelta(days=3))
        )
    )
    return BillingOverviewRead(
        plan_key=plan_key,
        plan_name=plan.name if plan else None,
        monthly_price_cents=plan.monthly_price_cents if plan else None,
        subscription_status=billing.subscription_status if billing else None,
        trial_ends_at=trial_end,
        current_period_ends_at=(
            _field_datetime(billing.current_period_ends_at) if billing else None
        ),
        cancel_at_period_end=billing.cancel_at_period_end if billing else False,
        trial_reminder_due=trial_reminder_due,
        payment_failed_at=(
            _field_datetime(billing.payment_failed_at) if billing else None
        ),
        payment_failure_reason=billing.payment_failure_reason if billing else None,
        pending_plan_key=(
            _plan_key(billing.pending_plan_key) if billing else None
        ),
        checkout_url=billing.checkout_session_url if billing else None,
        invoices=invoices,
    )


async def process_webhook_event(
    session: AsyncSession,
    event: Mapping[str, Any],
) -> bool:
    event_id = event.get("id")
    event_type = event.get("type")
    if not isinstance(event_id, str) or not isinstance(event_type, str):
        raise TypeError("Stripe event must include an id and type")

    try:
        async with session.begin_nested():
            session.add(StripeWebhookEvent(stripe_event_id=event_id, event_type=event_type))
            await session.flush()
    except IntegrityError:
        return False

    data = _value(event.get("data"), "object", {})
    if event_type == "checkout.session.completed":
        await _handle_checkout_completed(session, data)
    elif event_type == "checkout.session.expired":
        await _handle_checkout_expired(session, data)
    elif event_type in {
        "customer.subscription.created",
        "customer.subscription.updated",
        "customer.subscription.deleted",
    }:
        await _handle_subscription_change(session, data)
    elif event_type == "customer.subscription.trial_will_end":
        await _handle_trial_will_end(session, data)
    elif event_type == "invoice.payment_failed":
        billing = await _billing_for_customer(session, _stripe_id(_value(data, "customer")))
        if billing:
            billing.payment_failed_at = datetime.now(UTC)
            error = _value(data, "last_finalization_error") or _value(
                data, "last_payment_error"
            )
            failure_code = _value(error, "decline_code") or _value(error, "code")
            billing.payment_failure_reason = PAYMENT_FAILURE_REASONS.get(
                failure_code,
                "The payment method could not be charged.",
            )
    elif event_type == "invoice.paid":
        billing = await _billing_for_customer(session, _stripe_id(_value(data, "customer")))
        if billing:
            billing.payment_failed_at = None
            billing.payment_failure_reason = None

    await session.commit()
    return True


async def _billing_for_customer(
    session: AsyncSession,
    customer_id: str | None,
) -> WorkspaceBilling | None:
    if not customer_id:
        return None
    return await session.scalar(
        select(WorkspaceBilling).where(WorkspaceBilling.stripe_customer_id == customer_id)
    )


async def _billing_for_subscription_event(
    session: AsyncSession,
    obj: Any,
) -> WorkspaceBilling | None:
    subscription_id = _stripe_id(_value(obj, "id"))
    customer_id = _stripe_id(_value(obj, "customer"))
    billing = None
    if subscription_id:
        billing = await session.scalar(
            select(WorkspaceBilling).where(
                WorkspaceBilling.stripe_subscription_id == subscription_id
            )
        )
    if billing is None:
        billing = await _billing_for_customer(session, customer_id)
    if billing is not None:
        return billing

    metadata = _value(obj, "metadata", {}) or {}
    raw_workspace_id = _value(metadata, "workspace_id")
    try:
        workspace_id = UUID(raw_workspace_id)
    except (TypeError, ValueError):
        return None
    workspace = await session.get(Workspace, workspace_id)
    if workspace is None:
        logger.warning("Ignoring Stripe subscription for an unknown workspace")
        return None
    billing = WorkspaceBilling(workspace_id=workspace_id)
    session.add(billing)
    await session.flush()
    return billing


async def _handle_checkout_completed(session: AsyncSession, checkout: Any) -> None:
    metadata = _value(checkout, "metadata", {}) or {}
    raw_workspace_id = _value(metadata, "workspace_id") or _value(checkout, "client_reference_id")
    try:
        workspace_id = UUID(raw_workspace_id)
    except (TypeError, ValueError):
        logger.warning("Ignoring Stripe checkout event without a valid workspace reference")
        return
    workspace = await session.get(Workspace, workspace_id)
    if workspace is None:
        logger.warning("Ignoring Stripe checkout event for an unknown workspace")
        return

    billing = await session.get(WorkspaceBilling, workspace_id)
    if billing is None:
        billing = WorkspaceBilling(workspace_id=workspace_id)
        session.add(billing)
    billing.stripe_customer_id = _stripe_id(_value(checkout, "customer"))
    billing.stripe_subscription_id = _stripe_id(_value(checkout, "subscription"))
    billing.plan_key = _plan_key(_value(metadata, "plan_key")) or billing.pending_plan_key
    if billing.subscription_status not in {"active", "trialing", "past_due"}:
        billing.subscription_status = "incomplete"
    billing.checkout_session_id = None
    billing.checkout_session_url = None
    billing.checkout_expires_at = None
    billing.pending_plan_key = None


async def _handle_checkout_expired(session: AsyncSession, checkout: Any) -> None:
    checkout_id = _stripe_id(_value(checkout, "id"))
    if not checkout_id:
        return
    billing = await session.scalar(
        select(WorkspaceBilling).where(WorkspaceBilling.checkout_session_id == checkout_id)
    )
    if billing:
        billing.checkout_session_id = None
        billing.checkout_session_url = None
        billing.checkout_expires_at = None
        billing.pending_plan_key = None


async def _handle_subscription_change(session: AsyncSession, subscription: Any) -> None:
    billing = await _billing_for_subscription_event(session, subscription)
    if billing is None:
        logger.warning("Ignoring Stripe subscription event without a workspace mapping")
        return
    metadata = _value(subscription, "metadata", {}) or {}
    billing.stripe_customer_id = _stripe_id(_value(subscription, "customer")) or billing.stripe_customer_id
    billing.stripe_subscription_id = _stripe_id(_value(subscription, "id"))
    billing.plan_key = _plan_key(_value(metadata, "plan_key")) or billing.plan_key
    billing.subscription_status = _value(subscription, "status")
    billing.trial_ends_at = _from_timestamp(_value(subscription, "trial_end"))
    billing.current_period_ends_at = _from_timestamp(
        _value(subscription, "current_period_end")
    )
    billing.cancel_at_period_end = bool(_value(subscription, "cancel_at_period_end", False))
    billing.checkout_session_id = None
    billing.checkout_session_url = None
    billing.checkout_expires_at = None
    billing.pending_plan_key = None
    if billing.subscription_status != "trialing":
        billing.trial_reminder_at = None


async def _handle_trial_will_end(session: AsyncSession, subscription: Any) -> None:
    billing = await _billing_for_subscription_event(session, subscription)
    if billing is None:
        logger.warning("Ignoring trial-ending event without a workspace mapping")
        return
    billing.subscription_status = _value(subscription, "status", "trialing")
    billing.trial_ends_at = _from_timestamp(_value(subscription, "trial_end"))
    billing.trial_reminder_at = datetime.now(UTC)

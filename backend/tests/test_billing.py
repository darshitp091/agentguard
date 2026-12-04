from datetime import UTC, datetime, timedelta
from types import SimpleNamespace

import pytest
from conftest import add_workspace
from sqlalchemy import select

from app.api import billing as billing_api
from app.core.config import Settings
from app.models import StripeWebhookEvent, WorkspaceBilling, WorkspaceMembership
from app.services import billing as billing_service


async def make_owner(session_factory, slug: str):
    workspace, user_id = await add_workspace(session_factory, slug)
    async with session_factory() as session:
        membership = await session.get(WorkspaceMembership, (workspace.id, user_id))
        assert membership is not None
        membership.role = "owner"
        await session.commit()
    return workspace


@pytest.mark.asyncio
async def test_billing_routes_require_workspace_owner(authorized_api_client, monkeypatch):
    client, session_factory = authorized_api_client
    workspace, _ = await add_workspace(session_factory, "billing-owner-check")
    monkeypatch.setattr(
        billing_api,
        "get_settings",
        lambda: Settings(billing_enabled=True),
    )

    response = await client.get(f"/api/v1/w/{workspace.slug}/billing")
    assert response.status_code == 403

    async with session_factory() as session:
        membership = await session.scalar(select(WorkspaceMembership))
        assert membership is not None
        membership.role = "owner"
        await session.commit()

    response = await client.get(f"/api/v1/w/{workspace.slug}/billing")
    assert response.status_code == 200
    assert response.json()["subscription_status"] is None


@pytest.mark.asyncio
async def test_billing_routes_are_disabled_by_default(authorized_api_client, monkeypatch):
    client, session_factory = authorized_api_client
    workspace = await make_owner(session_factory, "billing-disabled")
    monkeypatch.setattr(
        billing_api,
        "get_settings",
        lambda: Settings(billing_enabled=False),
    )

    response = await client.get(f"/api/v1/w/{workspace.slug}/billing")

    assert response.status_code == 503
    assert response.json()["detail"] == (
        "Billing is paused until a payment provider is enabled."
    )


@pytest.mark.asyncio
async def test_checkout_uses_required_trial_card_and_automatic_tax(
    authorized_api_client,
    monkeypatch,
):
    client, session_factory = authorized_api_client
    workspace = await make_owner(session_factory, "checkout-workspace")
    captured: dict = {}

    class FakeCheckoutSessions:
        def create(self, params):
            captured["checkout"] = params
            return {
                "id": "cs_test_trial",
                "url": "https://checkout.stripe.test/session",
                "expires_at": 2_000_000_000,
            }

    class FakePrices:
        def retrieve(self, _price_id):
            return {
                "active": True,
                "unit_amount": 8700,
                "currency": "usd",
                "tax_behavior": "exclusive",
                "recurring": {"interval": "month"},
            }

    fake_client = SimpleNamespace(
        v1=SimpleNamespace(
            prices=FakePrices(),
            checkout=SimpleNamespace(sessions=FakeCheckoutSessions()),
        )
    )
    monkeypatch.setattr(billing_service.stripe, "StripeClient", lambda _key: fake_client)
    monkeypatch.setattr(
        billing_api,
        "get_settings",
        lambda: Settings(
            billing_enabled=True,
            stripe_secret_key="sk_test",
            stripe_price_id_team="price_team",
            app_url="https://app.agentguard.test",
        ),
    )

    response = await client.post(
        f"/api/v1/w/{workspace.slug}/billing/checkout",
        json={"plan_key": "team"},
    )

    assert response.status_code == 200
    assert response.json()["checkout_url"] == "https://checkout.stripe.test/session"
    checkout_params = captured["checkout"]
    assert checkout_params["mode"] == "subscription"
    assert checkout_params["subscription_data"]["trial_period_days"] == 7
    assert checkout_params["payment_method_collection"] == "always"
    assert checkout_params["automatic_tax"] == {"enabled": True}
    assert checkout_params["billing_address_collection"] == "required"
    async with session_factory() as session:
        billing = await session.get(WorkspaceBilling, workspace.id)
        assert billing is not None
        assert billing.pending_plan_key == "team"
        assert billing.checkout_session_id == "cs_test_trial"


@pytest.mark.asyncio
async def test_checkout_rejects_non_tax_exclusive_price(authorized_api_client, monkeypatch):
    client, session_factory = authorized_api_client
    workspace = await make_owner(session_factory, "checkout-price-check")

    class FakePrices:
        def retrieve(self, _price_id):
            return {
                "active": True,
                "unit_amount": 2700,
                "currency": "usd",
                "tax_behavior": "inclusive",
                "recurring": {"interval": "month"},
            }

    fake_client = SimpleNamespace(v1=SimpleNamespace(prices=FakePrices()))
    monkeypatch.setattr(billing_service.stripe, "StripeClient", lambda _key: fake_client)
    monkeypatch.setattr(
        billing_api,
        "get_settings",
        lambda: Settings(
            billing_enabled=True,
            stripe_secret_key="sk_test",
            stripe_price_id_starter="price_starter",
        ),
    )

    response = await client.post(
        f"/api/v1/w/{workspace.slug}/billing/checkout",
        json={"plan_key": "starter"},
    )

    assert response.status_code == 503
    assert "tax-exclusive" in response.json()["detail"]
    async with session_factory() as session:
        billing = await session.get(WorkspaceBilling, workspace.id)
        assert billing is None


@pytest.mark.asyncio
async def test_cancel_schedules_subscription_end_without_immediate_cancellation(
    authorized_api_client,
    monkeypatch,
):
    client, session_factory = authorized_api_client
    workspace = await make_owner(session_factory, "cancel-workspace")
    future_timestamp = int((datetime.now(UTC) + timedelta(days=7)).timestamp())

    class FakeSubscriptions:
        def update(self, subscription_id, params):
            assert subscription_id == "sub_trial"
            assert params == {"cancel_at_period_end": True}
            return {
                "cancel_at_period_end": True,
                "current_period_end": future_timestamp,
                "trial_end": future_timestamp,
            }

    fake_client = SimpleNamespace(v1=SimpleNamespace(subscriptions=FakeSubscriptions()))
    monkeypatch.setattr(billing_service.stripe, "StripeClient", lambda _key: fake_client)
    monkeypatch.setattr(
        billing_api,
        "get_settings",
        lambda: Settings(billing_enabled=True, stripe_secret_key="sk_test"),
    )
    async with session_factory() as session:
        session.add(
            WorkspaceBilling(
                workspace_id=workspace.id,
                stripe_subscription_id="sub_trial",
                plan_key="starter",
                subscription_status="trialing",
                trial_ends_at=datetime.fromtimestamp(future_timestamp, UTC),
                current_period_ends_at=datetime.fromtimestamp(future_timestamp, UTC),
                trial_reminder_at=datetime.now(UTC),
            )
        )
        await session.commit()

    response = await client.post(
        f"/api/v1/w/{workspace.slug}/billing/subscription/cancel",
    )

    assert response.status_code == 200
    assert response.json()["cancel_at_period_end"] is True
    async with session_factory() as session:
        billing = await session.get(WorkspaceBilling, workspace.id)
        assert billing is not None
        assert billing.cancel_at_period_end is True
    overview = await client.get(f"/api/v1/w/{workspace.slug}/billing")
    assert overview.status_code == 200
    assert overview.json()["trial_reminder_due"] is False


@pytest.mark.asyncio
async def test_paid_invoices_keep_tax_as_a_separate_line(authorized_api_client, monkeypatch):
    client, session_factory = authorized_api_client
    workspace = await make_owner(session_factory, "invoice-workspace")

    class FakeInvoices:
        def list(self, params):
            assert params == {"customer": "cus_invoice", "status": "paid", "limit": 12}
            return {
                "data": [
                    {
                        "id": "in_paid",
                        "number": "AG-1001",
                        "created": 2_000_000_000,
                        "currency": "usd",
                        "subtotal_excluding_tax": 8700,
                        "total_tax_amounts": [
                            {
                                "amount": 696,
                                "tax_rate": {"display_name": "Sales tax"},
                            }
                        ],
                        "total": 9396,
                        "hosted_invoice_url": "https://invoice.stripe.test/in_paid",
                    }
                ]
            }

    fake_client = SimpleNamespace(v1=SimpleNamespace(invoices=FakeInvoices()))
    monkeypatch.setattr(billing_service.stripe, "StripeClient", lambda _key: fake_client)
    monkeypatch.setattr(
        billing_api,
        "get_settings",
        lambda: Settings(billing_enabled=True, stripe_secret_key="sk_test"),
    )
    async with session_factory() as session:
        session.add(
            WorkspaceBilling(
                workspace_id=workspace.id,
                stripe_customer_id="cus_invoice",
                stripe_subscription_id="sub_invoice",
                plan_key="team",
                subscription_status="active",
            )
        )
        await session.commit()

    response = await client.get(f"/api/v1/w/{workspace.slug}/billing")

    assert response.status_code == 200
    invoice = response.json()["invoices"][0]
    assert invoice["subtotal_cents"] == 8700
    assert invoice["tax_cents"] == 696
    assert invoice["tax_lines"] == [{"label": "Sales tax", "amount_cents": 696}]
    assert invoice["total_cents"] == 9396


@pytest.mark.asyncio
async def test_trial_reminder_and_payment_failure_webhooks_are_idempotent(api_client):
    _, session_factory = api_client
    workspace, _ = await add_workspace(session_factory, "webhook-workspace")
    trial_end = int((datetime.now(UTC) + timedelta(days=3)).timestamp())
    async with session_factory() as session:
        session.add(
            WorkspaceBilling(
                workspace_id=workspace.id,
                stripe_customer_id="cus_webhook",
                stripe_subscription_id="sub_webhook",
                plan_key="team",
                subscription_status="trialing",
            )
        )
        await session.commit()

    trial_event = {
        "id": "evt_trial_reminder",
        "type": "customer.subscription.trial_will_end",
        "data": {
            "object": {
                "id": "sub_webhook",
                "customer": "cus_webhook",
                "status": "trialing",
                "trial_end": trial_end,
            }
        },
    }
    async with session_factory() as session:
        assert await billing_service.process_webhook_event(session, trial_event) is True
        assert await billing_service.process_webhook_event(session, trial_event) is False

    payment_failed_event = {
        "id": "evt_payment_failed",
        "type": "invoice.payment_failed",
        "data": {
            "object": {
                "customer": "cus_webhook",
                "last_payment_error": {"decline_code": "insufficient_funds"},
            }
        },
    }
    async with session_factory() as session:
        assert await billing_service.process_webhook_event(session, payment_failed_event) is True

    async with session_factory() as session:
        billing = await session.get(WorkspaceBilling, workspace.id)
        assert billing is not None
        assert billing.trial_reminder_at is not None
        assert billing.payment_failed_at is not None
        assert billing.payment_failure_reason == "The card does not have enough available funds."
        events = (await session.scalars(select(StripeWebhookEvent))).all()
        assert len(events) == 2


@pytest.mark.asyncio
async def test_stripe_webhook_verifies_raw_payload_before_processing(api_client, monkeypatch):
    client, _ = api_client
    event = {"id": "evt_raw_signature", "type": "unhandled.event", "data": {"object": {}}}

    def construct_event(*, payload, sig_header, secret):
        assert payload == b'{"raw":"payload"}'
        assert sig_header == "sig_test"
        assert secret == "whsec_test"
        return event

    monkeypatch.setattr(billing_api.stripe.Webhook, "construct_event", construct_event)
    monkeypatch.setattr(
        billing_api,
        "get_settings",
        lambda: Settings(billing_enabled=True, stripe_webhook_secret="whsec_test"),
    )

    response = await client.post(
        "/api/v1/webhooks/stripe",
        content=b'{"raw":"payload"}',
        headers={"Stripe-Signature": "sig_test", "Content-Type": "application/json"},
    )

    assert response.status_code == 200
    assert response.json() == {"received": True, "processed": True}

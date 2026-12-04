from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict

BillingPlanKey = Literal["starter", "team", "agency"]


class BillingCheckoutCreate(BaseModel):
    plan_key: BillingPlanKey


class BillingCheckoutRead(BaseModel):
    checkout_url: str


class BillingTaxLineRead(BaseModel):
    label: str
    amount_cents: int


class BillingInvoiceRead(BaseModel):
    id: str
    number: str | None
    created_at: datetime
    currency: str
    subtotal_cents: int
    tax_cents: int
    tax_lines: list[BillingTaxLineRead]
    total_cents: int
    hosted_invoice_url: str | None


class BillingOverviewRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    plan_key: BillingPlanKey | None
    plan_name: str | None
    monthly_price_cents: int | None
    subscription_status: str | None
    trial_ends_at: datetime | None
    current_period_ends_at: datetime | None
    cancel_at_period_end: bool
    trial_reminder_due: bool
    payment_failed_at: datetime | None
    payment_failure_reason: str | None
    pending_plan_key: BillingPlanKey | None
    checkout_url: str | None
    invoices: list[BillingInvoiceRead]


class BillingCancellationRead(BaseModel):
    cancel_at_period_end: bool
    current_period_ends_at: datetime | None
    trial_ends_at: datetime | None


class BillingPortalRead(BaseModel):
    portal_url: str

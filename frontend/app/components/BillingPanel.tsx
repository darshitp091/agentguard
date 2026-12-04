"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { ArrowUpRight, CreditCard, ExternalLink, Receipt, ShieldCheck } from "lucide-react";
import { billingPlans, type BillingPlanKey } from "../lib/billing-plans";
import { usePrivateApiAccess } from "../lib/use-private-api-access";

interface Invoice {
  id: string;
  number: string | null;
  created_at: string;
  currency: string;
  subtotal_cents: number;
  tax_cents: number;
  tax_lines: { label: string; amount_cents: number }[];
  total_cents: number;
  hosted_invoice_url: string | null;
}

interface BillingOverview {
  plan_key: BillingPlanKey | null;
  plan_name: string | null;
  monthly_price_cents: number | null;
  subscription_status: string | null;
  trial_ends_at: string | null;
  current_period_ends_at: string | null;
  cancel_at_period_end: boolean;
  trial_reminder_due: boolean;
  payment_failed_at: string | null;
  payment_failure_reason: string | null;
  pending_plan_key: BillingPlanKey | null;
  checkout_url: string | null;
  invoices: Invoice[];
}

interface CheckoutResponse {
  checkout_url: string;
}

interface PortalResponse {
  portal_url: string;
}

const API_BASE = getApiBase();
const billingEnabled = process.env.NEXT_PUBLIC_BILLING_ENABLED === "true";

function getApiBase() {
  const configuredBase = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";
  const base = configuredBase.replace(/\/+$/, "");
  return base.endsWith("/api/v1") ? base : `${base}/api/v1`;
}

function formatMoney(cents: number, currency = "usd") {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: currency.toUpperCase(),
  }).format(cents / 100);
}

function formatDate(value: string | null) {
  return value
    ? new Intl.DateTimeFormat("en-US", { dateStyle: "long" }).format(new Date(value))
    : "Not available";
}

function getErrorMessage(payload: unknown, fallback: string) {
  if (
    typeof payload === "object" &&
    payload !== null &&
    "detail" in payload &&
    typeof payload.detail === "string"
  ) {
    return payload.detail;
  }
  return fallback;
}

export function BillingPanel({ workspaceSlug }: { workspaceSlug: string }) {
  const { getToken } = usePrivateApiAccess();
  const [overview, setOverview] = useState<BillingOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [error, setError] = useState("");

  const apiRequest = useCallback(
    async <T,>(path: string, method = "GET", body?: unknown): Promise<T> => {
      const token = await getToken();
      if (!token) throw new Error("Your session has expired. Sign in again to manage billing.");
      const response = await fetch(`${API_BASE}/w/${workspaceSlug}/billing${path}`, {
        method,
        headers: {
          Authorization: `Bearer ${token}`,
          ...(body ? { "Content-Type": "application/json" } : {}),
        },
        ...(body ? { body: JSON.stringify(body) } : {}),
      });
      const payload: unknown = await response.json();
      if (!response.ok) {
        throw new Error(getErrorMessage(payload, "Billing could not be loaded. Try again."));
      }
      return payload as T;
    },
    [getToken, workspaceSlug],
  );

  const refresh = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      setOverview(await apiRequest<BillingOverview>(""));
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Billing could not be loaded. Try again.",
      );
    } finally {
      setLoading(false);
    }
  }, [apiRequest]);

  useEffect(() => {
    if (!billingEnabled) return;
    let active = true;
    apiRequest<BillingOverview>("")
      .then((result) => {
        if (active) setOverview(result);
      })
      .catch((requestError: unknown) => {
        if (active) {
          setError(
            requestError instanceof Error
              ? requestError.message
              : "Billing could not be loaded. Try again.",
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [apiRequest]);

  async function startCheckout(planKey: BillingPlanKey) {
    setBusyAction(planKey);
    setError("");
    try {
      const result = await apiRequest<CheckoutResponse>("/checkout", "POST", {
        plan_key: planKey,
      });
      window.location.assign(result.checkout_url);
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Checkout could not start. Try again.",
      );
      setBusyAction(null);
    }
  }

  async function cancelSubscription(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (
      !window.confirm(
        "Cancel this subscription at the end of its current period? You will not be charged after the trial if cancellation is scheduled before it ends.",
      )
    ) {
      return;
    }
    setBusyAction("cancel");
    setError("");
    try {
      await apiRequest("/subscription/cancel", "POST");
      await refresh();
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Cancellation could not be scheduled. Try again.",
      );
    } finally {
      setBusyAction(null);
    }
  }

  async function openBillingPortal() {
    setBusyAction("portal");
    setError("");
    try {
      const result = await apiRequest<PortalResponse>("/portal", "POST");
      window.location.assign(result.portal_url);
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Billing management could not be opened. Try again.",
      );
      setBusyAction(null);
    }
  }

  const hasSubscription = Boolean(
    overview?.subscription_status &&
      ["active", "trialing", "past_due", "incomplete", "unpaid"].includes(
        overview.subscription_status,
      ),
  );

  if (!billingEnabled) {
    return (
      <section className="settings-card billing-card" aria-labelledby="billing-heading">
        <div className="settings-card-heading">
          <div>
            <h2 id="billing-heading">Billing</h2>
            <p>Billing is paused while payment-provider setup is pending.</p>
          </div>
          <span className="billing-heading-icon" aria-hidden="true"><CreditCard size={16} /></span>
        </div>
        <p className="billing-state" role="status">
          No checkout or subscription charges are available right now.
        </p>
      </section>
    );
  }

  return (
    <section className="settings-card billing-card" aria-labelledby="billing-heading">
      <div className="settings-card-heading">
        <div>
          <h2 id="billing-heading">Billing</h2>
          <p>Manage your plan, trial, payment method, and invoices.</p>
        </div>
        <span className="billing-heading-icon" aria-hidden="true"><CreditCard size={16} /></span>
      </div>

      {loading ? (
        <div className="billing-state" role="status">Loading billing details…</div>
      ) : error && !overview ? (
        <div className="billing-state billing-error" role="alert">
          <p>{error}</p>
          <button className="button button-quiet" onClick={() => void refresh()} type="button">
            Try again
          </button>
        </div>
      ) : overview ? (
        <>
          {error && <p className="billing-inline-error" role="alert">{error}</p>}

          {overview.trial_reminder_due && overview.subscription_status === "trialing" && (
            <div className="billing-notice billing-notice-warning" role="status">
              <b>Your trial is ending soon.</b>
              <span>
                {overview.monthly_price_cents === null
                  ? `Your card will be charged for the selected plan plus applicable tax unless you cancel before ${formatDate(overview.trial_ends_at)}.`
                  : `Your card will be charged ${overview.plan_name} at ${formatMoney(overview.monthly_price_cents)} per month, plus applicable tax, unless you cancel before ${formatDate(overview.trial_ends_at)}.`}
              </span>
            </div>
          )}

          {overview.payment_failed_at && (
            <div className="billing-notice billing-notice-warning" role="alert">
              <b>A subscription payment failed.</b>
              <span>
                {overview.payment_failure_reason ?? "The payment method could not be charged."}{" "}
                AgentGuard has not changed your workspace access. Update your payment method to
                avoid an interruption to your subscription.
              </span>
              <button
                className="button button-quiet"
                disabled={busyAction !== null}
                onClick={() => void openBillingPortal()}
                type="button"
              >
                {busyAction === "portal" ? "Opening…" : "Update payment method"}
                <ExternalLink size={13} />
              </button>
            </div>
          )}

          {overview.checkout_url && (
            <div className="billing-notice" role="status">
              <span>
                Checkout for the {overview.pending_plan_key ?? "selected"} plan has not been
                completed.
              </span>
              <a className="button button-quiet" href={overview.checkout_url}>
                Continue checkout <ArrowUpRight size={13} />
              </a>
            </div>
          )}

          {hasSubscription ? (
            <div className="billing-current-plan">
              <div className="billing-plan-summary">
                <span className="billing-plan-mark"><ShieldCheck size={16} /></span>
                <div>
                  <span className="billing-kicker">Current plan</span>
                  <h3>{overview.plan_name ?? "Subscription"}</h3>
                </div>
                <span
                  className={`billing-status${
                    ["past_due", "unpaid", "incomplete"].includes(
                      overview.subscription_status ?? "",
                    )
                      ? " billing-status-warning"
                      : ""
                  }`}
                >
                  {overview.subscription_status?.replaceAll("_", " ")}
                </span>
              </div>
              <div className="billing-details-grid">
                <div>
                  <span>Plan price</span>
                  <b>
                    {overview.monthly_price_cents === null
                      ? "—"
                      : `${formatMoney(overview.monthly_price_cents)} / month`}
                  </b>
                </div>
                <div>
                  <span>{overview.subscription_status === "trialing" ? "Trial ends" : "Current period ends"}</span>
                  <b>{formatDate(overview.trial_ends_at ?? overview.current_period_ends_at)}</b>
                </div>
                <div>
                  <span>Tax</span>
                  <b>Calculated at checkout and shown separately</b>
                </div>
              </div>
              {overview.cancel_at_period_end ? (
                <p className="billing-cancelled-state">
                  Cancellation is scheduled. Your plan remains active until{" "}
                  {formatDate(overview.trial_ends_at ?? overview.current_period_ends_at)}.
                </p>
              ) : (
                <form className="billing-cancel-form" onSubmit={cancelSubscription}>
                  <p>
                    Cancel anytime before your trial ends to avoid the first charge. Cancellation
                    takes effect at the end of the current period.
                  </p>
                  <button
                    className="button button-quiet billing-cancel-button"
                    disabled={busyAction !== null}
                    type="submit"
                  >
                    {busyAction === "cancel" ? "Scheduling cancellation…" : "Cancel subscription"}
                  </button>
                </form>
              )}
            </div>
          ) : (
            <div className="billing-plan-picker">
              <div className="billing-empty-intro">
                <span>No active subscription</span>
                <p>Choose a plan to start a 7-day trial. A card is required before the trial begins.</p>
              </div>
              <div className="billing-plan-options">
                {billingPlans.map((plan) => (
                  <article className="billing-plan-option" key={plan.key}>
                    <div className="billing-plan-option-top">
                      <h3>{plan.name}</h3>
                      <b>{formatMoney(plan.monthlyPrice * 100)}<small> / month</small></b>
                    </div>
                    <p>{plan.audience}</p>
                    <p className="billing-trial-copy">
                      7-day free trial, card required. Then {formatMoney(plan.monthlyPrice * 100)}
                      /month + applicable tax. Cancel anytime before the trial ends.
                    </p>
                    <button
                      className="button button-primary"
                      disabled={
                        busyAction !== null ||
                        (overview.pending_plan_key !== null &&
                          overview.pending_plan_key !== plan.key)
                      }
                      onClick={() => void startCheckout(plan.key)}
                      type="button"
                    >
                      {busyAction === plan.key
                        ? "Opening secure checkout…"
                        : overview.pending_plan_key === plan.key
                          ? `Continue ${plan.name} checkout`
                          : `Start ${plan.name} trial`}
                    </button>
                  </article>
                ))}
              </div>
              <p className="billing-security-note">
                <ShieldCheck size={13} /> Payments are processed securely by Stripe. Tax is
                calculated by location and itemized on invoices.
              </p>
            </div>
          )}

          {overview.invoices.length > 0 && (
            <div className="billing-invoices">
              <div className="billing-invoices-heading">
                <h3><Receipt size={15} /> Paid invoices</h3>
                <span>Plan price and tax shown separately</span>
              </div>
              <div className="billing-invoice-list">
                {overview.invoices.map((invoice) => (
                  <article className="billing-invoice" key={invoice.id}>
                    <div className="billing-invoice-top">
                      <div>
                        <b>{invoice.number ? `Invoice ${invoice.number}` : "Paid invoice"}</b>
                        <span>{formatDate(invoice.created_at)}</span>
                      </div>
                      {invoice.hosted_invoice_url && (
                        <a
                          aria-label={`Open invoice ${invoice.number ?? invoice.id}`}
                          href={invoice.hosted_invoice_url}
                          rel="noreferrer"
                          target="_blank"
                        >
                          View <ExternalLink size={12} />
                        </a>
                      )}
                    </div>
                    <div className="billing-invoice-lines">
                      <span>Plan subtotal</span><b>{formatMoney(invoice.subtotal_cents, invoice.currency)}</b>
                      {invoice.tax_lines.length > 0
                        ? invoice.tax_lines.map((line, index) => (
                            <span className="billing-tax-line" key={`${invoice.id}-tax-${index}`}>
                              {line.label}<b>{formatMoney(line.amount_cents, invoice.currency)}</b>
                            </span>
                          ))
                        : <span className="billing-tax-line">Applicable tax<b>{formatMoney(invoice.tax_cents, invoice.currency)}</b></span>}
                      <span className="billing-invoice-total">Total paid<b>{formatMoney(invoice.total_cents, invoice.currency)}</b></span>
                    </div>
                  </article>
                ))}
              </div>
            </div>
          )}
          {hasSubscription && overview.invoices.length === 0 && (
            <p className="billing-no-invoices">
              Paid invoices will appear here after your first successful charge.
            </p>
          )}
        </>
      ) : null}
    </section>
  );
}

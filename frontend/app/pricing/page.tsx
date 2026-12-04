import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Check } from "lucide-react";
import { MarketingShell } from "../components/MarketingShell";
import { PublicNotice, PublicPageHeader } from "../components/PublicPage";
import { RevealSection } from "../components/PublicMotion";
import { billingPlans, TRIAL_DAYS } from "../lib/billing-plans";

const billingEnabled = process.env.NEXT_PUBLIC_BILLING_ENABLED === "true";

export const metadata: Metadata = {
  title: "Pricing | AgentGuard",
  description:
    "AgentGuard billing is currently paused while payment-provider verification is pending.",
};

export default function PricingPage() {
  return (
    <MarketingShell>
      <div className="public-page pricing-page">
        <PublicPageHeader
          eyebrow="PRICING"
          title={billingEnabled ? "One clear trial, then straightforward monthly billing." : "Billing is temporarily paused."}
          description={billingEnabled
            ? "Every plan starts with a 7-day free trial. A card is required up front; the selected plan is charged automatically when the trial ends, plus applicable tax."
            : "Paid plans will be available after payment-provider setup and verification."}
        />
        {billingEnabled ? (
          <>
            <RevealSection>
              <PublicNotice title="Checkout requires a configured payment provider">
                <p>Checkout remains unavailable until the selected payment provider is configured and verified.</p>
              </PublicNotice>
            </RevealSection>
            <RevealSection className="pricing-grid" aria-label="Draft plan lineup">
              {billingPlans.map((plan, index) => (
                <article className={index === 1 ? "pricing-plan pricing-plan-featured" : "pricing-plan"} key={plan.name}>
                  <p className="eyebrow">MONTHLY PLAN</p>
                  <h2>{plan.name}</h2>
                  <p className="pricing-audience">{plan.audience}</p>
                  <p className="pricing-monthly-price">
                    <strong>${plan.monthlyPrice}</strong><span>/month</span>
                  </p>
                  <p className="pricing-trial">{TRIAL_DAYS}-day free trial, card required</p>
                  <p className="pricing-subscription-terms">
                    Then ${plan.monthlyPrice}/month + applicable tax, cancel anytime before trial ends.
                  </p>
                  <ul>
                    <li><Check size={14} /> Card collected before the {TRIAL_DAYS}-day trial starts</li>
                    <li><Check size={14} /> Monthly charge begins automatically after the trial</li>
                    <li><Check size={14} /> Tax calculated by location and shown as a separate line</li>
                    <li><Check size={14} /> Cancel before the trial ends to avoid the first charge</li>
                  </ul>
                </article>
              ))}
            </RevealSection>
          </>
        ) : (
          <RevealSection>
            <PublicNotice title="No paid plans are available yet">
              <p>Billing is disabled. No payment methods will be collected and no subscription charges can occur.</p>
            </PublicNotice>
          </RevealSection>
        )}
        <div className="public-action-row">
          <Link className="button button-primary" href="/contact">
            Contact us about launch <ArrowRight size={15} />
          </Link>
          <Link className="text-link" href="/docs">Read the preview guide</Link>
        </div>
      </div>
    </MarketingShell>
  );
}

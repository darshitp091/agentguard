import type { Metadata } from "next";
import { LegalDraft } from "../components/LegalDraft";

export const metadata: Metadata = {
  title: "Terms of Service — Draft | AgentGuard",
  description: "Draft terms placeholder. Not approved for use.",
  robots: { index: false, follow: false },
};

export default function TermsPage() {
  return (
    <LegalDraft
      title="Terms of Service"
      description="A draft outline of topics that must be resolved before AgentGuard offers a production service."
      sections={[
        {
          heading: "Provider and service",
          body: "The contracting legal entity, service description, and effective date have not been supplied. These details must be completed and reviewed before publication.",
        },
        {
          heading: "Accounts and workspaces",
          body: "Eligibility, account responsibilities, workspace administration, and acceptable-use terms require product and legal review.",
        },
        {
          heading: "Plans, fees, and billing",
          body: "The current monthly plan prices are Starter $27, Team $87, and Agency $237, plus applicable tax. Each plan includes a 7-day trial with a card required before it begins; the selected plan is charged automatically when the trial ends unless canceled before then. Tax is calculated based on customer location and shown separately. Checkout requires Stripe to be configured and is launched by a workspace owner from Settings. Refunds, usage limits, and final payment terms still require review.",
        },
        {
          heading: "Availability and liability",
          body: "Service availability, support commitments, warranties, liability limits, termination, and dispute terms must be drafted by qualified counsel for the applicable jurisdiction.",
        },
        {
          heading: "Governing law and contact",
          body: "Governing jurisdiction and the legal notice address are not configured. Do not rely on this draft as an agreement.",
        },
      ]}
    />
  );
}

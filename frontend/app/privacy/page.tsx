import type { Metadata } from "next";
import { LegalDraft } from "../components/LegalDraft";

export const metadata: Metadata = {
  title: "Privacy Notice — Draft | AgentGuard",
  description: "Draft privacy notice placeholder. Not approved for use.",
  robots: { index: false, follow: false },
};

export default function PrivacyPage() {
  return (
    <LegalDraft
      title="Privacy Notice"
      description="A draft outline of privacy topics that must be confirmed before AgentGuard handles customer data."
      sections={[
        {
          heading: "Controller and contact",
          body: "The responsible legal entity, privacy contact, and applicable regional representatives have not been supplied.",
        },
        {
          heading: "Data collected and purposes",
          body: "The categories of account, workspace, usage, support, and agent-execution data—and the purposes and legal bases for processing each—must be confirmed against the implemented product.",
        },
        {
          heading: "Retention and deletion",
          body: "Retention periods, deletion behavior, backups, and customer-request procedures have not been finalized. No retention commitment is made by this draft.",
        },
        {
          heading: "Subprocessors and transfers",
          body: "Hosting regions, service providers, subprocessors, international transfers, and related safeguards must be documented before launch.",
        },
        {
          heading: "Individual rights and security",
          body: "Applicable privacy rights, request procedures, security practices, incident notices, and complaint channels require legal and operational review.",
        },
      ]}
    />
  );
}

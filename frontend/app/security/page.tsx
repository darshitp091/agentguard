import type { Metadata } from "next";
import { Check, CircleHelp } from "lucide-react";
import { MarketingShell } from "../components/MarketingShell";
import { PublicNotice, PublicPageHeader } from "../components/PublicPage";
import { RevealSection } from "../components/PublicMotion";

export const metadata: Metadata = {
  title: "Security | AgentGuard",
  description: "Current security and privacy status for the AgentGuard product preview.",
};

const statusItems = [
  {
    title: "Workspace event ingestion",
    detail: "Workspace APIs support event ingestion using an ingestion key or authenticated workspace access. Public product examples use sample data.",
    icon: Check,
  },
  {
    title: "Workspace access checks",
    detail: "Workspace data endpoints require an authenticated user and verified workspace membership. Tenant isolation still requires independent security review.",
    icon: Check,
  },
  {
    title: "Production readiness is not claimed",
    detail: "Deployment controls, incident commitments, certifications and data-retention terms still require review.",
    icon: CircleHelp,
  },
];

export default function SecurityPage() {
  return (
    <MarketingShell>
      <div className="public-page">
        <PublicPageHeader
          eyebrow="SECURITY AND PRIVACY"
          title="A clear account of security in the preview."
          description="Security details should be verifiable, not implied. This page describes the current product boundary and avoids claims about controls that have not been independently reviewed."
        />
        <PublicNotice title="Do not submit production data to this preview" tone="warning">
          <p>
            Workspace features are in preview and have not completed independent security review.
            Keep credentials, personal data, customer content and confidential traces out of it.
          </p>
        </PublicNotice>
        <RevealSection className="security-status-list" aria-label="Current product status">
          {statusItems.map(({ title, detail, icon: Icon }) => (
            <article key={title}>
              <span className="security-status-icon"><Icon size={16} /></span>
              <div><h2>{title}</h2><p>{detail}</p></div>
            </article>
          ))}
        </RevealSection>
        <p className="public-footnote">
          The security and privacy documentation is in progress. No certification, compliance
          status or production service-level commitment is represented here.
        </p>
      </div>
    </MarketingShell>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { MarketingShell } from "../components/MarketingShell";
import { PublicNotice, PublicPageHeader } from "../components/PublicPage";
import { IntegrationCatalog } from "../components/IntegrationCatalog";

export const metadata: Metadata = {
  title: "Integrations | AgentGuard",
  description: "Preview AgentGuard's Python and TypeScript SDKs and agent framework adapters.",
};

export default function IntegrationsPage() {
  return (
    <MarketingShell>
      <div className="public-page">
        <PublicPageHeader
          eyebrow="INTEGRATIONS"
          title="Instrument agent workflows without shipping prompts."
          description="Use framework callbacks, event hooks, or the SDKs to send task-level usage and tool metadata to a workspace."
        />
        <PublicNotice title="SDK integrations are in preview" tone="warning">
          <p>
            Source adapters are available for the frameworks below. The SDK core has local
            tests, but each framework version and live backend connection still needs
            deployment-specific validation.
          </p>
        </PublicNotice>
        <IntegrationCatalog />
        <div className="public-action-row">
          <p>Provider helpers read returned token usage; they are not automatic provider-side proxies.</p>
          <Link className="text-link" href="/docs/framework-guides">
            Read framework setup <ArrowUpRight size={14} />
          </Link>
        </div>
      </div>
    </MarketingShell>
  );
}

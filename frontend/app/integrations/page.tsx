import type { Metadata } from "next";
import Link from "next/link";
import { ArrowUpRight, Braces, Code2 } from "lucide-react";
import { MarketingShell } from "../components/MarketingShell";
import { PublicNotice, PublicPageHeader } from "../components/PublicPage";
import { RevealSection } from "../components/PublicMotion";

export const metadata: Metadata = {
  title: "Integrations | AgentGuard",
  description: "Preview AgentGuard's Python and TypeScript SDKs and agent framework adapters.",
};

const frameworks = [
  { name: "LangChain", status: "Python callback adapter" },
  { name: "LangGraph", status: "Python callback adapter" },
  { name: "CrewAI", status: "Python event listener" },
  { name: "AutoGen", status: "Python event handler" },
  { name: "OpenAI Agents SDK", status: "Python + TypeScript tracing" },
  { name: "Custom agent workflows", status: "Python + TypeScript SDKs" },
];

const providers = [
  { name: "OpenAI", status: "Usage metadata helper" },
  { name: "Azure OpenAI", status: "Usage metadata helper" },
  { name: "Anthropic", status: "Usage metadata helper" },
  { name: "Google Gemini / Vertex", status: "Usage metadata helper" },
  { name: "OpenAI-compatible APIs", status: "Usage metadata helper" },
];

function IntegrationList({
  items,
}: Readonly<{ items: { name: string; status: string }[] }>) {
  return (
    <ul className="integration-list">
      {items.map((item) => (
        <li key={item.name}>
          <span>{item.name}</span>
          <span className="integration-status">{item.status}</span>
        </li>
      ))}
    </ul>
  );
}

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
        <div className="integration-columns">
          <RevealSection className="integration-group">
            <div className="integration-group-heading">
              <div><p className="eyebrow">FRAMEWORKS</p><h2>Agent orchestration</h2></div>
              <Code2 size={17} aria-hidden="true" />
            </div>
            <IntegrationList items={frameworks} />
          </RevealSection>
          <RevealSection className="integration-group">
            <div className="integration-group-heading">
              <div><p className="eyebrow">MODEL SOURCES</p><h2>Usage capture methods</h2></div>
              <Braces size={17} aria-hidden="true" />
            </div>
            <IntegrationList items={providers} />
          </RevealSection>
        </div>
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

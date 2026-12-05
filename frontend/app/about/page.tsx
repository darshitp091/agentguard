import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { MarketingShell } from "../components/MarketingShell";
import { PublicPageHeader } from "../components/PublicPage";
import { FlowConnector, RevealSection } from "../components/PublicMotion";

export const metadata: Metadata = {
  title: "About | AgentGuard",
  description: "AgentGuard helps engineering teams understand the cost of completed AI-agent work.",
};

export default function AboutPage() {
  return (
    <MarketingShell>
      <div className="public-page">
        <PublicPageHeader
          eyebrow="ABOUT AGENTGUARD"
          title="Measure the work your agents finish."
          description="AgentGuard is being built for teams that need to connect AI-agent usage with the outcomes those agents are asked to deliver."
        />
        <RevealSection className="about-story">
          <div className="about-statement">
            <p>
              A model call is a useful unit for provider billing. It is not always a useful unit
              for understanding what a workflow accomplished. A single task may use multiple
              models, call tools, retry after failures and still not complete.
            </p>
            <p>
              AgentGuard’s product direction is to make the full execution legible, with
              cost-per-completed-task as the central measure. Workspace features support event
              ingestion and task-cost views; public product examples use sample data. The service
              remains in preview.
            </p>
            <Link className="text-link" href="/product">See the product direction <ArrowRight size={14} /></Link>
          </div>
          <div className="about-flow" aria-hidden="true">
            <span className="about-flow-caption">One execution</span>
            <div className="about-flow-diagram">
              <div className="about-flow-events"><span>Model calls</span><span>Tools</span><span>Retries</span></div>
              <FlowConnector className="about-flow-connector" />
              <div className="about-flow-task"><span>Completed</span><strong>Task</strong></div>
            </div>
          </div>
        </RevealSection>
      </div>
    </MarketingShell>
  );
}

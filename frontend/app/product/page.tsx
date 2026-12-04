import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Check, GitBranch, Layers3, RotateCcw } from "lucide-react";
import { MarketingShell } from "../components/MarketingShell";
import { CatiExplainer } from "../components/CatiExplainer";
import { PublicPageHeader } from "../components/PublicPage";
import { RevealSection } from "../components/PublicMotion";

export const metadata: Metadata = {
  title: "Product | AgentGuard",
  description: "Understand the full cost of an AI-agent task, including its model calls, tools and retries.",
};

const runSteps = [
  { icon: Layers3, name: "Model call", detail: "Planning · 1,840 input / 420 output tokens", cost: "$0.1124" },
  { icon: GitBranch, name: "Tool call", detail: "Search index · completed", cost: "$0.0180" },
  { icon: RotateCcw, name: "Retry", detail: "Validation failed · second attempt", cost: "$0.0180" },
  { icon: Layers3, name: "Model call", detail: "Final response · completed", cost: "$0.1347" },
];

export default function ProductPage() {
  return (
    <MarketingShell>
      <div className="public-page">
        <PublicPageHeader
          eyebrow="PRODUCT"
          title="A task has a cost beyond its last model call."
          description="AgentGuard groups supported execution events into task-level cost records, helping engineering and finance teams see the cost of the whole unit of work."
        />
        <RevealSection className="product-showcase" aria-labelledby="sample-run-title">
          <div className="product-showcase-copy">
            <p className="eyebrow">ILLUSTRATIVE TRACE · SAMPLE VALUES</p>
            <h2 id="sample-run-title">See the work behind the result.</h2>
            <p>
              One completed task can include planning, tools, retries and a final answer.
              The example below shows the kind of run detail the product is being built to
              make understandable.
            </p>
            <Link className="button button-primary" href="/pricing">
              View plans <ArrowRight size={15} />
            </Link>
          </div>
          <div className="product-run" aria-label="Illustrative task cost breakdown">
            {runSteps.map(({ icon: Icon, name, detail, cost }) => (
              <div className="product-run-step" key={`${name}-${detail}`}>
                <span className="product-run-icon"><Icon size={15} /></span>
                <span className="product-run-detail"><strong>{name}</strong><small>{detail}</small></span>
                <b>{cost}</b>
              </div>
            ))}
            <div className="product-run-total">
              <span><Check size={14} /> Completed task</span>
              <strong>$0.2831</strong>
            </div>
          </div>
        </RevealSection>
        <RevealSection className="public-feature-list" aria-label="Product principles">
          <article>
            <span className="feature-number">01</span>
            <h2>Count the full execution</h2>
            <p>Include model, tool, retry, and model-switch costs in one task total, as measured in workspace currency, by grouping events with the same task reference.</p>
          </article>
          <article>
            <span className="feature-number">02</span>
            <h2>Compare work that matters</h2>
            <p>Compare workflow volumes, as measured by tracked task counts, by reviewing per-workflow task aggregates.</p>
          </article>
          <article>
            <span className="feature-number">03</span>
            <h2>Explain changes</h2>
            <p>Inspect recorded daily cost, as measured for tasks with completion timestamps, by grouping task totals by completion date.</p>
          </article>
        </RevealSection>
        <RevealSection className="marketing-explainer" aria-labelledby="product-cati-heading">
          <div className="landing-section-heading">
            <p className="eyebrow">HOW IT WORKS</p>
            <h2 id="product-cati-heading">From execution event to task-level total.</h2>
          </div>
          <CatiExplainer impact="The illustrative trace totals $0.2831, including a $0.1347 final model call and earlier model, tool, and retry costs. This is sample data, not a customer result." />
        </RevealSection>
        <p className="public-footnote">
          The four-step trace and its prices are illustrative, not customer data. Live task costs
          use provider-reported amounts only; estimates from unverified model prices are disabled.
        </p>
      </div>
    </MarketingShell>
  );
}

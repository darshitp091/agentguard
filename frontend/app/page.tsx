import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import {
  Activity,
  Bell,
  GitBranch,
  Layers3,
  ListChecks,
  ShieldCheck,
} from "lucide-react";
import { MarketingShell } from "./components/MarketingShell";
import { CountUp, FlowConnector, RevealSection } from "./components/PublicMotion";
import { TaskCostPreview } from "./components/TaskCostPreview";
import { billingPlans } from "./lib/billing-plans";
import dashboardScreenshot from "../screenshots/pages/w-atlas-research-dashboard.png";

export const metadata: Metadata = {
  title: "AgentGuard — Cost per completed AI task",
  description: "Understand the recorded cost of completed AI-agent tasks, including retries and tool calls.",
};

const features = [
  {
    icon: Layers3,
    title: "Cost per completed task",
    text: "Group recorded costs by completed task to see what the work actually costs.",
  },
  {
    icon: GitBranch,
    title: "Workflow comparisons",
    text: "Compare workflow costs in one view to find where to investigate.",
  },
  {
    icon: ListChecks,
    title: "Task-level history",
    text: "Follow model calls, tools and retries within a task to understand its recorded cost.",
  },
  {
    icon: Bell,
    title: "Cost-drift alerts",
    text: "See sustained increases in task cost in your workspace so you can investigate.",
  },
  {
    icon: ShieldCheck,
    title: "Private workspaces",
    text: "Keep workflow records scoped to workspace members so teams can work separately.",
  },
];

const questions = [
  {
    question: "How is cost calculated?",
    answer: "AgentGuard groups provider-reported event costs by task. Events without a reported cost remain unpriced and are excluded from fully priced task aggregates.",
  },
  {
    question: "How do I connect an agent?",
    answer: "Create a workspace ingestion key, then send events through the API or the Python or TypeScript SDK. Framework adapters are previews and need version-specific testing.",
  },
  {
    question: "Who can see workspace data?",
    answer: "Workspace API requests require an authenticated member. Tenant isolation still requires independent security review before launch.",
  },
  {
    question: "What does it cost?",
    answer: "Billing is paused while payment-provider setup is pending. The plan names below are drafts, not available subscriptions.",
  },
  {
    question: "How long does setup take?",
    answer: "Setup depends on your agent framework and the usage data you can provide. The quickstart walks through creating a key and sending the first events.",
  },
];

export default function HomePage() {
  return (
    <MarketingShell>
      <section className="marketing-hero">
        <div className="hero-copy">
          <h1>Know what each completed task costs.</h1>
          <p className="hero-description">
            Your agents use models, tools and retries across a single job. Provider totals
            can leave the cost of that completed work unclear. AgentGuard brings recorded
            events together so your team can understand cost per task.
          </p>
          <p className="hero-description">For engineering teams building and operating AI-agent workflows.</p>
          <div className="hero-actions"><Link className="button button-primary" href="/sign-up">Create an account</Link></div>
        </div>
        <TaskCostPreview />
      </section>

      <RevealSection className="landing-capabilities" aria-label="Product capabilities">
        <p>Built to connect the parts of an agent run</p>
        <ul><li><CountUp value={4} /> event types</li><li>Python and TypeScript SDKs</li><li>Task-level cost view</li></ul>
      </RevealSection>

      <RevealSection className="landing-section landing-problem" aria-labelledby="problem-title">
        <div>
          <h2 id="problem-title">A bill is not a task breakdown.</h2>
          <p>One completed task can span multiple model calls, tools and retries. When those events are scattered across logs and provider reports, it is hard to see which workflow drove the cost or where to investigate.</p>
        </div>
        <div className="landing-fragmented" aria-label="Separate sources of agent run data">
          <span>Model usage</span><span>Tool calls</span><span>Retries</span><span>Model switches</span>
          <strong>Which completed task did these belong to?</strong>
        </div>
      </RevealSection>

      <RevealSection className="landing-section" id="how-it-works" aria-labelledby="steps-title">
        <div className="landing-section-heading"><h2 id="steps-title">From events to a clearer cost.</h2></div>
        <ol className="landing-steps">
          <li><span>1</span><strong>Create a workspace</strong><p>Set up a private place for your team.</p></li>
          <li><span>2</span><strong>Connect your agent</strong><p>Send events using the API or an SDK.</p></li>
          <li><span>3</span><strong>Group the work</strong><p>Use a task reference to correlate events.</p></li>
          <li><span>4</span><strong>Investigate cost</strong><p>Explore task and workflow totals.</p></li>
        </ol>
      </RevealSection>

      <RevealSection className="landing-section" aria-labelledby="features-title">
        <div className="landing-section-heading"><h2 id="features-title">Follow the cost of the work.</h2></div>
        <div className="landing-feature-grid">
          {features.map(({ icon: Icon, title, text }) => (
            <article key={title}>
              <Icon size={22} aria-hidden="true" />
              <h3>{title}</h3>
              <p>{text}</p>
              {title === "Cost per completed task" && (
                <div className="feature-flow" aria-hidden="true">
                  <div><span>Model calls</span><span>Tools</span><span>Retries</span></div>
                  <FlowConnector className="feature-flow-connector" />
                  <strong>Completed task</strong>
                </div>
              )}
            </article>
          ))}
        </div>
      </RevealSection>

      <RevealSection className="landing-section landing-action" aria-labelledby="action-title">
        <div>
          <h2 id="action-title">Start with the task, then follow the detail.</h2>
          <p>This earlier dashboard screenshot uses illustrative data, not customer results; the interface may have changed.</p>
          <ol><li>Compare cost per completed task.</li><li>See the trend over a selected period.</li><li>Find the workflows contributing to spend.</li></ol>
        </div>
        <figure className="landing-action-figure">
          <Image className="landing-action-image" src={dashboardScreenshot} alt="Earlier AgentGuard dashboard showing sample task costs, a trend chart, and workflow costs" />
          <span className="landing-action-marker marker-task" aria-hidden="true">1</span>
          <span className="landing-action-marker marker-trend" aria-hidden="true">2</span>
          <span className="landing-action-marker marker-workflows" aria-hidden="true">3</span>
        </figure>
      </RevealSection>

      <RevealSection className="landing-section" aria-labelledby="pricing-title">
        <div className="landing-section-heading">
          <h2 id="pricing-title">Plans for different teams.</h2>
          <p>These are draft plan names. Billing and subscriptions are not available yet.</p>
        </div>
        <div className="landing-pricing-grid">
          {billingPlans.map((plan) => (
            <article className={`landing-tier${plan.key === "team" ? " landing-tier-recommended" : ""}`} key={plan.key}>
              {plan.key === "team" && <span>Suggested for teams</span>}
              <h3>{plan.name}</h3>
              <p>{plan.audience}</p>
              <small>Draft plan · pricing to be confirmed</small>
            </article>
          ))}
        </div>
      </RevealSection>

      <RevealSection className="landing-section landing-faq" aria-labelledby="faq-title">
        <h2 id="faq-title">Questions before you start.</h2>
        <div>{questions.map(({ question, answer }) => (
          <details key={question}><summary>{question}</summary><p>{answer}</p></details>
        ))}</div>
      </RevealSection>

      <RevealSection className="landing-final-cta">
        <div><Activity size={24} aria-hidden="true" /><h2>Understand the recorded cost of completed work.</h2></div>
        <Link className="button button-primary" href="/sign-up">Create an account</Link>
      </RevealSection>
    </MarketingShell>
  );
}

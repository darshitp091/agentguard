import Link from "next/link";
import { CalendarDays, Coins, GitBranch, ListChecks } from "lucide-react";
import { CostTrendChart } from "../../../components/CostTrendChart";
import { RecentTasks } from "../../../components/RecentTasks";
import { SectionHeading } from "../../../components/Primitives";
import { WorkflowTable } from "../../../components/WorkflowTable";
import { ApiEmptyState, ApiPageError, CostQualityNotice, errorMessage, formatCost } from "../../../components/ApiPageState";
import { CatiExplainer } from "../../../components/CatiExplainer";
import { getWorkflowDetail, getWorkflowTasks, getWorkflows, getWorkspaceAlerts, getWorkspaceSettings } from "../../../lib/server-api";
import type { WorkspaceAlert } from "../../../api/schemas/alerts";
import type { TaskPage } from "../../../api/schemas/tasks";
import type { WorkspaceSettings } from "../../../api/schemas/settings";
import type { Workflow, WorkflowDetail } from "../../../api/schemas/workflows";

export default async function DashboardPage({
  params,
}: {
  params: Promise<{ workspaceSlug: string }>;
}) {
  const { workspaceSlug } = await params;
  let workflows: Workflow[] = [];
  let details: WorkflowDetail[] = [];
  let taskPages: TaskPage[] = [];
  let alerts: WorkspaceAlert[] = [];
  let settings: WorkspaceSettings | null = null;
  let loadError: unknown = null;
  try {
    workflows = await getWorkflows(workspaceSlug);
    [details, taskPages, alerts, settings] = await Promise.all([
      Promise.all(workflows.map((workflow) => getWorkflowDetail(workspaceSlug, workflow.id))),
      Promise.all(workflows.map((workflow) => getWorkflowTasks(workspaceSlug, workflow.id, 10))),
      getWorkspaceAlerts(workspaceSlug),
      getWorkspaceSettings(workspaceSlug),
    ]);
  } catch (error) {
    loadError = error;
  }
  if (loadError !== null) return <ApiPageError message={errorMessage(loadError)} />;
  if (settings === null) return <ApiPageError message="Workspace settings were not returned." />;

  const totalTasks = details.reduce((sum, detail) => sum + detail.task_count, 0);
  const costedTasks = details.reduce((sum, detail) => sum + detail.costed_task_count, 0);
  const incompleteTasks = details.reduce((sum, detail) => sum + detail.incomplete_task_count, 0);
  const totalSpend = details.reduce((sum, detail) => sum + Number(detail.total_cost), 0);
  const averageCost = costedTasks > 0 ? totalSpend / costedTasks : null;
  const dailySpend = new Map<string, number>();
  for (const detail of details) {
    for (const point of detail.cost_trend) {
      dailySpend.set(point.date, (dailySpend.get(point.date) ?? 0) + Number(point.total_cost));
    }
  }
  const costPoints = [...dailySpend.entries()]
    .sort(([dateA], [dateB]) => dateA.localeCompare(dateB))
    .slice(-14)
    .map(([date, total_cost]) => ({ date, total_cost }));
  const recentTasks = taskPages
    .flatMap((page) => page.items)
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
    .slice(0, 10);
  const activeAlerts = alerts.filter((alert) => alert.status === "active").length;

  return (
    <div className="overview-preview">
      <div className="dashboard-welcome">
        <div><p className="eyebrow">YOUR SPEND, WITHOUT THE GUESSWORK</p><h1>Overview</h1><p className="page-description">Workspace costs and task totals from ingested execution data.</p></div>
        <div className="period-display"><CalendarDays size={15} /> All-time totals</div>
      </div>

      {totalTasks === 0 && (
        <div className="dashboard-section dashboard-onboarding">
          <ApiEmptyState
            title="Connect a log source to see your first cost per task"
            detail="This workspace has no task records yet. Import supported execution events to populate the cost dashboard."
            action={<Link className="button button-primary" href={`/w/${workspaceSlug}/onboarding`}>Connect data</Link>}
          />
        </div>
      )}
      {totalTasks > 0 && <CostQualityNotice />}

      <section className="metric-grid" aria-label="All-time cost summary">
        <article className="metric-card metric-card-primary">
          <div className="metric-label"><span>Average per fully costed task</span><span className="metric-icon"><Coins size={16} /></span></div>
          <div className="metric-value">{averageCost === null ? "—" : formatCost(averageCost, settings.currency)}</div>
          <div className="metric-footer"><span>{costedTasks.toLocaleString()} fully costed tasks</span><Link href={`/w/${workspaceSlug}/workflows`}>See workflows</Link></div>
        </article>
        <article className="metric-card">
          <div className="metric-label"><span>Tracked tasks</span><span className="metric-icon"><ListChecks size={16} /></span></div>
          <div className="metric-value">{totalTasks.toLocaleString()}</div>
          <div className="metric-footer"><span>Across all workflows</span><span className="metric-window">all time</span></div>
        </article>
        <article className="metric-card">
          <div className="metric-label"><span>Complete provider-reported cost</span><span className="metric-icon"><GitBranch size={16} /></span></div>
          <div className="metric-value">{formatCost(totalSpend, settings.currency)}</div>
          <div className="metric-footer"><span>{incompleteTasks.toLocaleString()} tasks excluded for missing costs</span><span className="metric-window">all time</span></div>
        </article>
        <article className="metric-card">
          <div className="metric-label"><span>Workflows tracked</span><span className="metric-icon"><GitBranch size={16} /></span></div>
          <div className="metric-value">{workflows.length.toLocaleString()}</div>
          <div className="metric-footer"><span>{activeAlerts} active alerts</span><Link href={`/w/${workspaceSlug}/alerts`}>Review alerts</Link></div>
        </article>
      </section>

      {totalTasks === 0 && (
        <div className="dashboard-section">
          <CatiExplainer impact="After ingestion, these metrics are calculated from the events and task records in this workspace; no sample customer results are shown." />
        </div>
      )}

      <section className="dashboard-chart-panel">
        <div className="panel-heading">
          <div><h2>Daily complete reported cost</h2><p>Fully costed tasks only · {settings.currency}</p></div>
          <div className="chart-legend"><span className="legend-key" /> Daily total</div>
        </div>
        <div className="chart-summary"><strong>{formatCost(totalSpend, settings.currency)}</strong><span>provider-reported cost across fully costed tasks</span></div>
        <CostTrendChart points={costPoints} currency={settings.currency} />
      </section>

      <section className="dashboard-section">
        <SectionHeading title="Workflow costs" href={`/w/${workspaceSlug}/workflows`} />
        <div className="panel-card"><WorkflowTable workspaceSlug={workspaceSlug} workflows={details} currency={settings.currency} /></div>
      </section>

      <section className="dashboard-section">
        <SectionHeading title="Recent tasks" href={`/w/${workspaceSlug}/workflows`} />
        <div className="panel-card"><RecentTasks compact workspaceSlug={workspaceSlug} tasks={recentTasks} workflows={workflows} currency={settings.currency} /></div>
      </section>

      <p className="data-provenance"><span className="live-dot" /> Data from this workspace · all-time totals</p>
    </div>
  );
}

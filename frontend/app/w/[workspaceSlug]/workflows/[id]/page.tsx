import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowUpRight, GitBranch } from "lucide-react";
import { CostTrendChart } from "../../../../components/CostTrendChart";
import { RecentTasks } from "../../../../components/RecentTasks";
import { PageHeader, StatusBadge } from "../../../../components/Primitives";
import { ApiPageError, CostQualityNotice, errorMessage, formatCost, formatTimestamp } from "../../../../components/ApiPageState";
import { ApiError } from "../../../../lib/api";
import { getWorkflowDetail, getWorkflowTasks, getWorkflows, getWorkspaceSettings } from "../../../../lib/server-api";
import type { Workflow, WorkflowDetail } from "../../../../api/schemas/workflows";
import type { TaskPage } from "../../../../api/schemas/tasks";
import type { WorkspaceSettings } from "../../../../api/schemas/settings";

export default async function WorkflowDetailPage({
  params,
}: {
  params: Promise<{ workspaceSlug: string; id: string }>;
}) {
  const { workspaceSlug, id } = await params;
  let detail: WorkflowDetail | null = null;
  let taskPage: TaskPage | null = null;
  let workflows: Workflow[] = [];
  let settings: WorkspaceSettings | null = null;
  let loadError: unknown = null;
  try {
    [detail, taskPage, workflows, settings] = await Promise.all([
      getWorkflowDetail(workspaceSlug, id),
      getWorkflowTasks(workspaceSlug, id, 5),
      getWorkflows(workspaceSlug),
      getWorkspaceSettings(workspaceSlug),
    ]);
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) notFound();
    loadError = error;
  }
  if (loadError !== null) return <ApiPageError message={errorMessage(loadError)} />;
  if (!detail || !taskPage || !settings) return <ApiPageError message="Workflow details were not returned." />;

  const workflow = detail.workflow;
  const averageCost = detail.costed_task_count > 0
    ? Number(detail.total_cost) / detail.costed_task_count
    : null;

  return (
    <>
      <Link className="back-link" href={`/w/${workspaceSlug}/workflows`}><ArrowLeft size={15} /> All workflows</Link>
      <PageHeader
        eyebrow="WORKFLOW"
        title={workflow.name}
        description={workflow.description ?? "No workflow description has been provided."}
      />
      <div className="detail-meta"><span><GitBranch size={14} /> Workflow</span><StatusBadge status={workflow.status === "active" ? "good" : "warning"}>{workflow.status}</StatusBadge><span>Updated {formatTimestamp(workflow.updated_at)}</span></div>
      {detail.task_count > 0 && <CostQualityNotice />}
      <section className="metric-grid detail-metric-grid">
        <article className="metric-card"><div className="metric-label">Average per fully costed task</div><div className="metric-value">{averageCost === null ? "—" : formatCost(averageCost, settings.currency)}</div><div className="metric-footer">{detail.costed_task_count.toLocaleString()} fully costed tasks</div></article>
        <article className="metric-card"><div className="metric-label">Tracked tasks</div><div className="metric-value">{detail.task_count.toLocaleString()}</div><div className="metric-footer">All time</div></article>
        <article className="metric-card"><div className="metric-label">Complete provider-reported cost</div><div className="metric-value">{formatCost(Number(detail.total_cost), settings.currency)}</div><div className="metric-footer">{detail.incomplete_task_count.toLocaleString()} incomplete tasks excluded</div></article>
        <article className="metric-card"><div className="metric-label">Retry count</div><div className="metric-value">{taskPage.items.reduce((sum, task) => sum + task.retry_count, 0).toLocaleString()}</div><div className="metric-footer">Across latest {taskPage.items.length} tasks</div></article>
      </section>
      <section className="dashboard-chart-panel workflow-detail-chart">
        <div className="panel-heading"><div><h2>Daily complete reported cost</h2><p>Fully costed tasks only · {settings.currency}</p></div><Link className="text-link" href={`/w/${workspaceSlug}/alerts`}>Alert history <ArrowUpRight size={14} /></Link></div>
        <div className="chart-summary"><strong>{formatCost(Number(detail.total_cost), settings.currency)}</strong><span>provider-reported cost across fully costed tasks</span></div>
        <CostTrendChart points={detail.cost_trend.slice(-14)} currency={settings.currency} />
      </section>
      <section className="dashboard-section">
        <div className="section-heading"><h2>Recent tasks</h2><Link href={`/w/${workspaceSlug}/workflows`}>All workflow activity <ArrowUpRight size={14} /></Link></div>
        <div className="panel-card"><RecentTasks compact workspaceSlug={workspaceSlug} tasks={taskPage.items} workflows={workflows} currency={settings.currency} /></div>
      </section>
      <div className="data-integrity-note" role="note">
        <span className="status-dot" />
        <p>Task details show aggregate task attribution. Individual model and tool events are not included in the current API response, so no event timeline is fabricated.</p>
      </div>
    </>
  );
}

import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Coins, RotateCcw, Zap } from "lucide-react";
import { PageHeader, StatusBadge } from "../../../../components/Primitives";
import { ApiPageError, CostQualityNotice, errorMessage, formatCost, formatTimestamp } from "../../../../components/ApiPageState";
import { ApiError } from "../../../../lib/api";
import { getTask, getWorkflows, getWorkspaceSettings } from "../../../../lib/server-api";
import type { Task } from "../../../../api/schemas/tasks";
import type { Workflow } from "../../../../api/schemas/workflows";
import type { WorkspaceSettings } from "../../../../api/schemas/settings";

export default async function TaskDetailPage({
  params,
}: {
  params: Promise<{ workspaceSlug: string; id: string }>;
}) {
  const { workspaceSlug, id } = await params;
  let task: Task | null = null;
  let workflows: Workflow[] = [];
  let settings: WorkspaceSettings | null = null;
  let loadError: unknown = null;
  try {
    [task, workflows, settings] = await Promise.all([
      getTask(workspaceSlug, id),
      getWorkflows(workspaceSlug),
      getWorkspaceSettings(workspaceSlug),
    ]);
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) notFound();
    loadError = error;
  }
  if (loadError !== null) return <ApiPageError message={errorMessage(loadError)} />;
  if (!task || !settings) return <ApiPageError message="Task details were not returned." />;

  const workflow = workflows.find((item) => item.id === task.workflow_id);
  const duration = task.started_at && task.completed_at
    ? Math.max(0, new Date(task.completed_at).getTime() - new Date(task.started_at).getTime())
    : null;
  const durationLabel = duration === null
    ? "Not recorded"
    : duration < 1000
      ? `${duration} ms`
      : `${(duration / 1000).toFixed(2)} sec`;
  const costIsComplete = task.status === "completed" && task.unpriced_event_count === 0;
  const costQuality = task.unpriced_event_count === null
    ? "Historical cost completeness is unknown."
    : task.unpriced_event_count > 0
      ? `${task.unpriced_event_count} event(s) have no provider-reported cost; total task cost is incomplete.`
      : "Provider-reported cost is available for every event.";

  return (
    <>
        <Link className="back-link" href={`/w/${workspaceSlug}/workflows/${task.workflow_id}`}><ArrowLeft size={15} /> {workflow?.name ?? "Workflow"}</Link>
        <PageHeader
          eyebrow={`TASK · ${task.id}`}
          title={task.name}
          description={`${workflow?.name ?? "Workflow"} · created ${formatTimestamp(task.created_at)}`}
          action={<StatusBadge status={task.status === "completed" ? "good" : "warning"}>{task.status}</StatusBadge>}
        />
        <CostQualityNotice />
        <section className="task-summary-grid">
          <article><span><Coins size={15} /> {costIsComplete ? "Provider-reported cost" : "Reported cost subtotal"}</span><strong>{formatCost(Number(task.total_cost), settings.currency)}</strong><small>{costQuality}</small></article>
          <article><span><Zap size={15} /> Token usage</span><strong>{(task.input_tokens + task.output_tokens).toLocaleString()}</strong><small>{task.input_tokens.toLocaleString()} input · {task.output_tokens.toLocaleString()} output</small></article>
          <article><span><RotateCcw size={15} /> Retries and model switches</span><strong>{task.retry_count} · {task.model_switch_count}</strong><small>Retries · model switches</small></article>
        </section>
        <section className="task-timeline-section">
          <div className="section-heading"><h2>Task activity</h2><span className="timeline-total">{formatTimestamp(task.started_at)} — {formatTimestamp(task.completed_at)}</span></div>
          <div className="data-integrity-note">
            <span className="status-dot" />
            <p>
              Duration: {durationLabel}. The current API provides task-level totals and counts, not
              individual model/tool events, so no event timeline is fabricated. Task ID <code>{task.id}</code>
            </p>
          </div>
        </section>
    </>
  );
}

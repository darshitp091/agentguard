import Link from "next/link";
import { ArrowUpRight, Plus } from "lucide-react";
import { PageHeader, SectionHeading } from "../../../components/Primitives";
import { WorkflowTable } from "../../../components/WorkflowTable";
import { ApiEmptyState, ApiPageError, CostQualityNotice, errorMessage } from "../../../components/ApiPageState";
import { getWorkflowDetail, getWorkflows, getWorkspaceSettings } from "../../../lib/server-api";
import type { Workflow, WorkflowDetail } from "../../../api/schemas/workflows";
import type { WorkspaceSettings } from "../../../api/schemas/settings";

export default async function WorkflowsPage({
  params,
}: {
  params: Promise<{ workspaceSlug: string }>;
}) {
  const { workspaceSlug } = await params;
  let workflows: Workflow[] = [];
  let details: WorkflowDetail[] = [];
  let settings: WorkspaceSettings | null = null;
  let loadError: unknown = null;
  try {
    workflows = await getWorkflows(workspaceSlug);
    [details, settings] = await Promise.all([
      Promise.all(workflows.map((workflow) => getWorkflowDetail(workspaceSlug, workflow.id))),
      getWorkspaceSettings(workspaceSlug),
    ]);
  } catch (error) {
    loadError = error;
  }
  if (loadError !== null) return <ApiPageError message={errorMessage(loadError)} />;
  if (settings === null) return <ApiPageError message="Workspace settings were not returned." />;

  const taskCount = details.reduce((sum, workflow) => sum + workflow.task_count, 0);
  return (
    <>
      <PageHeader
        title="Workflows"
        description="Review recorded task volume and cost for each workflow."
        action={<Link className="button button-primary" href={`/w/${workspaceSlug}/onboarding`}><Plus size={15} /> Connect a workflow</Link>}
      />
      <div className="summary-strip"><span>{workflows.length} tracked workflows</span><span>·</span><span>{taskCount.toLocaleString()} tracked tasks</span><Link href={`/w/${workspaceSlug}/alerts`}>View cost alerts <ArrowUpRight size={14} /></Link></div>
      {taskCount > 0 && <CostQualityNotice />}
      <section className="dashboard-section">
        <SectionHeading title="All workflows" />
        <div className="panel-card">
          {workflows.length === 0 ? (
            <ApiEmptyState
              title="No workflows in this workspace"
              detail="Workflows are created when AgentGuard ingests a supported event for a logical workflow."
              action={<Link className="button button-primary" href={`/w/${workspaceSlug}/onboarding`}>Connect data</Link>}
            />
          ) : (
            <WorkflowTable workspaceSlug={workspaceSlug} workflows={details} currency={settings.currency} />
          )}
        </div>
      </section>
      <p className="data-provenance"><span className="live-dot" /> Data from this workspace · all-time totals</p>
    </>
  );
}

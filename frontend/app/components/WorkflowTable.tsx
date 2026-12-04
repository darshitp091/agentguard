import Link from "next/link";
import { ArrowUpRight, ChevronRight, GitBranch } from "lucide-react";
import type { WorkflowDetail } from "../api/schemas/workflows";
import { formatCost } from "./ApiPageState";
import { StatusBadge } from "./Primitives";

export function WorkflowTable({
  workspaceSlug,
  workflows,
  currency,
}: {
  workspaceSlug: string;
  workflows: WorkflowDetail[];
  currency: string;
}) {
  if (workflows.length === 0) {
    return (
      <div className="empty-state">
        <h3>No workflows yet</h3>
        <p>Send normalized agent events to this workspace to create its first workflow.</p>
        <Link className="button button-quiet" href={`/w/${workspaceSlug}/onboarding`}>
          Connect data
        </Link>
      </div>
    );
  }

  return (
    <div className="table-scroll">
      <table className="data-table">
        <thead><tr><th>Workflow</th><th>Complete reported cost</th><th>Tasks</th><th>Status</th><th>Last updated</th><th><span className="sr-only">Open workflow</span></th></tr></thead>
        <tbody>
          {workflows.map((workflow) => (
            <tr key={workflow.workflow.id}>
              <td><Link className="table-workflow" href={`/w/${workspaceSlug}/workflows/${workflow.workflow.id}`}><span className="workflow-icon"><GitBranch size={15} /></span><span><b>{workflow.workflow.name}</b><small>{workflow.workflow.description ?? "No description"}</small></span></Link></td>
              <td className="number-cell">{formatCost(Number(workflow.total_cost), currency)}</td>
              <td className="number-cell">{workflow.costed_task_count.toLocaleString()} costed · {workflow.incomplete_task_count.toLocaleString()} incomplete</td>
              <td><StatusBadge status={workflow.workflow.status === "active" ? "good" : "warning"}>{workflow.workflow.status}</StatusBadge></td>
              <td>{new Intl.DateTimeFormat("en-US", { dateStyle: "medium" }).format(new Date(workflow.workflow.updated_at))}</td>
              <td><Link className="row-open" href={`/w/${workspaceSlug}/workflows/${workflow.workflow.id}`} aria-label={`Open ${workflow.workflow.name}`}><ChevronRight size={16} /></Link></td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="mobile-workflow-list">
        {workflows.map((workflow) => (
          <Link className="mobile-workflow" href={`/w/${workspaceSlug}/workflows/${workflow.workflow.id}`} key={workflow.workflow.id}>
            <span className="mobile-workflow-top"><span className="workflow-icon"><GitBranch size={15} /></span><b>{workflow.workflow.name}</b><ChevronRight size={15} /></span>
            <span className="mobile-workflow-metrics"><span><small>Complete reported cost</small><b>{formatCost(Number(workflow.total_cost), currency)}</b></span><span><small>Costed / incomplete tasks</small><b>{workflow.costed_task_count.toLocaleString()} / {workflow.incomplete_task_count.toLocaleString()}</b></span><StatusBadge status={workflow.workflow.status === "active" ? "good" : "warning"}>{workflow.workflow.status}</StatusBadge></span>
          </Link>
        ))}
      </div>
      <Link className="table-footer-link" href={`/w/${workspaceSlug}/onboarding`}>Connect another workflow <ArrowUpRight size={14} /></Link>
    </div>
  );
}

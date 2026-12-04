import Link from "next/link";
import { ArrowUpRight, Check, RotateCcw } from "lucide-react";
import type { Task } from "../api/schemas/tasks";
import type { Workflow } from "../api/schemas/workflows";
import { formatCost, formatTimestamp } from "./ApiPageState";

export function RecentTasks({
  workspaceSlug,
  tasks,
  workflows,
  currency,
  compact = false,
}: {
  workspaceSlug: string;
  tasks: Task[];
  workflows: Workflow[];
  currency: string;
  compact?: boolean;
}) {
  const visibleTasks = compact ? tasks.slice(0, 3) : tasks;
  const workflowNames = new Map(workflows.map((workflow) => [workflow.id, workflow.name]));
  if (visibleTasks.length === 0) {
    return (
      <div className="empty-state">
        <h3>No completed tasks yet</h3>
        <p>Task activity appears after AgentGuard receives events for a logical task.</p>
      </div>
    );
  }
  return (
    <div className="recent-task-list">
      {visibleTasks.map((task) => {
        const retried = task.retry_count > 0;
        return (
          <Link className="recent-task-row" href={`/w/${workspaceSlug}/tasks/${task.id}`} key={task.id}>
            <span className={`task-outcome-icon${retried ? " task-outcome-retry" : ""}`}>{retried ? <RotateCcw size={15} /> : <Check size={15} />}</span>
            <span className="recent-task-main"><b>{task.name}</b><small>{workflowNames.get(task.workflow_id) ?? "Workflow"} <span>·</span> {formatTimestamp(task.completed_at)}</small></span>
            <span className="recent-task-cost">
              {formatCost(Number(task.total_cost), currency)}
              <small>{task.status === "completed" ? "provider-reported" : "reported subtotal · incomplete"}</small>
            </span>
            <ArrowUpRight size={14} className="recent-task-open" />
          </Link>
        );
      })}
      <Link className="table-footer-link" href={`/w/${workspaceSlug}/workflows`}>Browse workflows <ArrowUpRight size={14} /></Link>
    </div>
  );
}

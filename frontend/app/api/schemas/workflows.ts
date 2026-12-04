export interface Workflow {
  id: string;
  name: string;
  description: string | null;
  status: string;
  created_at: string;
  updated_at: string;
}

export interface CostPoint {
  date: string;
  total_cost: number | string;
}

export interface WorkflowDetail {
  workflow: Workflow;
  task_count: number;
  costed_task_count: number;
  incomplete_task_count: number;
  total_cost: number | string;
  cost_trend: CostPoint[];
}

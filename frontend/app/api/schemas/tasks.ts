export interface Task {
  id: string;
  workflow_id: string;
  name: string;
  status: string;
  total_cost: number | string;
  unpriced_event_count: number | null;
  input_tokens: number;
  output_tokens: number;
  retry_count: number;
  model_switch_count: number;
  started_at: string | null;
  completed_at: string | null;
  created_at: string;
}

export interface TaskPage {
  items: Task[];
  total: number;
  limit: number;
  offset: number;
}

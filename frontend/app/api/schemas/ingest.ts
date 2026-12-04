export interface IngestEvent {
  event: "llm_call" | "tool_call" | "retry" | "model_switch";
  task_ref: string;
  workflow: string;
  task_name?: string;
  model?: string;
  agent_name?: string;
  tool_name?: string;
  span_id?: string;
  parent_span_id?: string;
  input_tokens?: number;
  output_tokens?: number;
  cost?: number;
  occurred_at?: string;
}

export interface WorkspaceAlert {
  id: string;
  workflow_id: string | null;
  severity: string;
  title: string;
  description: string;
  status: string;
  created_at: string;
  acknowledged_at: string | null;
}

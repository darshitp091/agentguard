export interface WorkspaceSettings {
  id: string;
  slug: string;
  name: string;
  timezone: string;
  currency: string;
  log_retention_days: number;
  can_manage: boolean;
}

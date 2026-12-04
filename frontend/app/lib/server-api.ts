import type { WorkspaceAlert } from "../api/schemas/alerts";
import type { Task, TaskPage } from "../api/schemas/tasks";
import type { WorkspaceSettings } from "../api/schemas/settings";
import type { Workflow, WorkflowDetail } from "../api/schemas/workflows";
import { ApiError, apiRequest } from "./api";
import { createSupabaseServerClient } from "./supabase-server";

async function getServerPrivateApiToken(): Promise<string> {
  const supabase = await createSupabaseServerClient();
  const { data: userData, error: userError } = await supabase.auth.getUser();
  if (userError || !userData.user) {
    throw new ApiError("Sign in to access your workspace.", 401);
  }
  const { data, error } = await supabase.auth.getSession();
  if (error || !data.session?.access_token) {
    throw new ApiError("Your session has expired. Sign in again.", 401);
  }
  return data.session.access_token;
}

export async function getTenantData<T>(
  workspaceSlug: string,
  path: string,
): Promise<T> {
  const token = await getServerPrivateApiToken();
  return apiRequest<T>(`/w/${encodeURIComponent(workspaceSlug)}${path}`, token);
}

export function getWorkflows(workspaceSlug: string): Promise<Workflow[]> {
  return getTenantData<Workflow[]>(workspaceSlug, "/workflows");
}

export function getWorkflowDetail(
  workspaceSlug: string,
  workflowId: string,
): Promise<WorkflowDetail> {
  return getTenantData<WorkflowDetail>(
    workspaceSlug,
    `/workflows/${encodeURIComponent(workflowId)}`,
  );
}

export function getWorkflowTasks(
  workspaceSlug: string,
  workflowId: string,
  limit = 25,
  offset = 0,
): Promise<TaskPage> {
  const query = new URLSearchParams({ limit: String(limit), offset: String(offset) });
  return getTenantData<TaskPage>(
    workspaceSlug,
    `/workflows/${encodeURIComponent(workflowId)}/tasks?${query.toString()}`,
  );
}

export function getTask(workspaceSlug: string, taskId: string): Promise<Task> {
  return getTenantData<Task>(workspaceSlug, `/tasks/${encodeURIComponent(taskId)}`);
}

export function getWorkspaceAlerts(workspaceSlug: string): Promise<WorkspaceAlert[]> {
  return getTenantData<WorkspaceAlert[]>(workspaceSlug, "/alerts");
}

export function getWorkspaceSettings(workspaceSlug: string): Promise<WorkspaceSettings> {
  return getTenantData<WorkspaceSettings>(workspaceSlug, "/settings/workspace");
}

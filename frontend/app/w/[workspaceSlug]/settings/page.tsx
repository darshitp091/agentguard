import { SettingsPanel } from "../../../components/SettingsPanel";
import { PageHeader } from "../../../components/Primitives";
import { ApiPageError, errorMessage } from "../../../components/ApiPageState";
import { getWorkspaceSettings } from "../../../lib/server-api";
import type { WorkspaceSettings } from "../../../api/schemas/settings";

export default async function SettingsPage({
  params,
}: {
  params: Promise<{ workspaceSlug: string }>;
}) {
  const { workspaceSlug } = await params;
  let workspace: WorkspaceSettings | null = null;
  let loadError: unknown = null;
  try {
    workspace = await getWorkspaceSettings(workspaceSlug);
  } catch (error) {
    loadError = error;
  }
  if (loadError !== null) return <ApiPageError message={errorMessage(loadError)} />;
  if (workspace === null) return <ApiPageError message="Workspace settings were not returned." />;

  return (
    <>
      <PageHeader eyebrow="WORKSPACE PREFERENCES" title="Settings" description="Manage workspace details, members, ingestion keys, and billing." />
      <SettingsPanel workspace={workspace} workspaceSlug={workspaceSlug} />
    </>
  );
}

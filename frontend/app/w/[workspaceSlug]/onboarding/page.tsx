import { Monitor } from "lucide-react";
import { OnboardingFlow } from "../../../components/OnboardingFlow";
import { PageHeader } from "../../../components/Primitives";
import { ApiPageError, errorMessage } from "../../../components/ApiPageState";
import { getWorkspaceSettings } from "../../../lib/server-api";
import type { WorkspaceSettings } from "../../../api/schemas/settings";

export default async function OnboardingPage({
  params,
}: {
  params: Promise<{ workspaceSlug: string }>;
}) {
  const { workspaceSlug } = await params;
  let settings: WorkspaceSettings | null = null;
  let loadError: unknown = null;
  try {
    settings = await getWorkspaceSettings(workspaceSlug);
  } catch (error) {
    loadError = error;
  }
  if (loadError !== null) return <ApiPageError message={errorMessage(loadError)} />;
  if (settings === null) return <ApiPageError message="Workspace settings were not returned." />;

  return (
    <>
      <PageHeader eyebrow="GET YOUR FIRST COST PER TASK" title="Connect your data" description="Upload supported execution events to create workflows and calculate task-level costs." />
      <div className="desktop-only-note"><Monitor size={15} /> For safe log review, complete this step on a desktop browser.</div>
      <OnboardingFlow workspaceSlug={workspaceSlug} currency={settings.currency} />
    </>
  );
}

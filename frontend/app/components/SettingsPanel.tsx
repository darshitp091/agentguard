import type { WorkspaceSettings } from "../api/schemas/settings";
import { BillingPanel } from "./BillingPanel";
import { IngestKeysPanel } from "./IngestKeysPanel";
import { TeamManagementPanel } from "./TeamManagementPanel";
import { WorkspaceSettingsForm } from "./WorkspaceSettingsForm";

export function SettingsPanel({
  workspace,
  workspaceSlug,
}: {
  workspace: WorkspaceSettings;
  workspaceSlug: string;
}) {
  return (
    <div className="settings-layout">
      <div className="settings-main">
        <section className="settings-card" aria-labelledby="workspace-settings-heading">
          <div className="settings-card-heading">
            <div>
              <h2 id="workspace-settings-heading">Workspace details</h2>
              <p>Manage the name, timezone, and display currency.</p>
            </div>
          </div>
          <WorkspaceSettingsForm workspace={workspace} workspaceSlug={workspaceSlug} />
        </section>
        <TeamManagementPanel workspaceSlug={workspaceSlug} />
        <IngestKeysPanel workspaceSlug={workspaceSlug} />
        <BillingPanel workspaceSlug={workspaceSlug} />
      </div>
      <aside className="settings-aside">
        <h3>Key safety</h3>
        <p>Ingestion keys are workspace-scoped, revocable, and restricted to event uploads.</p>
        <p className="settings-security-note"><span className="status-dot" /> Store secrets server-side.</p>
      </aside>
    </div>
  );
}

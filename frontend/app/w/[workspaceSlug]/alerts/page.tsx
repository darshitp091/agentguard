import { BellRing, CircleAlert } from "lucide-react";
import { AlertsList } from "../../../components/AlertsList";
import { PageHeader } from "../../../components/Primitives";
import { ApiPageError, errorMessage } from "../../../components/ApiPageState";
import type { WorkspaceAlert } from "../../../api/schemas/alerts";
import { getWorkspaceAlerts } from "../../../lib/server-api";

export default async function AlertsPage({
  params,
}: {
  params: Promise<{ workspaceSlug: string }>;
}) {
  const { workspaceSlug } = await params;
  let alerts: WorkspaceAlert[] = [];
  let loadError: unknown = null;
  try {
    alerts = await getWorkspaceAlerts(workspaceSlug);
  } catch (error) {
    loadError = error;
  }
  if (loadError !== null) return <ApiPageError message={errorMessage(loadError)} />;

  const activeCount = alerts.filter((alert) => alert.status === "active").length;
  return (
    <>
      <PageHeader eyebrow="COST DRIFT, MADE CLEAR" title="Alerts" description="Know what changed, why it matters, and which workflow to inspect." />
      <div className="alert-summary"><span className="alert-summary-icon"><BellRing size={17} /></span><span><b>{activeCount} active {activeCount === 1 ? "alert" : "alerts"}</b><small>Across {alerts.length} recorded notifications</small></span>{activeCount > 0 && <span className="alert-summary-action"><CircleAlert size={14} /> Needs review</span>}</div>
      <section className="dashboard-section">
        <div className="section-heading"><h2>Recent alerts</h2><span className="section-count">{alerts.length}</span></div>
        <AlertsList workspaceSlug={workspaceSlug} alerts={alerts} />
      </section>
      <p className="data-provenance"><span className="live-dot" /> Alert history from this workspace</p>
    </>
  );
}

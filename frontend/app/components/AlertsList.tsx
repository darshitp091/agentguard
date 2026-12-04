"use client";

import { useState } from "react";
import Link from "next/link";
import { Check, ChevronRight } from "lucide-react";
import type { WorkspaceAlert } from "../api/schemas/alerts";
import { apiRequest } from "../lib/api";
import { usePrivateApiAccess } from "../lib/use-private-api-access";
import { formatTimestamp } from "./ApiPageState";
import { AlertGlyph } from "./Primitives";

interface AlertsListProps {
  workspaceSlug: string;
  alerts: WorkspaceAlert[];
}

export function AlertsList({ workspaceSlug, alerts }: AlertsListProps) {
  const { getToken } = usePrivateApiAccess();
  const [items, setItems] = useState(alerts);
  const [busyIds, setBusyIds] = useState<string[]>([]);
  const [error, setError] = useState("");

  async function acknowledge(alertId: string) {
    setBusyIds((ids) => [...ids, alertId]);
    setError("");
    try {
      const token = await getToken();
      if (!token) throw new Error("Your session has expired. Sign in again.");
      const updated = await apiRequest<WorkspaceAlert>(
        `/w/${encodeURIComponent(workspaceSlug)}/alerts/${alertId}/acknowledge`,
        token,
        { method: "POST" },
      );
      setItems((current) => current.map((item) => item.id === alertId ? updated : item));
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "The alert could not be acknowledged.",
      );
    } finally {
      setBusyIds((ids) => ids.filter((id) => id !== alertId));
    }
  }

  if (items.length === 0) {
    return (
      <div className="empty-state">
        <h3>No alerts recorded</h3>
        <p>Cost alerts will appear here when the alerting service detects a measured change.</p>
      </div>
    );
  }

  return (
    <div className="alerts-list">
      {error && <p className="form-error" role="alert">{error}</p>}
      {items.map((alert) => {
        const resolved = alert.status !== "active";
        const workflow = alert.workflow_id;
        return (
          <article className={`alert-card${resolved ? " alert-card-resolved" : ""}`} key={alert.id}>
            <AlertGlyph good={resolved} />
            <div className="alert-card-body">
              <div className="alert-card-title"><h3>{alert.title}</h3><span>{formatTimestamp(alert.created_at)}</span></div>
              <p>{alert.description}</p>
              <div className="alert-card-actions">
                {workflow && <Link href={`/w/${workspaceSlug}/workflows/${workflow}`}>View workflow<ChevronRight size={14} /></Link>}
                {!resolved && (
                  <button
                    className="text-button"
                    disabled={busyIds.includes(alert.id)}
                    onClick={() => void acknowledge(alert.id)}
                    type="button"
                  >
                    <Check size={14} /> {busyIds.includes(alert.id) ? "Saving…" : "Acknowledge"}
                  </button>
                )}
              </div>
            </div>
            <span className={`status-badge status-${resolved ? "good" : "warning"}`}><span className="status-dot" />{resolved ? alert.status : "Active"}</span>
          </article>
        );
      })}
    </div>
  );
}

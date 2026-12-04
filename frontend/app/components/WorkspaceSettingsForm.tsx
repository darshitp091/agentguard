"use client";

import { FormEvent, useState } from "react";
import type { WorkspaceSettings } from "../api/schemas/settings";
import { apiRequest } from "../lib/api";
import { usePrivateApiAccess } from "../lib/use-private-api-access";

export function WorkspaceSettingsForm({
  workspace,
  workspaceSlug,
}: {
  workspace: WorkspaceSettings;
  workspaceSlug: string;
}) {
  const { getToken } = usePrivateApiAccess();
  const [name, setName] = useState(workspace.name);
  const [timezone, setTimezone] = useState(workspace.timezone);
  const [currency, setCurrency] = useState(workspace.currency);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      const token = await getToken();
      await apiRequest<WorkspaceSettings>(
        `/w/${encodeURIComponent(workspaceSlug)}/settings/workspace`,
        token,
        {
          method: "PUT",
          body: JSON.stringify({ name, timezone, currency }),
        },
      );
      setSuccess("Workspace settings saved.");
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Workspace settings could not be saved.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="settings-edit-form" onSubmit={(event) => void submit(event)}>
      <label className="form-field">
        <span>Workspace name</span>
        <input
          maxLength={160}
          minLength={2}
          onChange={(event) => setName(event.target.value)}
          readOnly={!workspace.can_manage}
          required
          value={name}
        />
      </label>
      <label className="form-field">
        <span>Timezone</span>
        <input
          maxLength={64}
          onChange={(event) => setTimezone(event.target.value)}
          placeholder="UTC"
          readOnly={!workspace.can_manage}
          required
          value={timezone}
        />
      </label>
      <label className="form-field">
        <span>Currency</span>
        <input
          autoCapitalize="characters"
          maxLength={3}
          minLength={3}
          onChange={(event) => setCurrency(event.target.value.toUpperCase())}
          readOnly={!workspace.can_manage}
          required
          value={currency}
        />
        <small>Currency is locked after the workspace records its first task.</small>
      </label>
      <dl className="settings-details">
        <div><dt>Workspace slug</dt><dd>{workspace.slug}</dd></div>
        <div><dt>Log retention</dt><dd>{workspace.log_retention_days} days</dd></div>
      </dl>
      {workspace.can_manage && (
        <button className="button button-primary" disabled={busy} type="submit">
          {busy ? "Saving…" : "Save workspace details"}
        </button>
      )}
      {error && <p className="settings-form-error" role="alert">{error}</p>}
      {success && <p className="settings-form-success" role="status">{success}</p>}
    </form>
  );
}

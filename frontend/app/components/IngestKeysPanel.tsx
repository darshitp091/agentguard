"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { Copy, KeyRound, Plus, ShieldCheck, Trash2 } from "lucide-react";
import { apiRequest } from "../lib/api";
import { usePrivateApiAccess } from "../lib/use-private-api-access";

type IngestKey = {
  id: string;
  name: string;
  key_prefix: string;
  created_at: string;
  last_used_at: string | null;
  revoked_at: string | null;
};

type CreatedIngestKey = IngestKey & { key: string };

function getErrorMessage(error: unknown) {
  return error instanceof Error ? error.message : "The ingestion key request failed.";
}

function formatDate(value: string | null) {
  if (!value) return "Never";
  return new Intl.DateTimeFormat("en-US", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

export function IngestKeysPanel({ workspaceSlug }: { workspaceSlug: string }) {
  const { getToken } = usePrivateApiAccess();
  const [keys, setKeys] = useState<IngestKey[]>([]);
  const [keyName, setKeyName] = useState("");
  const [newKey, setNewKey] = useState<CreatedIngestKey | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const request = useCallback(
    async <T,>(method: string, body?: unknown, keyId?: string): Promise<T> => {
      const token = await getToken();
      const path = `/w/${encodeURIComponent(workspaceSlug)}/ingest/keys${
        keyId ? `/${encodeURIComponent(keyId)}` : ""
      }`;
      return apiRequest<T>(path, token, {
        method,
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      });
    },
    [getToken, workspaceSlug],
  );

  const loadKeys = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      setKeys(await request<IngestKey[]>("GET"));
    } catch (loadError) {
      setError(getErrorMessage(loadError));
    } finally {
      setLoading(false);
    }
  }, [request]);

  useEffect(() => {
    let active = true;
    request<IngestKey[]>("GET")
      .then((result) => {
        if (active) setKeys(result);
      })
      .catch((loadError: unknown) => {
        if (active) setError(getErrorMessage(loadError));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [request]);

  async function createKey(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    setNewKey(null);
    try {
      const created = await request<CreatedIngestKey>("POST", { name: keyName });
      setKeys((current) => [created, ...current]);
      setNewKey(created);
      setKeyName("");
      setNotice("Key created. Copy the secret now; it cannot be displayed again.");
    } catch (createError) {
      setError(getErrorMessage(createError));
    } finally {
      setBusy(false);
    }
  }

  async function revokeKey(key: IngestKey) {
    if (!window.confirm(`Revoke "${key.name}"? Any agent using it will stop ingesting events.`)) {
      return;
    }
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await request<void>("DELETE", undefined, key.id);
      setKeys((current) =>
        current.map((item) =>
          item.id === key.id ? { ...item, revoked_at: new Date().toISOString() } : item,
        ),
      );
      if (newKey?.id === key.id) setNewKey(null);
      setNotice(`"${key.name}" was revoked.`);
    } catch (revokeError) {
      setError(getErrorMessage(revokeError));
    } finally {
      setBusy(false);
    }
  }

  async function copyKey() {
    if (!newKey) return;
    try {
      await navigator.clipboard.writeText(newKey.key);
      setNotice("Ingestion key copied to clipboard.");
    } catch (copyError) {
      setError(
        copyError instanceof Error
          ? "Clipboard access was denied. Select and copy the key manually."
          : "The key could not be copied. Select and copy it manually.",
      );
    }
  }

  return (
    <section className="settings-card ingest-keys-card" aria-labelledby="ingest-keys-heading">
      <div className="settings-card-heading">
        <div>
          <h2 id="ingest-keys-heading">Ingestion keys</h2>
          <p>Use a revocable workspace key to send agent usage from a trusted server.</p>
        </div>
        <span className="billing-heading-icon" aria-hidden="true"><KeyRound size={16} /></span>
      </div>

      <p className="settings-notice">
        <ShieldCheck size={15} />
        Keys are shown only once. Never expose them in browser code, logs, or source control.
      </p>

      {error && <p className="ingest-key-error" role="alert">{error}</p>}
      {notice && <p className="ingest-key-notice" role="status">{notice}</p>}

      {newKey && (
        <div className="ingest-key-secret">
          <label htmlFor="new-ingest-key">Copy this key now</label>
          <div>
            <code id="new-ingest-key">{newKey.key}</code>
            <button className="button button-quiet" onClick={() => void copyKey()} type="button">
              <Copy size={14} /> Copy
            </button>
          </div>
          <button
            className="text-button"
            onClick={() => setNewKey(null)}
            type="button"
          >
            Dismiss secret
          </button>
        </div>
      )}

      <form className="ingest-key-create" onSubmit={(event) => void createKey(event)}>
        <label className="form-field">
          <span>Key name</span>
          <input
            autoComplete="off"
            maxLength={100}
            onChange={(event) => setKeyName(event.target.value)}
            placeholder="Production worker"
            required
            value={keyName}
          />
        </label>
        <button
          className="button button-primary"
          disabled={busy || keyName.trim().length === 0}
          type="submit"
        >
          <Plus size={14} /> {busy ? "Working…" : "Create key"}
        </button>
      </form>

      {loading ? (
        <p className="ingest-key-state" role="status">Loading ingestion keys…</p>
      ) : keys.length === 0 ? (
        <p className="ingest-key-state">No ingestion keys yet. Create one for your first agent.</p>
      ) : (
        <div className="ingest-key-list" aria-label="Workspace ingestion keys">
          {keys.map((key) => (
            <article className="ingest-key-row" key={key.id}>
              <div>
                <b>{key.name}</b>
                <code>{key.key_prefix}••••••••</code>
                <small>
                  Created {formatDate(key.created_at)} · Last used {formatDate(key.last_used_at)}
                </small>
              </div>
              <span className={key.revoked_at ? "ingest-key-status is-revoked" : "ingest-key-status"}>
                {key.revoked_at ? "Revoked" : "Active"}
              </span>
              {!key.revoked_at && (
                <button
                  aria-label={`Revoke ${key.name}`}
                  className="button button-quiet ingest-key-revoke"
                  disabled={busy}
                  onClick={() => void revokeKey(key)}
                  type="button"
                >
                  <Trash2 size={14} /> Revoke
                </button>
              )}
            </article>
          ))}
        </div>
      )}
      {!loading && error && (
        <button className="button button-quiet" onClick={() => void loadKeys()} type="button">
          Try loading keys again
        </button>
      )}
    </section>
  );
}

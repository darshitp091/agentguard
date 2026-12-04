"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Plus } from "lucide-react";
import type { WorkspaceSummary } from "../api/schemas/workspaces";
import { apiRequest } from "../lib/api";
import { getPrivateApiToken } from "../lib/private-api-access";
import { workspaceDashboardPath } from "../lib/workspace-path";
import { SignOutButton } from "./SignOutButton";

export function WorkspaceChooser({ email }: { email: string }) {
  const router = useRouter();
  const [workspaces, setWorkspaces] = useState<WorkspaceSummary[]>([]);
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [origin, setOrigin] = useState("");

  useEffect(() => {
    let active = true;
    async function loadWorkspaces() {
      try {
        const token = await getPrivateApiToken();
        const result = await apiRequest<WorkspaceSummary[]>("/workspaces", token);
        if (!active) return;
        setWorkspaces(result);
        if (result.length === 1) {
          router.replace(workspaceDashboardPath(result[0].slug));
        }
      } catch (requestError) {
        if (active) {
          setError(
            requestError instanceof Error
              ? requestError.message
              : "Workspaces could not be loaded.",
          );
        }
      } finally {
        if (active) {
          setOrigin(window.location.origin);
          setLoading(false);
        }
      }
    }
    void loadWorkspaces();
    return () => {
      active = false;
    };
  }, [router]);

  function updateName(value: string) {
    setName(value);
    setSlug((current) => {
      if (current && current !== slugFromName(name)) return current;
      return slugFromName(value);
    });
  }

  async function createWorkspace(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      const token = await getPrivateApiToken();
      const workspace = await apiRequest<WorkspaceSummary>("/workspaces", token, {
        method: "POST",
        body: JSON.stringify({ name: name.trim(), slug: slug.trim() }),
      });
      router.replace(workspaceDashboardPath(workspace.slug));
      router.refresh();
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Workspace could not be created.",
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="public-page console-page">
      <header className="public-page-header">
        <p className="eyebrow">YOUR ACCOUNT</p>
        <h1>Choose a workspace.</h1>
        <p>Signed in as {email}</p>
      </header>
      <div className="console-user">
        <span className="user-avatar">{email.slice(0, 1).toUpperCase()}</span>
        <span>{email}</span>
        <SignOutButton />
      </div>
      {error && <p className="auth-form-error" role="alert">{error}</p>}
      {loading ? (
        <p className="auth-loading" role="status">Loading your workspaces…</p>
      ) : workspaces.length > 1 ? (
        <div className="workspace-list">
          {workspaces.map((workspace) => (
            <Link
              className="workspace-choice"
              href={workspaceDashboardPath(workspace.slug)}
              key={workspace.id}
            >
              <span className="workspace-avatar">{workspace.name.slice(0, 2).toUpperCase()}</span>
              <span><b>{workspace.name}</b><small>{workspace.role} · {workspace.slug}</small></span>
              <ArrowRight size={16} />
            </Link>
          ))}
          <button className="button button-quiet" onClick={() => setWorkspaces([])} type="button">
            <Plus size={15} /> Create a workspace
          </button>
        </div>
      ) : (
        <section className="auth-form-card workspace-create-card" aria-labelledby="workspace-create-title">
          <h2 id="workspace-create-title">Create your first workspace</h2>
          <p className="auth-form-description">
            Your account will become its owner. Invite team members after workspace access is enabled.
          </p>
          <form className="auth-form" onSubmit={(event) => void createWorkspace(event)}>
            <label>
              <span>Workspace name</span>
              <input
                autoFocus
                maxLength={160}
                onChange={(event) => updateName(event.target.value)}
                required
                value={name}
              />
            </label>
            <label>
              <span>Workspace URL slug</span>
              <input
                maxLength={64}
                onChange={(event) => setSlug(event.target.value.toLowerCase())}
                pattern="[a-z0-9](?:[a-z0-9-]*[a-z0-9])?"
                required
                value={slug}
              />
            </label>
            <p className="workspace-url-preview">
              Workspace URL: <span>{origin}{workspaceDashboardPath(slug || "your-workspace")}</span>
            </p>
            <button className="button button-primary auth-form-submit" disabled={saving} type="submit">
              {saving ? "Creating…" : "Create workspace"}
            </button>
          </form>
        </section>
      )}
    </div>
  );
}

function slugFromName(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 64);
}

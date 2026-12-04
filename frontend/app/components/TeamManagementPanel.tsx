"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { apiRequest } from "../lib/api";
import { usePrivateApiAccess } from "../lib/use-private-api-access";
import type { TeamInvitation, TeamOverview } from "../api/schemas/team";

export function TeamManagementPanel({ workspaceSlug }: { workspaceSlug: string }) {
  const { getToken } = usePrivateApiAccess();
  const [team, setTeam] = useState<TeamOverview | null>(null);
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const request = useCallback(
    async <T,>(path: string, init: RequestInit = {}) => {
      const token = await getToken();
      return apiRequest<T>(
        `/w/${encodeURIComponent(workspaceSlug)}/settings/team${path}`,
        token,
        init,
      );
    },
    [getToken, workspaceSlug],
  );

  const refresh = useCallback(async () => {
    setError("");
    try {
      setTeam(await request<TeamOverview>(""));
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Team details could not be loaded.",
      );
    }
  }, [request]);

  useEffect(() => {
    let active = true;
    async function loadTeam() {
      try {
        const overview = await request<TeamOverview>("");
        if (active) setTeam(overview);
      } catch (requestError) {
        if (!active) return;
        setError(
          requestError instanceof Error
            ? requestError.message
            : "Team details could not be loaded.",
        );
      }
    }

    void loadTeam();
    return () => {
      active = false;
    };
  }, [request]);

  async function invite(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy("invite");
    setError("");
    setSuccess("");
    try {
      await request<TeamInvitation>("/invitations", {
        method: "POST",
        body: JSON.stringify({ email, role: "member" }),
      });
      setEmail("");
      setSuccess("Invitation sent. It expires in seven days and can be used once.");
      await refresh();
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "The invitation could not be sent.",
      );
    } finally {
      setBusy("");
    }
  }

  async function cancelInvitation(invitationId: string) {
    setBusy(invitationId);
    setError("");
    try {
      await request<TeamInvitation>(`/invitations/${encodeURIComponent(invitationId)}`, {
        method: "DELETE",
      });
      await refresh();
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "The invitation could not be canceled.",
      );
    } finally {
      setBusy("");
    }
  }

  async function removeMember(userId: string) {
    if (!window.confirm("Remove this member from the workspace?")) return;
    setBusy(userId);
    setError("");
    try {
      await request<void>(`/members/${encodeURIComponent(userId)}`, { method: "DELETE" });
      await refresh();
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "The member could not be removed.",
      );
    } finally {
      setBusy("");
    }
  }

  return (
    <section className="settings-card" aria-labelledby="team-management-heading">
      <div className="settings-card-heading">
        <div>
          <h2 id="team-management-heading">Team members</h2>
          <p>Workspace owners can invite verified accounts and remove members.</p>
        </div>
      </div>
      {error && <p className="settings-form-error" role="alert">{error}</p>}
      {success && <p className="settings-form-success" role="status">{success}</p>}
      {!team ? (
        <p className="billing-state">Loading team details…</p>
      ) : (
        <>
          {team.can_manage && (
            <form className="ingest-key-create" onSubmit={(event) => void invite(event)}>
              <label className="form-field">
                <span>Invite by email</span>
                <input
                  autoComplete="email"
                  onChange={(event) => setEmail(event.target.value)}
                  required
                  type="email"
                  value={email}
                />
              </label>
              <button className="button button-primary" disabled={busy !== ""} type="submit">
                {busy === "invite" ? "Sending…" : "Send invitation"}
              </button>
            </form>
          )}
          <div className="team-member-list">
            {team.members.map((member) => (
              <div className="team-member-row" key={member.user_id}>
                <span>
                  <b>{member.email ?? `Member ${member.user_id.slice(0, 8)}`}</b>
                  <small>{member.role}</small>
                </span>
                {team.can_manage && member.role !== "owner" && (
                  <button
                    className="button button-quiet"
                    disabled={busy !== ""}
                    onClick={() => void removeMember(member.user_id)}
                    type="button"
                  >
                    {busy === member.user_id ? "Removing…" : "Remove"}
                  </button>
                )}
              </div>
            ))}
          </div>
          {team.invitations.length > 0 && (
            <div className="team-invitation-list">
              <h3>Invitations</h3>
              {team.invitations.map((invitation) => (
                <div className="team-member-row" key={invitation.id}>
                  <span>
                    <b>{invitation.email}</b>
                    <small>{invitation.status} · expires {new Date(invitation.expires_at).toLocaleDateString()}</small>
                  </span>
                  {team.can_manage && invitation.status === "pending" && (
                    <button
                      className="button button-quiet"
                      disabled={busy !== ""}
                      onClick={() => void cancelInvitation(invitation.id)}
                      type="button"
                    >
                      {busy === invitation.id ? "Canceling…" : "Cancel invite"}
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
          {!team.can_manage && (
            <p className="settings-notice">
              Only a workspace owner can invite or remove members.
            </p>
          )}
        </>
      )}
    </section>
  );
}

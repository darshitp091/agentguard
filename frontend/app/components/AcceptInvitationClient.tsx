"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { PublicNotice } from "./PublicPage";
import { ApiError, apiRequest } from "../lib/api";
import { getPrivateApiToken } from "../lib/private-api-access";

interface AcceptedInvitation {
  workspace_slug: string;
}

export function AcceptInvitationClient() {
  const router = useRouter();
  const started = useRef(false);
  const [message, setMessage] = useState("Checking your invitation…");
  const [needsSignIn, setNeedsSignIn] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    let active = true;

    void (async () => {
      const currentUrl = new URL(window.location.href);
      const fragment = new URLSearchParams(currentUrl.hash.slice(1));
      const token =
        currentUrl.searchParams.get("token") ??
        fragment.get("token") ??
        window.sessionStorage.getItem("agentguard-invitation-token");
      if (!token) {
        setError("This invitation link is missing its token. Ask the workspace owner to send another invitation.");
        return;
      }
      window.sessionStorage.setItem("agentguard-invitation-token", token);
      if (currentUrl.searchParams.has("token") || fragment.has("token")) {
        currentUrl.searchParams.delete("token");
        currentUrl.hash = "";
        window.history.replaceState(null, "", currentUrl.toString());
      }

      try {
        const accessToken = await getPrivateApiToken();
        if (!active) return;
        setMessage("Accepting your invitation…");
        const result = await apiRequest<AcceptedInvitation>(
          "/invitations/accept",
          accessToken,
          {
            method: "POST",
            body: JSON.stringify({ token }),
          },
        );
        window.sessionStorage.removeItem("agentguard-invitation-token");
        router.replace(`/w/${encodeURIComponent(result.workspace_slug)}/dashboard`);
        router.refresh();
      } catch (requestError) {
        if (!active) return;
        if (requestError instanceof ApiError && requestError.status === 401) {
          setNeedsSignIn(true);
          setMessage("Sign in or create an account with the invited email address to continue.");
          return;
        }
        setError(
          requestError instanceof Error
            ? requestError.message
            : "The invitation could not be accepted.",
        );
      }
    })();

    return () => {
      active = false;
    };
  }, [router]);

  return (
    <div className="public-page">
      <PublicNotice title={error ? "Invitation not accepted" : "Workspace invitation"}>
        {error ? (
          <p role="alert">{error}</p>
        ) : (
          <>
            <p role="status">{message}</p>
            {needsSignIn && (
              <div className="public-action-row">
                <Link className="button button-primary" href="/sign-in?next=%2Faccept-invitation">
                  Sign in
                </Link>
                <Link className="button button-quiet" href="/sign-up?next=%2Faccept-invitation">
                  Create account
                </Link>
              </div>
            )}
          </>
        )}
      </PublicNotice>
    </div>
  );
}

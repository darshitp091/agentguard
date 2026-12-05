import { MarketingShell } from "./MarketingShell";
import { PublicPageHeader } from "./PublicPage";
import { AuthForm, type AuthFormMode, type AuthNotice } from "./AuthForm";
import { AuthEntrance } from "./PublicMotion";

interface AuthPageProps {
  mode: AuthFormMode;
  nextPath?: string;
  notice?: AuthNotice;
}

const pageCopy: Record<AuthFormMode, { eyebrow: string; title: string; description: string }> = {
  "sign-in": {
    eyebrow: "ACCOUNT",
    title: "Sign in to AgentGuard.",
    description: "Access your verified workspaces and task-cost data.",
  },
  "sign-up": {
    eyebrow: "GET STARTED",
    title: "Create an AgentGuard account.",
    description: "Set up your account, verify your email, then create a workspace.",
  },
  "verify-email": {
    eyebrow: "EMAIL VERIFICATION",
    title: "Check your email.",
    description: "Verify your address before you create your first workspace.",
  },
  "magic-link": {
    eyebrow: "PASSWORDLESS SIGN IN",
    title: "Sign in with a secure email link.",
    description: "The sign-in link expires and can only be used once.",
  },
  "forgot-password": {
    eyebrow: "ACCOUNT RECOVERY",
    title: "Get back into your account.",
    description: "Request a time-limited password-reset link.",
  },
  "reset-password": {
    eyebrow: "ACCOUNT RECOVERY",
    title: "Secure your account again.",
    description: "Set a new password using the link sent to your email.",
  },
};

export function AuthPage({ mode, nextPath, notice }: AuthPageProps) {
  const copy =
    mode === "verify-email" && notice === "already-active"
      ? {
          eyebrow: "ACCOUNT",
          title: "Your account is active.",
          description: "Continue to AgentGuard to set up or select a workspace.",
        }
      : pageCopy[mode];
  return (
    <MarketingShell>
      <AuthEntrance className="public-page auth-page">
        <div className="auth-intro">
          <PublicPageHeader
            description={copy.description}
            eyebrow={copy.eyebrow}
            title={copy.title}
          />
          <div className="auth-trace" aria-hidden="true">
            <span /><span /><span /><i /><strong />
          </div>
          <p className="auth-privacy-note">
            Supabase securely manages your password and session. Never share your password or
            verification links.
          </p>
        </div>
        <AuthForm mode={mode} nextPath={nextPath} notice={notice} />
      </AuthEntrance>
    </MarketingShell>
  );
}

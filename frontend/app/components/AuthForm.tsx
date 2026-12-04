"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { KeyRound, Mail, ShieldCheck } from "lucide-react";
import { createSupabaseBrowserClient } from "../lib/supabase-browser";
import { getAuthCallbackUrl } from "../lib/auth-callback-url";
import {
  getPasswordRequirements,
  PASSWORD_MIN_LENGTH,
} from "../lib/password-policy";

export type AuthFormMode =
  | "sign-in"
  | "sign-up"
  | "verify-email"
  | "magic-link"
  | "forgot-password"
  | "reset-password";

export type AuthNotice =
  | "already-active"
  | "auth-unconfigured"
  | "invalid-link"
  | "password-updated";

interface AuthFormProps {
  mode: AuthFormMode;
  nextPath?: string;
  notice?: AuthNotice;
}

const headings: Record<AuthFormMode, { title: string; description: string }> = {
  "sign-in": {
    title: "Welcome back",
    description: "Sign in to open your AgentGuard workspaces.",
  },
  "sign-up": {
    title: "Create your account",
    description: "Verify your email before you create your first workspace.",
  },
  "verify-email": {
    title: "Check your email",
    description:
      "Follow the verification link we sent before signing in. If it does not arrive, request another below.",
  },
  "magic-link": {
    title: "Sign in with an email link",
    description: "We’ll send a one-time sign-in link to your email address.",
  },
  "forgot-password": {
    title: "Reset your password",
    description: "We’ll send a secure password-reset link to your inbox.",
  },
  "reset-password": {
    title: "Choose a new password",
    description: "Use a strong password that meets each requirement below.",
  },
};

export function AuthForm({
  mode,
  nextPath = "/console",
  notice,
}: AuthFormProps) {
  const router = useRouter();
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const heading = headings[mode];
  const requirements = getPasswordRequirements(password);
  const isAlreadyActive = mode === "verify-email" && notice === "already-active";
  const noticeText = getNoticeText(notice, mode);
  const showsEmail = mode !== "reset-password" && !isAlreadyActive;
  const showsName = mode === "sign-up";
  const showsPassword =
    mode === "sign-in" || mode === "sign-up" || mode === "reset-password";
  const confirmsPassword = mode === "sign-up" || mode === "reset-password";
  const showsPasswordRequirements =
    mode === "sign-up" || mode === "reset-password";

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setSuccess("");

    if (mode === "sign-up" && !fullName.trim()) {
      setError("Enter your name.");
      return;
    }
    if (
      showsPasswordRequirements &&
      requirements.some((requirement) => !requirement.met)
    ) {
      setError("Your password must meet every requirement shown below.");
      return;
    }
    if (confirmsPassword && password !== confirmation) {
      setError("The passwords do not match.");
      return;
    }

    setBusy(true);
    try {
      const supabase = createSupabaseBrowserClient();
      const normalizedEmail = email.trim().toLowerCase();

      if (mode === "sign-in") {
        const { error: signInError } = await supabase.auth.signInWithPassword({
          email: normalizedEmail,
          password,
        });
        if (signInError) throw signInError;
        router.replace(nextPath);
        router.refresh();
      } else if (mode === "sign-up") {
        const { data, error: signUpError } = await supabase.auth.signUp({
          email: normalizedEmail,
          password,
          options: {
            emailRedirectTo: getAuthCallbackUrl(nextPath),
            data: { full_name: fullName.trim() },
          },
        });
        if (signUpError) throw signUpError;

        const params = new URLSearchParams({ next: nextPath });
        if (data.session) params.set("status", "already-active");
        router.replace(`/verify-email?${params.toString()}`);
        router.refresh();
      } else if (mode === "verify-email") {
        const { error: resendError } = await supabase.auth.resend({
          type: "signup",
          email: normalizedEmail,
          options: { emailRedirectTo: getAuthCallbackUrl(nextPath) },
        });
        if (resendError) throw resendError;
        setSuccess(
          "If this address needs verification, a fresh link is on its way. Check your inbox and spam folder.",
        );
      } else if (mode === "magic-link") {
        const { error: magicLinkError } = await supabase.auth.signInWithOtp({
          email: normalizedEmail,
          options: {
            emailRedirectTo: getAuthCallbackUrl(nextPath, "magic-link"),
            shouldCreateUser: false,
          },
        });
        if (magicLinkError) throw magicLinkError;
        setSuccess("If an account exists for that email, a sign-in link is on its way.");
      } else if (mode === "forgot-password") {
        const { error: resetError } = await supabase.auth.resetPasswordForEmail(
          normalizedEmail,
          { redirectTo: getAuthCallbackUrl("/reset-password") },
        );
        if (resetError) throw resetError;
        setSuccess("If an account exists for that email, a reset link is on its way.");
      } else {
        const { error: updateError } = await supabase.auth.updateUser({ password });
        if (updateError) throw updateError;
        setSuccess("Your password has been updated. You can continue to your account.");
      }
    } catch (requestError) {
      setError(getAuthErrorMessage(requestError, mode));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="auth-component">
      <section
        className="auth-form-card"
        aria-labelledby="auth-form-heading"
        data-auth-mode={mode}
      >
        <span className="auth-form-icon">
          {mode === "forgot-password" || mode === "reset-password" ? (
            <KeyRound size={18} />
          ) : mode === "sign-up" || mode === "verify-email" || mode === "magic-link" ? (
            <Mail size={18} />
          ) : (
            <ShieldCheck size={18} />
          )}
        </span>
        <h2 id="auth-form-heading">{isAlreadyActive ? "Account active" : heading.title}</h2>
        <p className="auth-form-description">
          {isAlreadyActive
            ? "Your account has an active session."
            : mode === "verify-email"
              ? "If an account needs verification, follow the link sent to your email in this browser. You can request another below."
              : heading.description}
        </p>

        {noticeText && (
          <p
            className={
              notice === "password-updated"
                ? "auth-form-success"
                : "auth-form-notice"
            }
            role="status"
          >
            {noticeText}
          </p>
        )}

        {isAlreadyActive ? (
          <Link className="button button-primary auth-form-submit" href={nextPath}>
            Continue to AgentGuard
          </Link>
        ) : (
          <form className="auth-form" onSubmit={(event) => void submit(event)}>
            {showsName && (
              <label>
                <span>Full name</span>
                <input
                  autoComplete="name"
                  autoFocus
                  maxLength={100}
                  onChange={(event) => setFullName(event.target.value)}
                  required
                  value={fullName}
                />
              </label>
            )}
            {showsEmail && (
              <label>
                <span>Email address</span>
                <input
                  autoComplete="email"
                  autoFocus={!showsName}
                  onChange={(event) => setEmail(event.target.value)}
                  required
                  type="email"
                  value={email}
                />
              </label>
            )}
            {showsPassword && (
              <>
                <label>
                  <span>{mode === "reset-password" ? "New password" : "Password"}</span>
                  <input
                    autoComplete={mode === "sign-in" ? "current-password" : "new-password"}
                    minLength={
                      showsPasswordRequirements ? PASSWORD_MIN_LENGTH : undefined
                    }
                    onChange={(event) => setPassword(event.target.value)}
                    required
                    type="password"
                    value={password}
                  />
                </label>
                {showsPasswordRequirements && (
                  <ul className="auth-password-requirements" aria-label="Password requirements">
                    {requirements.map((requirement) => (
                      <li
                        aria-label={`${requirement.label}: ${requirement.met ? "met" : "not met"}`}
                        data-met={requirement.met}
                        key={requirement.id}
                      >
                        <span aria-hidden="true">{requirement.met ? "✓" : "○"}</span>
                        {requirement.label}
                      </li>
                    ))}
                  </ul>
                )}
              </>
            )}
            {confirmsPassword && (
              <label>
                <span>Confirm password</span>
                <input
                  autoComplete="new-password"
                  minLength={PASSWORD_MIN_LENGTH}
                  onChange={(event) => setConfirmation(event.target.value)}
                  required
                  type="password"
                  value={confirmation}
                />
              </label>
            )}
            {error && <p className="auth-form-error" role="alert">{error}</p>}
            {success && <p className="auth-form-success" role="status">{success}</p>}
            <button className="button button-primary auth-form-submit" disabled={busy} type="submit">
              {busy ? "Please wait…" : submitLabel(mode)}
            </button>
          </form>
        )}

        <nav className="auth-help-links" aria-label="Account help">
          {mode === "sign-in" && (
            <>
              <Link href="/forgot-password">Forgot password?</Link>
              <Link href={`/verify-email?next=${encodeURIComponent(nextPath)}`}>Resend verification</Link>
              <Link href={`/magic-link?next=${encodeURIComponent(nextPath)}`}>Email me a sign-in link</Link>
              <Link href={`/sign-up?next=${encodeURIComponent(nextPath)}`}>Create an account</Link>
            </>
          )}
          {mode === "sign-up" && <Link href={`/sign-in?next=${encodeURIComponent(nextPath)}`}>Already have an account? Sign in</Link>}
          {mode === "verify-email" && <Link href={`/sign-in?next=${encodeURIComponent(nextPath)}`}>Back to sign in</Link>}
          {mode === "magic-link" && <Link href={`/sign-in?next=${encodeURIComponent(nextPath)}`}>Back to password sign in</Link>}
          {(mode === "forgot-password" || mode === "reset-password") && (
            <Link href="/sign-in">Back to sign in</Link>
          )}
          {mode === "reset-password" && success && (
            <Link href="/console">Continue to your account</Link>
          )}
        </nav>
      </section>
    </div>
  );
}

function getNoticeText(notice: AuthNotice | undefined, mode: AuthFormMode): string {
  if (notice === "already-active") {
    return "Supabase created an active session immediately, so it did not send a verification link. Enable email confirmations in Supabase Auth if every new account must verify first.";
  }
  if (notice === "auth-unconfigured") {
    return "Supabase Auth is not configured for this app. Check the frontend Supabase URL and publishable key.";
  }
  if (notice === "invalid-link") {
    if (mode === "forgot-password") {
      return "That reset link is invalid or expired. Request a new one below.";
    }
    if (mode === "magic-link") {
      return "That sign-in link is invalid, expired, or already used. Request a new one below.";
    }
    return "That verification link is invalid, expired, or already used. Request a fresh link below.";
  }
  if (notice === "password-updated") {
    return "Your password was updated. Sign in with your new password.";
  }
  return "";
}

function getAuthErrorMessage(error: unknown, mode: AuthFormMode): string {
  const message = error instanceof Error ? error.message : "";
  const normalizedMessage = message.toLowerCase();
  const code =
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    typeof error.code === "string"
      ? error.code.toLowerCase()
      : "";

  if (
    mode === "sign-in" &&
    (code === "email_not_confirmed" || normalizedMessage.includes("email not confirmed"))
  ) {
    return "Verify your email before signing in. Use Resend verification to request a fresh link.";
  }
  if (
    mode === "sign-in" &&
    (code === "invalid_credentials" ||
      normalizedMessage.includes("invalid login credentials"))
  ) {
    return "Email or password is incorrect. If you just signed up, verify your email first; otherwise reset your password.";
  }
  if (
    normalizedMessage.includes("rate limit") ||
    normalizedMessage.includes("too many requests")
  ) {
    return "Too many attempts. Wait a few minutes before requesting another email or trying again.";
  }
  if (
    normalizedMessage.includes("weak password") ||
    normalizedMessage.includes("password should")
  ) {
    return "Choose a password that meets every requirement shown in the form.";
  }
  if (
    mode === "sign-up" &&
    (code === "user_already_exists" ||
      normalizedMessage.includes("user already registered"))
  ) {
    return "An account may already exist for this email. Try signing in or resetting your password.";
  }
  return message || "Authentication could not be completed. Try again.";
}

function submitLabel(mode: AuthFormMode): string {
  switch (mode) {
    case "sign-in":
      return "Sign in";
    case "sign-up":
      return "Create account";
    case "verify-email":
      return "Resend verification email";
    case "magic-link":
      return "Send sign-in link";
    case "forgot-password":
      return "Send reset link";
    case "reset-password":
      return "Update password";
  }
}

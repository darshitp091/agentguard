import type { Metadata } from "next";
import { AuthPage } from "../components/AuthPage";
import type { AuthNotice } from "../components/AuthForm";
import { safeNextPath } from "../lib/safe-next-path";

export const metadata: Metadata = {
  title: "Verify email | AgentGuard",
  robots: { index: false, follow: false },
};

export default async function VerifyEmailPage({
  searchParams,
}: {
  searchParams: Promise<{
    next?: string | string[];
    status?: string | string[];
  }>;
}) {
  const params = await searchParams;
  const nextPath = safeNextPath(Array.isArray(params.next) ? params.next[0] : params.next);
  const status = Array.isArray(params.status) ? params.status[0] : params.status;
  const notice: AuthNotice | undefined =
    status === "already-active" || status === "invalid-link" ? status : undefined;

  return <AuthPage mode="verify-email" nextPath={nextPath} notice={notice} />;
}

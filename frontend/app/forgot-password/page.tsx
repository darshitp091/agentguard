import type { Metadata } from "next";
import { AuthPage } from "../components/AuthPage";
import type { AuthNotice } from "../components/AuthForm";

export const metadata: Metadata = {
  title: "Forgot password | AgentGuard",
  robots: { index: false, follow: false },
};

export default async function ForgotPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string | string[] }>;
}) {
  const params = await searchParams;
  const status = Array.isArray(params.status) ? params.status[0] : params.status;
  const notice: AuthNotice | undefined =
    status === "invalid-link" ? "invalid-link" : undefined;
  return <AuthPage mode="forgot-password" notice={notice} />;
}

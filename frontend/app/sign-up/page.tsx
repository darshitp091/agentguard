import type { Metadata } from "next";
import { AuthPage } from "../components/AuthPage";
import { safeNextPath } from "../lib/safe-next-path";

export const metadata: Metadata = {
  title: "Create account | AgentGuard",
  robots: { index: false, follow: false },
};

export default async function SignUpPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string | string[] }>;
}) {
  const params = await searchParams;
  const nextPath = safeNextPath(Array.isArray(params.next) ? params.next[0] : params.next);
  return <AuthPage mode="sign-up" nextPath={nextPath} />;
}

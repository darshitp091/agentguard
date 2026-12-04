import type { Metadata } from "next";
import { AuthPage } from "../components/AuthPage";

export const metadata: Metadata = {
  title: "Reset password | AgentGuard",
  robots: { index: false, follow: false },
};

export default function ResetPasswordPage() {
  return <AuthPage mode="reset-password" />;
}

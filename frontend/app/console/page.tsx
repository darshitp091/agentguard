import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { MarketingShell } from "../components/MarketingShell";
import { WorkspaceChooser } from "../components/WorkspaceChooser";
import { createSupabaseServerClient } from "../lib/supabase-server";
import { isSupabaseConfigured } from "../lib/supabase-config";

export const metadata: Metadata = {
  title: "Your account | AgentGuard",
  robots: { index: false, follow: false },
};

export default async function ConsolePage() {
  if (!isSupabaseConfigured()) {
    return (
      <MarketingShell>
        <div className="public-page">
          <p className="eyebrow">ACCOUNT</p>
          <h1>Authentication is not configured.</h1>
          <p>Set the Supabase project URL and publishable key to enable sign-in.</p>
        </div>
      </MarketingShell>
    );
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.getUser();
  if (error && error.name !== "AuthSessionMissingError") throw error;
  if (!data.user) redirect("/sign-in?next=/console");

  return (
    <MarketingShell>
      <WorkspaceChooser email={data.user.email ?? "Your account"} />
    </MarketingShell>
  );
}

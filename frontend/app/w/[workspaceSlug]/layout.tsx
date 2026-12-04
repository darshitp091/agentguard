import { redirect } from "next/navigation";
import { AppShell } from "../../components/AppShell";
import { createSupabaseServerClient } from "../../lib/supabase-server";
import { isSupabaseConfigured } from "../../lib/supabase-config";

type WorkspaceLayoutProps = Readonly<{
  children: React.ReactNode;
  params: Promise<{ workspaceSlug: string }>;
}>;

export default async function WorkspaceLayout({
  children,
  params,
}: WorkspaceLayoutProps) {
  const { workspaceSlug } = await params;
  if (!isSupabaseConfigured()) redirect("/sign-in");

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.getUser();
  if (error && error.name !== "AuthSessionMissingError") throw error;
  if (!data.user) {
    redirect(`/sign-in?next=${encodeURIComponent(`/w/${workspaceSlug}/dashboard`)}`);
  }

  return <AppShell workspaceSlug={workspaceSlug}>{children}</AppShell>;
}

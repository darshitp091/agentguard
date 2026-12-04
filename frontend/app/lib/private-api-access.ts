import { ApiError } from "./api";
import { createSupabaseBrowserClient } from "./supabase-browser";

export async function getPrivateApiToken(): Promise<string> {
  const supabase = createSupabaseBrowserClient();
  const { data, error } = await supabase.auth.getSession();
  if (error || !data.session?.access_token) {
    throw new ApiError("Sign in to access your workspace.", 401);
  }
  return data.session.access_token;
}

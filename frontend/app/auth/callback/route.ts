import { NextResponse, type NextRequest } from "next/server";
import { createSupabaseServerClient } from "../../lib/supabase-server";
import { isSupabaseConfigured } from "../../lib/supabase-config";
import { safeNextPath } from "../../lib/safe-next-path";

export async function GET(request: NextRequest) {
  if (!isSupabaseConfigured()) {
    return NextResponse.redirect(new URL("/sign-in?status=auth-unconfigured", request.url));
  }

  const nextPath = safeNextPath(request.nextUrl.searchParams.get("next"));
  const code = request.nextUrl.searchParams.get("code");
  if (!code) {
    return redirectForInvalidLink(request, nextPath);
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.exchangeCodeForSession(code);
  if (error) {
    return redirectForInvalidLink(request, nextPath);
  }

  return NextResponse.redirect(new URL(nextPath, request.url));
}

function redirectForInvalidLink(request: NextRequest, nextPath: string) {
  if (nextPath === "/reset-password") {
    return NextResponse.redirect(
      new URL("/forgot-password?status=invalid-link", request.url),
    );
  }

  if (request.nextUrl.searchParams.get("flow") === "magic-link") {
    const magicLinkUrl = new URL("/magic-link", request.url);
    magicLinkUrl.searchParams.set("status", "invalid-link");
    magicLinkUrl.searchParams.set("next", nextPath);
    return NextResponse.redirect(magicLinkUrl);
  }

  const verificationUrl = new URL("/verify-email", request.url);
  verificationUrl.searchParams.set("status", "invalid-link");
  verificationUrl.searchParams.set("next", nextPath);
  return NextResponse.redirect(verificationUrl);
}

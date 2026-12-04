export function getAuthCallbackUrl(nextPath: string, flow?: "magic-link"): string {
  const callbackUrl = new URL("/auth/callback", window.location.origin);
  callbackUrl.searchParams.set("next", nextPath);
  if (flow) callbackUrl.searchParams.set("flow", flow);
  return callbackUrl.toString();
}

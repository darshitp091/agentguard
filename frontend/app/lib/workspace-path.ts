export function workspaceDashboardPath(slug: string): string {
  return `/w/${encodeURIComponent(slug)}/dashboard`;
}

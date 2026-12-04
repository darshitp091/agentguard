export default function WorkspaceLoading() {
  return (
    <div className="workspace-loading" role="status" aria-live="polite">
      <span className="loading-indicator" aria-hidden="true" />
      <p>Loading workspace data…</p>
    </div>
  );
}

import Link from "next/link";

export function ApiPageError({ message }: { message: string }) {
  return (
    <section className="empty-state" role="alert">
      <h3>Workspace data could not be loaded</h3>
      <p>{message}</p>
      <Link className="button button-quiet" href="/console">Return to account</Link>
    </section>
  );
}

export function ApiEmptyState({
  title,
  detail,
  action,
}: {
  title: string;
  detail: string;
  action?: React.ReactNode;
}) {
  return (
    <section className="empty-state">
      <h3>{title}</h3>
      <p>{detail}</p>
      {action}
    </section>
  );
}

export function CostQualityNotice() {
  return (
    <div className="cost-quality-notice" role="note">
      Only provider-reported costs are included. Tasks with missing event costs are marked
      incomplete and excluded from complete-task cost averages and trends.
    </div>
  );
}

export function formatCost(value: number, currency = "USD"): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 4,
  }).format(value);
}

export function formatTimestamp(value: string | null): string {
  if (!value) return "Not recorded";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return "Invalid date";
  return new Intl.DateTimeFormat("en-US", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(parsed);
}

export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "The request failed unexpectedly.";
}

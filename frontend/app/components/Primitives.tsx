import Link from "next/link";
import { ArrowDownRight, ArrowUpRight, Check, ChevronRight, CircleAlert, CircleCheck, CircleHelp } from "lucide-react";
export type WorkflowStatus = "good" | "warning" | "critical";

interface PageHeaderProps {
  title: string;
  description?: string;
  action?: React.ReactNode;
  eyebrow?: string;
}

export function PageHeader({ title, description, action, eyebrow }: PageHeaderProps) {
  return (
    <div className="page-header">
      <div>{eyebrow && <p className="eyebrow">{eyebrow}</p>}<h1>{title}</h1>{description && <p className="page-description">{description}</p>}</div>
      {action && <div className="page-header-action">{action}</div>}
    </div>
  );
}

interface StatusBadgeProps {
  status: WorkflowStatus;
  children?: React.ReactNode;
}

export function StatusBadge({ status, children }: StatusBadgeProps) {
  const label = children ?? (status === "good" ? "On target" : status === "warning" ? "Drifting" : "Over target");
  return <span className={`status-badge status-${status}`}><span className="status-dot" />{label}</span>;
}

interface DeltaProps {
  value: number;
  inverse?: boolean;
}

export function Delta({ value, inverse = true }: DeltaProps) {
  const isPositive = value > 0;
  const isGood = inverse ? !isPositive : isPositive;
  const Icon = isPositive ? ArrowUpRight : ArrowDownRight;
  return <span className={`delta ${isGood ? "delta-good" : "delta-bad"}`}><Icon size={14} />{Math.abs(value).toFixed(1)}%</span>;
}

export function SectionHeading({ title, href, linkLabel = "View all" }: { title: string; href?: string; linkLabel?: string }) {
  return <div className="section-heading"><h2>{title}</h2>{href && <Link href={href}>{linkLabel}<ChevronRight size={14} /></Link>}</div>;
}

export function Sparkline({ values, status = "good" }: { values: number[]; status?: WorkflowStatus }) {
  const max = Math.max(...values);
  const min = Math.min(...values);
  const points = values.map((value, index) => {
    const x = (index / (values.length - 1)) * 100;
    const y = 24 - ((value - min) / (max - min || 1)) * 18;
    return `${x},${y}`;
  }).join(" ");
  return <svg className={`sparkline sparkline-${status}`} viewBox="0 0 100 28" aria-label={`Recent ${status} cost trend`} role="img"><polyline points={points} /></svg>;
}

export function EmptyState({ title, detail, action }: { title: string; detail: string; action?: React.ReactNode }) {
  return <div className="empty-state"><span className="empty-icon"><CircleHelp size={19} /></span><h3>{title}</h3><p>{detail}</p>{action}</div>;
}

export function AlertGlyph({ good = false }: { good?: boolean }) {
  return <span className={`alert-glyph ${good ? "alert-glyph-good" : ""}`}>{good ? <CircleCheck size={17} /> : <CircleAlert size={17} />}</span>;
}

export function CheckLabel({ children }: { children: React.ReactNode }) {
  return <span className="check-label"><Check size={14} />{children}</span>;
}

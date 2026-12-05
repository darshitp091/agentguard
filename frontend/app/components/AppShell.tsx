"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Bell,
  CircleHelp,
  Database,
  GitBranch,
  LayoutDashboard,
  Plus,
  Settings2,
  ShieldCheck,
  Upload,
} from "lucide-react";
import { usePrivateApiAccess } from "../lib/use-private-api-access";
import { SignOutButton } from "./SignOutButton";

interface AppShellProps {
  workspaceSlug: string;
  children: React.ReactNode;
}

const navigation = [
  { label: "Overview", path: "dashboard", icon: LayoutDashboard },
  { label: "Workflows", path: "workflows", icon: GitBranch },
  { label: "Alerts", path: "alerts", icon: Bell },
];

const mobileNavigation = [
  { label: "Overview", path: "dashboard", icon: LayoutDashboard },
  { label: "Workflows", path: "workflows", icon: GitBranch },
  { label: "Alerts", path: "alerts", icon: Bell },
  { label: "Connect", path: "onboarding", icon: Upload },
  { label: "Settings", path: "settings", icon: Settings2 },
];

export function AppShell({ workspaceSlug, children }: AppShellProps) {
  const pathname = usePathname();
  const { user } = usePrivateApiAccess();
  const initials = workspaceSlug.slice(0, 2).toUpperCase();
  const supportHref = process.env.NEXT_PUBLIC_SUPPORT_EMAIL
    ? `mailto:${process.env.NEXT_PUBLIC_SUPPORT_EMAIL}`
    : "/contact";
  const hrefFor = (path: string) => `/w/${workspaceSlug}/${path}`;
  const workflowActive = pathname.includes("/workflows") || pathname.includes("/tasks/");
  const activeFor = (path: string) =>
    path === "workflows" ? workflowActive : pathname.endsWith(`/${path}`);

  return (
    <div className="app-shell">
      <a className="workspace-skip-link" href="#workspace-main">Skip to workspace content</a>
      <aside className="sidebar">
        <Link className="sidebar-brand" href="/">
          <span className="brand-mark"><ShieldCheck size={17} strokeWidth={2.2} /></span>
          <span>agentguard</span>
        </Link>
        <div className="workspace-picker-wrap">
          <div className="workspace-picker">
            <span className="workspace-avatar">{initials}</span>
            <span className="workspace-picker-name"><b>{workspaceSlug}</b><small>Workspace</small></span>
          </div>
        </div>
        <p className="nav-caption">WORKSPACE</p>
        <nav className="side-nav" aria-label="Workspace navigation">
          {navigation.map(({ label, path, icon: Icon }) => (
            <Link
              className={`side-nav-link${activeFor(path) ? " is-active" : ""}`}
              href={hrefFor(path)}
              aria-current={activeFor(path) ? "page" : undefined}
              key={path}
            >
              <Icon size={16} strokeWidth={1.8} /><span>{label}</span>
            </Link>
          ))}
          <Link className={`side-nav-link${pathname.endsWith("/onboarding") ? " is-active" : ""}`} href={hrefFor("onboarding")} aria-current={activeFor("onboarding") ? "page" : undefined}>
            <Upload size={16} strokeWidth={1.8} /><span>Connect data</span>
          </Link>
        </nav>
        <div className="sidebar-spacer" />
        <div className="sidebar-health">
          <span className="health-mark"><Database size={15} /></span>
          <span><b>Member access</b><small>Verified membership</small></span>
        </div>
        <nav className="side-nav side-nav-bottom" aria-label="Settings and help">
          <Link className={`side-nav-link${pathname.endsWith("/settings") ? " is-active" : ""}`} href={hrefFor("settings")} aria-current={activeFor("settings") ? "page" : undefined}>
            <Settings2 size={16} strokeWidth={1.8} /><span>Settings</span>
          </Link>
          <Link className="side-nav-link" href={supportHref}><CircleHelp size={16} strokeWidth={1.8} /><span>Help & support</span></Link>
        </nav>
        <div className="sidebar-user">
          <span className="user-avatar">{user?.email?.slice(0, 1).toUpperCase() ?? "?"}</span>
          <span><b>{user?.email ?? "Signed in"}</b><small>{workspaceSlug}</small><SignOutButton /></span>
        </div>
      </aside>

      <div className="app-main">
        <header className="app-topbar">
          <div className="app-topbar-location">
            <Link className="app-mobile-brand" href="/" aria-label="AgentGuard home"><ShieldCheck size={18} /></Link>
            <div className="breadcrumbs"><span>{workspaceSlug}</span><span aria-hidden="true">/</span><b>{getPageName(pathname)}</b></div>
          </div>
          <div className="topbar-actions"><span className="demo-banner"><span className="live-dot" /> Member access verified</span><span className="mobile-signout"><SignOutButton /></span><Link className="topbar-help" href={supportHref} aria-label="Contact AgentGuard support">?</Link></div>
        </header>
        <div className="demo-notice"><span>WORKSPACE SCOPE</span><p>Data is shown for this workspace and its verified members.</p><Link href="/contact">Contact us <Plus size={13} /></Link></div>
        <main className="page-content" id="workspace-main" tabIndex={-1}>{children}</main>
      </div>
      <nav className="mobile-tabs" aria-label="Workspace sections">
        {mobileNavigation.map(({ label, path, icon: Icon }) => (
          <Link className={activeFor(path) ? "is-active" : ""} href={hrefFor(path)} aria-current={activeFor(path) ? "page" : undefined} key={path}>
            <Icon size={19} /><span>{label}</span>
          </Link>
        ))}
      </nav>
    </div>
  );
}

function getPageName(pathname: string): string {
  if (pathname.endsWith("/dashboard")) return "Overview";
  if (pathname.endsWith("/alerts")) return "Alerts";
  if (pathname.endsWith("/settings")) return "Settings";
  if (pathname.endsWith("/onboarding")) return "Connect data";
  if (pathname.includes("/workflows/")) return "Workflow detail";
  if (pathname.includes("/tasks/")) return "Task detail";
  if (pathname.endsWith("/workflows")) return "Workflows";
  return "Overview";
}

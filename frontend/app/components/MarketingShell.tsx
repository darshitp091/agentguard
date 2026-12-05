import Link from "next/link";
import { ShieldCheck } from "lucide-react";
import { PublicHeader } from "./PublicHeader";
import { PublicSmoothScroll } from "./PublicSmoothScroll";

export function MarketingShell({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <div className="public-experience">
      <PublicSmoothScroll />
      <PublicHeader />
      <noscript><style>{".scroll-reveal, .auth-entrance { opacity: 1 !important; transform: none !important; }"}</style></noscript>
      <main className="marketing">{children}</main>
      <footer className="public-footer">
        <div className="public-footer-inner">
          <div className="public-footer-brand">
            <Link className="wordmark" href="/">
              <span className="brand-mark"><ShieldCheck size={17} /></span>
              <span>agentguard</span>
            </Link>
            <p>Know the cost of work that gets done.</p>
            <span className="public-preview-label">Product preview · Sample data</span>
          </div>
          <div className="public-footer-group">
            <h2>Explore</h2>
            <Link href="/product">Product</Link>
            <Link href="/about">About</Link>
            <Link href="/integrations">Integrations</Link>
            <Link href="/pricing">Pricing</Link>
          </div>
          <div className="public-footer-group">
            <h2>Resources</h2>
            <Link href="/docs">Documentation</Link>
            <Link href="/security">Security</Link>
            <Link href="/contact">Contact</Link>
          </div>
          <div className="public-footer-group">
            <h2>Legal</h2>
            <Link href="/terms">Terms <span>Draft</span></Link>
            <Link href="/privacy">Privacy <span>Draft</span></Link>
          </div>
        </div>
        <div className="public-footer-bottom">
          <span>© {new Date().getFullYear()} AgentGuard</span>
          <span>Pricing, legal terms and production integrations are not yet available.</span>
        </div>
      </footer>
    </div>
  );
}

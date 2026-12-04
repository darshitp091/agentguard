import type { Metadata } from "next";
import Link from "next/link";
import { ArrowUpRight, BookOpen, CircleDashed } from "lucide-react";
import { MarketingShell } from "../components/MarketingShell";
import { PublicPageHeader } from "../components/PublicPage";
import { RevealSection } from "../components/PublicMotion";
import { docPages } from "../lib/docs";

export const metadata: Metadata = {
  title: "Documentation | AgentGuard",
  description: "Quickstart, event upload, and preview framework integration guides.",
};

const statusLabels = {
  published: "Available",
  preview: "Preview",
  "in-progress": "In progress",
  planned: "Planned",
};

export default function DocsIndexPage() {
  return (
    <MarketingShell>
      <div className="public-page docs-index">
        <PublicPageHeader
          eyebrow="DOCUMENTATION"
          title="Guides for understanding and adopting AgentGuard."
          description="Use the current setup and event-upload guides, and check each guide's status before applying it to production."
        />
        <RevealSection className="docs-list" aria-label="Documentation guide list">
          {docPages.map((page) => {
            const available = page.status === "published" || page.status === "preview";
            const Icon = available ? BookOpen : CircleDashed;
            const content = (
              <>
                <span className="docs-row-icon"><Icon size={17} /></span>
                <span className="docs-row-copy"><strong>{page.title}</strong><small>{page.description}</small></span>
                <span className={`docs-status docs-status-${page.status}`}>{statusLabels[page.status]}</span>
                {available && <ArrowUpRight size={16} className="docs-row-arrow" />}
              </>
            );
            return available ? (
              <Link className="docs-row" href={`/docs/${page.slug}`} key={page.slug}>{content}</Link>
            ) : (
              <div className="docs-row docs-row-unavailable" key={page.slug} aria-disabled="true">{content}</div>
            );
          })}
        </RevealSection>
        <p className="public-footnote">
          Preview adapters still need version-specific framework and live-backend validation.
        </p>
      </div>
    </MarketingShell>
  );
}

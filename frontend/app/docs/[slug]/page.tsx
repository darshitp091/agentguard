import type { Metadata } from "next";
import { readFile } from "node:fs/promises";
import path from "node:path";
import Link from "next/link";
import { notFound } from "next/navigation";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { MarketingShell } from "../../components/MarketingShell";
import { RevealSection } from "../../components/PublicMotion";
import { getDocPage, docPages } from "../../lib/docs";

type DocRouteProps = Readonly<{ params: Promise<{ slug: string }> }>;

export const dynamicParams = false;

export function generateStaticParams() {
  return docPages
    .filter((page) => page.status === "published" || page.status === "preview")
    .map((page) => ({ slug: page.slug }));
}

export async function generateMetadata({ params }: DocRouteProps): Promise<Metadata> {
  const { slug } = await params;
  const page = getDocPage(slug);
  if (!page || !page.file || (page.status !== "published" && page.status !== "preview")) {
    return { title: "Guide unavailable | AgentGuard" };
  }
  return {
    title: `${page.title} | AgentGuard Docs`,
    description: page.description,
  };
}

export default async function DocArticlePage({ params }: DocRouteProps) {
  const { slug } = await params;
  const page = getDocPage(slug);
  if (!page || !page.file || (page.status !== "published" && page.status !== "preview")) {
    notFound();
  }

  const candidates = [
    path.resolve(process.cwd(), "docs", page.file),
    path.resolve(process.cwd(), "..", "docs", page.file),
  ];
  let markdown = "";
  let lastError: unknown = null;
  for (const markdownPath of candidates) {
    try {
      markdown = await readFile(markdownPath, "utf8");
      lastError = null;
      break;
    } catch (error) {
      lastError = error;
    }
  }
  if (!markdown && lastError) throw lastError;

  return (
    <MarketingShell>
      <div className="public-page docs-article-page">
        <nav className="docs-breadcrumb" aria-label="Breadcrumb">
          <Link href="/docs">Documentation</Link><span aria-hidden="true">/</span><span>{page.title}</span>
        </nav>
        <RevealSection>
          <article className="docs-article">
            <header><p className="eyebrow">AGENTGUARD GUIDE</p><h1>{page.title}</h1></header>
            <div className="markdown-content">
              <ReactMarkdown remarkPlugins={[remarkGfm]}>{markdown}</ReactMarkdown>
            </div>
          </article>
        </RevealSection>
      </div>
    </MarketingShell>
  );
}

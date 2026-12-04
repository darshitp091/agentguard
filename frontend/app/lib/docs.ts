export type DocStatus = "published" | "preview" | "in-progress" | "planned";

export interface DocPage {
  slug: string;
  title: string;
  description: string;
  status: DocStatus;
  file?: string;
}

export const docPages: DocPage[] = [
  {
    slug: "quickstart",
    title: "Quickstart",
    description: "Set up an authenticated workspace, upload execution events, and interpret task-cost data.",
    status: "published",
    file: "quickstart.md",
  },
  {
    slug: "framework-guides",
    title: "Framework integrations",
    description: "Preview setup instructions for Python framework adapters, TypeScript SDK usage, and provider metadata capture.",
    status: "preview",
    file: "framework-integrations.md",
  },
  {
    slug: "event-schema",
    title: "Event upload schema",
    description: "Supported JSON/JSONL upload formats, event fields, task correlation, and current limitations.",
    status: "published",
    file: "sdk-event-schema.md",
  },
  {
    slug: "multi-agent-patterns",
    title: "Multi-agent workflow patterns",
    description: "Preview patterns for shared task references, child agents, retries, model changes, and avoiding double counting.",
    status: "preview",
    file: "multi-agent-patterns.md",
  },
  {
    slug: "security-privacy",
    title: "Security and privacy",
    description: "Product security and data-handling guidance is still being prepared for review.",
    status: "in-progress",
  },
  {
    slug: "team-administration",
    title: "Team administration",
    description: "Manage workspace details, member invitations, and team access.",
    status: "published",
    file: "team-administration.md",
  },
];

export function getDocPage(slug: string): DocPage | undefined {
  return docPages.find((page) => page.slug === slug);
}

import { FileWarning } from "lucide-react";
import { MarketingShell } from "./MarketingShell";
import { PublicNotice, PublicPageHeader } from "./PublicPage";

export interface LegalSection {
  heading: string;
  body: string;
}

export function LegalDraft({
  title,
  description,
  sections,
}: Readonly<{
  title: string;
  description: string;
  sections: LegalSection[];
}>) {
  return (
    <MarketingShell>
      <div className="public-page legal-page">
        <PublicPageHeader eyebrow="LEGAL · DRAFT" title={title} description={description} />
        <PublicNotice title="Draft only — not approved for use" tone="warning">
          <p>
            This page is a review placeholder, not a binding agreement or a complete privacy
            notice. It must not be used as final legal text until reviewed and approved by
            qualified counsel and the responsible business owner.
          </p>
        </PublicNotice>
        <p className="legal-updated"><FileWarning size={14} /> Draft · publication pending legal review</p>
        <div className="legal-sections">
          {sections.map((section) => (
            <section key={section.heading}>
              <h2>{section.heading}</h2>
              <p>{section.body}</p>
            </section>
          ))}
        </div>
      </div>
    </MarketingShell>
  );
}

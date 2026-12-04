import type { Metadata } from "next";
import { Mail } from "lucide-react";
import { MarketingShell } from "../components/MarketingShell";
import { PublicNotice, PublicPageHeader } from "../components/PublicPage";

export const metadata: Metadata = {
  title: "Contact | AgentGuard",
  description: "Contact information for AgentGuard.",
};

export default function ContactPage() {
  const supportEmail = process.env.NEXT_PUBLIC_SUPPORT_EMAIL?.trim();

  return (
    <MarketingShell>
      <div className="public-page contact-page">
        <PublicPageHeader
          eyebrow="CONTACT"
          title="Talk with the AgentGuard team."
          description="For product questions and launch updates, use the configured contact channel below."
        />
        {supportEmail ? (
          <a className="contact-card" href={`mailto:${supportEmail}`}>
            <span className="contact-card-icon"><Mail size={18} /></span>
            <span><strong>Email AgentGuard</strong><small>{supportEmail}</small></span>
            <Mail size={16} aria-hidden="true" />
          </a>
        ) : (
          <PublicNotice title="Contact email not configured" tone="warning">
            <p>
              Add <code>NEXT_PUBLIC_SUPPORT_EMAIL</code> to the deployment environment before
              publishing a public contact address.
            </p>
          </PublicNotice>
        )}
      </div>
    </MarketingShell>
  );
}

import type { Metadata } from "next";
import { AcceptInvitationClient } from "../components/AcceptInvitationClient";
import { MarketingShell } from "../components/MarketingShell";
import { PublicPageHeader } from "../components/PublicPage";

export const metadata: Metadata = {
  title: "Accept workspace invitation | AgentGuard",
  robots: { index: false, follow: false },
};

export default function AcceptInvitationPage() {
  return (
    <MarketingShell>
      <PublicPageHeader
        eyebrow="WORKSPACE INVITATION"
        title="Join your AgentGuard workspace."
        description="Use the invited email address and a verified account to accept this single-use invitation."
      />
      <AcceptInvitationClient />
    </MarketingShell>
  );
}

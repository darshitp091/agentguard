export interface TeamMember {
  user_id: string;
  email: string | null;
  role: string;
  joined_at: string | null;
}

export interface TeamInvitation {
  id: string;
  email: string;
  role: string;
  created_at: string;
  expires_at: string;
  status: "pending" | "accepted" | "revoked" | "expired";
}

export interface TeamOverview {
  members: TeamMember[];
  invitations: TeamInvitation[];
  can_manage: boolean;
}

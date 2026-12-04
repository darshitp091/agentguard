# Workspace and team administration

Workspace settings and member invitations are available to workspace owners. A signed-in
workspace member can view the settings and team list, but only an owner can make changes.

## Workspace settings

Owners can update the workspace name, timezone, and currency from **Settings**. Timezones must
be recognized IANA names. Currency is an ISO-style three-letter code and becomes locked after
the workspace has recorded its first task, so existing costs are not relabeled.

## Invite a member

1. Configure `APP_URL` and a server-only Supabase Auth admin key
   (`SUPABASE_SECRET_KEY`, or legacy `SUPABASE_SERVICE_ROLE_KEY`) in the backend environment.
   SMTP settings can be used as a fallback delivery provider.
2. Open **Settings → Team members** and enter the invitee's email address.
3. The invitee opens the emailed link, then signs in or creates an account using that same
   email address. Their email must be verified before the invitation can be accepted.

Invitations expire after seven days and can be accepted once. Supabase sends a new account's
invite email; an existing account receives a passwordless sign-in link. Both routes preserve
the invitation token in the URL fragment, remove it from browser history, and store only its
SHA-256 hash in the backend. Owners can cancel pending invitations. A member can be removed
by an owner; workspace owners cannot be removed through this interface.

## Current limits

- Invitations grant the `member` role; the UI does not support role changes.
- Ownership transfer is not available. To change ownership, use a separately reviewed
  administrative process rather than removing an owner.
- An invitation cannot be sent until a Supabase server-only admin key or SMTP delivery is
  configured. Supabase's default email delivery is for controlled testing, has a low send
  limit, and only delivers to authorized project-team addresses. Configure custom SMTP before
  sending customer invitations.
- Workspace creation and switching are separate from this settings page.

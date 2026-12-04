# Supabase Auth

Supabase Auth is the customer identity provider. The frontend uses `@supabase/ssr`
for cookie-backed sessions and supports email/password sign-up and sign-in, email
verification, password recovery, and sign-out. Do not add a second provider or
implement password/session handling locally.

The backend accepts bearer access tokens and validates them with Supabase Auth's
`/auth/v1/user` endpoint using the publishable key. It rejects missing or invalid
tokens, unverified email addresses, and requests when the provider is unavailable.
Tenant APIs must check membership in the database on every request; a client-supplied
workspace slug is a selector, never proof of access. Workspace creation grants the
verified creator the owner role.

Alembic enables row-level security on every application table without adding
browser-facing policies. Supabase Data API roles therefore cannot read or modify
application records directly; use the authenticated backend API, which enforces
workspace membership.

Use `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` in the
frontend, and `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` in the backend. The
publishable key is intended for client use; never expose or commit a Supabase
secret/service-role key. Configure Supabase Auth redirect URLs for the deployed
application before production use. Local auth links return to
`http://localhost:3000/auth/callback`; add that URL and the production callback
URL to the linked project's Auth redirect allowlist. The linked project currently
allows sign-up and requires email confirmation.

The project is linked in the local Supabase CLI, and the reviewed Alembic chain
through `0005_enable_public_rls` is applied to its public schema. The backend
still requires a database connection string at runtime; no customer workspace
data has been created.

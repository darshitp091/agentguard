# Security and privacy

> **Draft outline:** This page is not a certification or legal statement.

The finished guide will explain workspace isolation, authentication, least-privilege
credentials, sensitive-log redaction, retention, deletion, transport and storage protections,
incident contact, and the limits of any available compliance attestations. Publish only verified
controls; do not claim SOC 2 or other certifications that AgentGuard has not completed.

Supabase Auth is the customer authentication provider. Private workspace API
endpoints fail closed when authentication or database configuration is missing,
and verify workspace membership on every request. The public schema migration is
applied through the current Alembic head with RLS enabled and no browser-facing
policies. A backend database connection is still required to serve workspace data.

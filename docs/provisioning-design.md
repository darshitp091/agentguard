# Workspace provisioning status

Workspace provisioning is disabled because AgentGuard currently has no authentication
provider. The former self-provisioning API route and service have been removed from the
local application. Tenant data routes fail closed until an identity provider and
server-enforced membership model are selected and reviewed.

The database schema, including the user and workspace-membership tables, is retained
without modification. No hosted database or Auth data is deleted or migrated by this
change. A future implementation must include an explicit account-linking and tenant
isolation review before workspace provisioning is restored.

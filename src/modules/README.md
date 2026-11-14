# Module conventions

This directory records the modular-monolith boundary. Create a module's files only when implementing it; do not add empty services, models, barrel files, API routes, or directories as placeholders.

The planned modules are `auth`, `weddings` (including team access), `functions`, `tasks`, `vendors`, `households` (including eligibility/RSVP), `invitations`, `guest-access`, `gallery`, and `notifications`.

## Responsibilities

- **Pages and Route Handlers** parse route context, call module services, and render/project results. Business rules and persistence do not live in pages, handlers, or layouts.
- **Services** verify active authentication and wedding access, enforce role/capability and lifecycle rules, validate relationships, and coordinate transactions/integrations.
- **Repositories/models** implement explicitly scoped database operations. Every tenant read/update/delete includes verified `weddingId`; referenced IDs and aggregation joins must be checked in that same wedding. Mongoose `ref` and `populate` are not permission checks.
- **Schemas and DTOs** allowlist request fields and explicitly project safe output. Never serialise raw Mongoose documents to clients. Keep client-safe schemas/types separate from server implementations.
- **Feature UI** handles presentation and interaction without owning authorisation decisions.

Use service/schema/model/repository/UI files as actual complexity requires; a small module need not begin with every layer. Cross-module operations should call an intentional service interface, not reach into another module's model from a page.

## Server boundary

Every service, repository, model, token/password/session implementation, and provider adapter must import `server-only`. Export client-safe types from separate files or use type-only imports. Secrets and database operations never enter Client Components.

The shared auth and planning layouts are presentation shells. They do not prove that a request is authorised. Every future protected server-service entry point must resolve the current session/capability and verify access, including direct reads from Server Components, API mutations, and related-resource lookups. A role copied into a layout, URL, cookie, or submitted body is not authority. Request-scoped deduplication is acceptable; persistent viewer-independent authorisation caching is not.

Global login accounts and wedding memberships remain separate. User context never grants arbitrary wedding access. Guest household and gallery capabilities are separate from planning sessions and must not be upgraded by submitted IDs.

## HTTP boundary

Server Components call authorised services directly for initial reads. Browser mutations and incremental fetches use `/api/` Route Handlers. Do not add Server Actions as a second mutation interface.

Before introducing any API endpoint, implement and verify the shared pipeline: one MongoDB-backed fixed-window per-IP limiter, request/method/body bounds, Origin/CSRF validation, current authentication/capability, wedding role/scope, input schema, service, and projected response. Fail with 503 if the limiter is unavailable. All API paths and weddings share the IP's allowance; there are no feature-specific buckets or unmetered health routes.

`src/lib/http/api-handler.ts` implements the common wrapper, used by the optional catch-all API Route Handler. All supported methods and unknown paths enter the same limiter. Implemented endpoints cover registration, login, session inspection, logout, reset request, and reset consumption. Missing limiter/database/index configuration returns 503. Account reset orchestration belongs in `auth/password-reset.ts`; the Resend adapter, account-email records, and shared email capacity live in `src/lib/email`. Raw reset payloads remain in request memory. Live MongoDB verification is recorded separately in [project status](../../docs/project-status.md).

## Persistence boundary

Use the shared cached connection helper. Define explicit collection names and register models once to tolerate hot reload. Use reviewed, explicit index setup when the first models are implemented; never rely on production `autoIndex`, automatic collection creation, or blind `syncIndexes()`.

Keep external calls outside transaction callbacks and await database operations sequentially within transactions. Tests must use isolated, replica-set-capable MongoDB resources. Do not introduce a memory database fallback when Atlas is unavailable.

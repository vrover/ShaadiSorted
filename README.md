# ShaadiSorted

A shared space for planning an Indian wedding. One deployment will support multiple independent weddings, each with its own planning team and guest access.

See [project status](docs/project-status.md) for completed work, recorded checks, open decisions, and the next milestone. Keep it updated after meaningful changes.

## Current milestone

This repository contains the approved **application scaffold and public homepage**. It provides a responsive homepage based on the reviewed Stitch design, shared layouts, a wedding-selector page, an empty dashboard shell, server configuration, a MongoDB connection helper, and HTTP response primitives. The [design guidelines](docs/design-guidelines.md) record the approved warm-ivory direction and PRD-aligned content.

Authentication, wedding records, business APIs, the MongoDB rate limiter, and provider integrations are **not implemented**. The homepage's labelled illustrations explain planned capabilities without saved wedding data or dashboard totals. Account and planning pages remain publicly accessible presentation shells, not protected workspaces. Start-planning/sign-in links open the existing account preview.

## Local development

Requirements: Node.js **26.x** and npm **11.x**. Dependencies are pinned in `package-lock.json`; no global Next.js, TypeScript, MongoDB CLI, or Docker installation is needed.

TypeScript stays on 6.0 while the current TypeScript ESLint parser requires `<6.1`. ESLint 9 is deprecated upstream but retained to satisfy the current Next.js React plugin's peer range. A scoped override pins the parser's `minimatch` to patched 11.0.1 (GHSA-g3hv-75wg-m249). Revisit these tooling pins together when upgrading the Next.js lint stack.

In PowerShell, from the repository root:

```powershell
npm.cmd ci
npm.cmd run dev
```

Open <http://localhost:3000>. Credentials and an environment file are unnecessary for the scaffold.

The `.cmd` suffix avoids the PowerShell script shim under a restricted execution policy. In other shells, use `npm` normally. To select another local port, use `npm.cmd run dev -- --port 3001`.

| Route | Current behaviour |
| --- | --- |
| `/` | Public homepage with section navigation, planned-feature illustrations, guest-access explanation, and accessible FAQs |
| `/login` | Account shell using the shared auth layout; no sign-in form |
| `/weddings` | Explicit wedding-selector shell using the shared planning layout |
| `/weddings/<weddingId>` | Redirects to that path's dashboard shell |
| `/weddings/<weddingId>/dashboard` | Unpopulated dashboard shell; no data is retrieved and no membership is implied |

The selected-wedding URL is a routing foundation. Its existence does not validate a wedding or authorise access. Future module services must verify the active account, membership, role, and requested resource on every protected operation.

## Verification and production startup

```powershell
npm.cmd run typecheck
npm.cmd run lint
npm.cmd run build
npm.cmd start
```

`typecheck` generates Next.js route types before running TypeScript, so it works before the first build. Linting is a separate check; it must not be inferred from a successful build. The production server uses <http://localhost:3000> by default. Stop a running development server before starting production on the same port. Use Ctrl+C to stop either server.

No test runner or placeholder tests are included in this milestone. Homepage verification covers responsive layouts, section navigation, native disclosure controls, and account-preview navigation through browser smoke checks. Database-backed workflow tests belong to the access-foundation milestone.

## Optional configuration

Copy `.env.example` to the ignored `.env.local` when configuring a development database or later integrations:

```powershell
Copy-Item .env.example .env.local
```

Leave unused values blank. Server startup validates supplied configuration without connecting to external services. Missing credentials are allowed for the scaffold; features must require their own configuration before becoming operational. The configuration helper is server-only and reports invalid field names without printing values. Local loopback HTTP origins are supported, including a local production build; Vercel origins must use HTTPS.

`TOKEN_ENCRYPTION_KEY` is reserved for a future 32-byte AES key encoded as 64 hex characters, with a positive key version. `RATE_LIMIT_IP_SECRET` is a separate secret of at least 32 characters. Authentication and encryption are not implemented by these configuration definitions.

Email and vendor discovery default to disabled. Configuration reporting distinguishes missing, disabled, and configured credentials and separately reports that integrations are not implemented. Configured credentials are not evidence of successful provider calls. No provider SDK, provider call, or sending path is included.

Never commit `.env.local`, connection strings, or credentials. No secrets use `NEXT_PUBLIC_*`.

## Read-only MongoDB connectivity check

After setting `MONGODB_URI` and `MONGODB_DB` for a dedicated development database:

```powershell
npm.cmd run db:check
```

This loads `.env` then `.env.local` (existing process variables take precedence), connects, executes `ping`, and disconnects. It does not provision Atlas, write records, create collections, or create indexes. Missing configuration or failed connectivity exits nonzero without logging the URI or driver error payload. Atlas connectivity is not required for type checking, linting, building, or viewing the shell.

The CLI uses Node 26's built-in TypeScript support; no separate script runner is needed. Its `react-server` condition allows the explicit server-only CLI imports and is not used for browser code.

The connection helper caches a connection/promise per process, starts with a pool maximum of five and no minimum, disables buffering/automatic collection and index creation, and uses bounded connection timeouts. Request code must not disconnect the shared connection. The CLI disconnects because it owns its process.

## Source boundaries

- `src/app`: thin pages and shared layouts; future API Route Handlers stay thin here too.
- `src/components/layout`: presentation shared by the existing shells.
- `src/components/home`: public homepage presentation and illustrations; no domain logic or persistence.
- `src/app/fonts`: locally hosted Newsreader/Plus Jakarta Sans fonts and their licences.
- `src/lib/config`, `src/lib/db`, `src/lib/http`: implemented server infrastructure only.
- `src/modules`: [module conventions](src/modules/README.md); domain files are created when their features are implemented.
- `scripts/db-check.ts`: the explicit read-only connectivity check.

Database/configuration/HTTP implementation files import `server-only`. Page layouts are presentation, not access-control boundaries. Server Components will call authorised module services directly; browser mutations will use a common Route Handler wrapper with one MongoDB-backed per-IP API limiter. No Server Actions, business API routes, fake authentication guards, or in-memory persistence are present.

HTTP helpers provide safe response/error envelopes, request IDs, and private/no-store headers. They are not an API wrapper: rate limiting, bounded-body/Origin validation, and authentication/authorisation must be implemented and verified together before exposing the first API route.

## Design documents

The existing documents remain the requirements and architecture references:

- [PRD v1.5](docs/shaadisorted-prd.md)
- [System Design v1.3](docs/shaadisorted-system-design.md)
- [Database Design v1.2](docs/shaadisorted-database-design.md)
- [API Design v1.1](docs/shaadisorted-api-design.md)

See the [implementation plan](docs/implementation-plan.md) for this milestone's boundary, the first functional milestone, and decisions that still require resolution. No infrastructure was provisioned and nothing was deployed as part of scaffolding.

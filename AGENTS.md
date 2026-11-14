# ShaadiSorted repository guidance

## Scope and references

Implement the currently authorised task or milestone. The roadmap does not authorise starting later milestones. Recommend practical defaults for minor choices; surface material requirement changes or contradictions before implementing dependent behaviour.

Consult the references relevant to the change:

- [PRD](docs/shaadisorted-prd.md): product behaviour and MVP boundaries.
- [System design](docs/shaadisorted-system-design.md): architecture and operational boundaries.
- [Database design](docs/shaadisorted-database-design.md): fields, indexes, transactions, and lifecycle rules.
- [API design](docs/shaadisorted-api-design.md): HTTP contracts and error/replay semantics.
- [Implementation plan](docs/implementation-plan.md): milestones, approved no-hard-cap admins and non-expiring wedding-creation request retention, and open decisions on reassignment state, guest preview and publishing validation. Recommendations in the open-decision table are not approved decisions.
- [Module conventions](src/modules/README.md) and [README](README.md): implementation boundaries and local setup.
- [Design guidelines](docs/design-guidelines.md): approved warm-ivory visual direction, typography, and PRD-aligned homepage content.
- [Project status](docs/project-status.md): completed work, recorded verification, open decisions, and next milestone. Progress tracking does not authorise new milestones.

## Architecture and source boundaries

- Preserve Next.js App Router, TypeScript, Node.js, MongoDB Atlas, and Mongoose as one modular monolith. Use the package versions and npm lockfile in the repository.
- Keep pages and API Route Handlers thin. Business rules, access checks, persistence, and integration orchestration belong in `src/modules`; shared infrastructure belongs in `src/lib`.
- Use shared auth/planning layouts, the `/weddings` selector, and `/weddings/[weddingId]/dashboard`. Layouts provide presentation; they are not sufficient access controls.
- Server Components call authorised services directly for initial reads. Browser mutations use `/api/` Route Handlers through the common pipeline; do not introduce Server Actions as another mutation path.
- Mark server services, models/repositories, configuration, security implementations, and provider adapters with `import "server-only"`. Keep client-safe types/schemas separate and project explicit DTOs.
- Create feature files and directories when implemented. Do not add empty modules, dummy APIs, fake authentication guards, or sample dashboard totals.
- Reuse the cached database connection. Create indexes explicitly through reviewed setup/migrations; keep external calls outside transactions and database operations sequential within transactions.

## Access and security invariants

- Each wedding is an independent tenant. Global user accounts have wedding-specific memberships and roles; authentication alone grants no wedding access.
- Protected server-service entry points must verify the current session/capability and wedding membership/role, including direct Server Component reads. Scope queries, related IDs, and aggregation joins to the verified wedding. Never trust submitted IDs or roles as authority.
- Preserve custom email/password authentication with database-backed opaque cookie sessions. Registration is followed by a separate sign-in step; do not add automatic login on registration or replace the approved auth approach.
- Before exposing the first API, implement its shared wrapper and one application-owned MongoDB-backed fixed-window limit per client IP, shared across every API path and wedding. No per-feature buckets or unmetered health endpoints. Exceeded limits return 429; unavailable limiting fails closed with 503.
- Household links grant only their own household's invited-function/RSVP access plus the shared gallery. One separate gallery link/QR per wedding grants gallery-only access, with no household, RSVP, stream, or planning authority. Recheck current link/wedding state on guest operations.
- Keep secrets, tokens, access URLs, signed media URLs, and email payloads out of logs and ordinary DTOs. Use the API's explicit authorised sensitive-output exceptions only where required. Never expose secrets through `NEXT_PUBLIC_*` or publicly cache private data/media.

## Product boundaries

- Preserve per-function household responses. Confirmed attendance is `1 + accompanyingCount` only when attending; pending/declined responses contribute zero. Counts exclude inactive/uninvited records and cancelled functions.
- Resend, R2, and Google may remain unconfigured. Report unavailable/disabled states truthfully; configured credentials do not prove implementation, provider health, sending, or successful storage. Keep manual planning usable.
- Keep the single overall INR budget, manual household management, household invitation links, and shared gallery model. Exclude CSV tools, itemised finances, travel management, document storage, detailed wedding-day timelines, activity feeds, and automated reminders. Do not add queues, workers, schedulers, Redis, or WebSockets by default.

## Validation and working agreements

- Use `npm.cmd` in restricted PowerShell; use `npm` in other shells. Setup/start: `npm.cmd ci`, `npm.cmd run dev`. Production: `npm.cmd run build`, then `npm.cmd start`.
- For application code/configuration changes, run `npm.cmd run typecheck`, `npm.cmd run lint`, and `npm.cmd run build`. Add meaningful access, tenant-isolation, concurrency, and workflow tests as those features are implemented. Documentation-only changes need relevant link/content checks, not a full build.
- `npm.cmd run db:check` is a read-only connectivity check and requires development Atlas configuration. Use isolated development/test resources; never production data for tests. Do not send to real guests without explicit authorisation.
- Preserve existing user work, design documents, and Git history. Do not commit, push, provision infrastructure, or deploy unless requested. Report what changed, verification results, and any checks that could not be completed.
- Update `docs/project-status.md` after each meaningful completed task. Keep completed work, pending work, approved/open decisions, and dated verification accurate; record only checks actually run and do not treat a UI shell as a completed functional workflow.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

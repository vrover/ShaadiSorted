# Implementation plan

This implementation note supplements the four design documents and records explicit decisions approved after scaffolding. Scaffolding approval alone does not resolve the material decisions still open below.

For implementation progress and recorded verification, see [project status](project-status.md). This plan defines milestone scope; the status file records what has actually been completed.

## Approved scaffold

- One Next.js App Router application, TypeScript strict mode, Node.js runtime, npm lockfile, ESLint, CSS Modules/shared CSS variables, and `@/*` imports.
- Shared `(auth)` and `(planning)` layouts, an explicit `/weddings` selector, and `/weddings/[weddingId]/dashboard`. The selected-wedding root redirects to its dashboard shell.
- A welcome page, account shell, error/not-found states, and responsive/keyboard-accessible presentation. No saved data or authentication is simulated.
- Server-only configuration and integration-configuration reporting, a reusable Mongoose connection helper, and HTTP response/error primitives.
- A read-only MongoDB connectivity CLI. No models, index migrations, API routes, authentication, provider SDKs, or populated dashboard.
- Module conventions documented once; feature files/directories added as implemented.

Scaffold acceptance: lockfile-based installation, generated route types plus TypeScript check, explicit ESLint check, production build, and local page smoke checks. Build and shell startup require no provider/database credentials. Live Atlas testing remains separate from scaffold verification.

## Public homepage milestone

After reviewing the Stitch homepage, the project owner selected warm ivory and approved PRD-aligned corrections on 12 November 2026. Implement the public `/` page with responsive navigation, labelled capability illustrations, guest-access explanations, native FAQs, and a clear development-availability notice. The [design guidelines](design-guidelines.md) record its palette, typography, content corrections, and implementation boundary. This presentation milestone does not authorise the later access/planning features. Start-planning/sign-in actions currently link to the existing account shell.

## Source direction

```text
src/
  app/
    (auth)/layout.tsx
    (auth)/login/page.tsx
    (planning)/layout.tsx
    (planning)/weddings/page.tsx
    (planning)/weddings/[weddingId]/page.tsx
    (planning)/weddings/[weddingId]/dashboard/page.tsx
    layout.tsx, page.tsx, error.tsx, not-found.tsx, styles
  components/layout/
  lib/config/
  lib/db/
  lib/http/
  modules/README.md
  instrumentation.ts
scripts/db-check.ts
```

Later milestones add domain modules, API Route Handlers, registration/reset pages, guest token entry pages, guest views, and test directories when implemented. Thin routes render or call services. Services enforce authentication and wedding access independently of layouts and are marked server-only.

## First complete functional milestone: access foundation

Implement a persisted register → separate sign-in → create draft wedding → select/switch wedding → invite/accept team access → revoke organiser workflow. Add password reset/session inspection/logout and draft settings. Initial creation atomically creates the wedding, creator-admin membership, General album, and gallery-link record with guest access disabled.

Implement the common API wrapper and the single application-owned MongoDB-backed IP limiter before exposing any API endpoint. Initial allowance remains 300 requests per 60-second UTC window across every API path/wedding for that IP. Database/limiter failure is 503; exceeding the limit is 429 with retry/reset headers. Server Components call the same authorised services directly for initial reads; no Server Actions.

Required proof includes separate registration/sign-in, duplicate-account non-overwrite, session expiry/revocation, reset invalidation, atomic/replay-safe wedding creation, two-tenant isolation with differing per-wedding roles, matching-email invitation acceptance, organiser removal without loss of unrelated memberships, and concurrent shared-counter checks. Resolve applicable decisions below before encoding them in schemas.

Email-dependent actions stay unavailable when Resend is unconfigured. Use a test-only injected email transport for automated credential-flow verification; never return raw reset/team tokens from production APIs or log them. R2 and Google can remain unconfigured. A development Atlas database and separate local security secrets are required for persisted access work, not for scaffold rendering/building.

## Approved design decisions

- **Admin count (12 November 2026):** Two admins is the usual creator/partner setup, not a hard maximum. An admin may invite additional admins through the existing email-scoped team-invitation flow. Keep at least one admin and maintain an accurate transactional admin count. The MVP still supports organiser removal only; general admin removal, role editing, and ownership transfer are not added. This decision is aligned across the PRD, system, database, and API documents; no membership implementation exists in the scaffold yet.

## Material decisions still open

| Decision | Existing mismatch/gap | Recommendation; not implemented |
| --- | --- | --- |
| Reassignment state | PRD FR-04 requires a removed member's tasks to be marked as needing reassignment; current database/API clear the assignee only. | Add an explicit reassignment indicator, cleared when the assignment is resolved, before the task milestone. |
| Guest preview | PRD FR-02/FR-12 require staff preview; guest APIs require active guest access. | Implement a membership-authorised read-only preview using guest-safe projections, including while unpublished, without granting guest mutation authority. |
| Publishing validation | Required names/site settings are not an exhaustive checklist. | Proposed minimum for later approval: both names, city, wedding date, valid timezone, and supported theme; introduction/cover optional. Do not silently add a mandatory function or image. |
| Replay after hard deletion | Creation keys/fingerprints live on records that are eventually removed, while the API promises replay cannot resurrect deleted resources. | Define durable request-key tombstones and explicit retention before creation/deletion guarantees are implemented. |

The remaining recommendations are not approved or encoded by this scaffold. Resolve each before implementing its dependent behaviour.

## Later milestones

1. Planning workspace: settings, functions, tasks, manual vendors, overall estimate, and derived dashboard; implement required notifications alongside their triggering mutations.
2. Household invitations and RSVP: manual households, eligibility, revocable household capabilities, scoped guest sessions, and versioned per-function responses.
3. Email workflow: previews, immutable delivery snapshots, quota-aware manual batches, explicit retry/reconciliation, and truthful unavailable states.
4. Guest experience/media: at least two themes, staff preview, guest-access controls, private R2 photo pipeline, one shared gallery link/QR, and external streaming.
5. Completion: configured vendor discovery, recovery/maintenance, accessibility, representative-scale checks, and isolated deployment verification.

CSV tools, itemised finances, travel, document storage, activity feeds, detailed wedding-day timelines, and automated reminders remain out of scope. No queue, worker, scheduler, Redis service, or mandatory WebSocket transport is introduced. Infrastructure setup, external sending, Git commits/pushes, and deployment are outside this scaffold.

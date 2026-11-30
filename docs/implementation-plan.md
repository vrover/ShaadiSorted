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

## Authorised account slice (13 November 2026)

The project owner approved starting with registration → separate sign-in → wedding selection. Implement the common API wrapper and shared MongoDB per-IP limit first, then password hashing, opaque database sessions, logout, membership-scoped selector/direct dashboard reads, and meaningful workflow/isolation/concurrency tests. Use the existing Stitch authentication screen and warm-ivory direction.

This slice does not include password reset, wedding creation/settings, or team invitation mutations. Existing membership records may be read; do not create demo weddings or totals. The remaining access milestone and open decisions below remain separate. Live verification requires dedicated development/test Atlas settings; code/build checks alone do not complete that workflow.

## Authorised password-reset addition (13 November 2026)

The project owner subsequently approved fixing duplicate blank-email validation and implementing password reset. This adds request/reset forms, the two reset APIs through the common wrapper, 30-minute hash-only single-use credentials, atomic password/auth-version changes, and account-email delivery/quota accounting with a Resend adapter. Test email transport is injected only in isolated tests. Missing email configuration remains unavailable; no real sending, provider provisioning, wedding mutations, or team invitations are authorised by this addition.

## Authorised onboarding and retained creation keys (13 November 2026)

The owner approved developing the revised Stitch onboarding flow with the review corrections: optional/blank draft details, dedicated creation form, confirmation, and membership-scoped selector/dashboard entry. No demo controls, invented guest tiers, preview status, or fabricated metrics are included. Wedding settings editing, publishing, team invitations and gallery operations remain later slices.

The owner approved retaining minimal wedding-creation request records indefinitely, without TTL, including after wedding deletion. Store creator ID, request UUID, canonical input fingerprint, resulting wedding ID and timestamps, never raw wedding content or credentials. Insert the record atomically with the wedding, creator Admin membership, General album and initial encrypted gallery link. Same-key/different-input is 409; replay rechecks current access and returns unavailable when the wedding is missing/deleting or membership is revoked. Never recreate an absent wedding from a retained key. Extend this policy separately to other creation kinds before their dependent implementation.

## Authorised wedding details slice (26 November 2026)

The owner approved fixing onboarding date validation and implementing Wedding details from the reviewed desktop and mobile Stitch screens. Admins and Organisers can edit partner names, city, date, time zone, introduction and one optional INR estimate. Blank draft details and valid past dates remain supported. Settings use a version check on save and an explicit load-latest action after a conflict. Team access, publishing, themes and cover uploads remain separate.

## Authorised team access slice (26 November 2026)

Implement Admin invitation, explicit replacement and revocation, matching-email acceptance, team member listing and Organiser removal. Use the existing provider settings and shared email quota with an injected transport for verification. Task assignment cleanup and its reassignment indicator belong to the later tasks milestone because the task module does not yet exist.

## Source direction

## Authorised Functions slice (28 November 2026)

The owner approved implementing the reviewed Functions screens with the recorded corrections. Implement scheduled functions, versioned edits/cancellation, confirmed bounded deletion/continuation, dashboard upcoming functions, and persistent recipient-scoped notifications for relevant schedule/venue changes and cancellation. Preserve existing task/vendor/album records when removing associations; future workflows must respect the function lifecycle.

The owner explicitly approved permanent minimal function-creation request records, following wedding creation's retention policy. Scope keys to wedding/creator, retain a canonical fingerprint and function ID without form content, and recheck current access on every replay. Deleted/deleting functions cannot be resurrected. The retained record has no TTL.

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
| Reassignment state — resolved 29 November 2026 | The owner rejected automatic clearing/separate needs-reassignment state. | Approved: removal is not blocked; keep the existing assignee reference and show removed/inactive status. Admins/Organisers reassign through normal task editing. |
| Guest preview | PRD FR-02/FR-12 require staff preview; guest APIs require active guest access. | Implement a membership-authorised read-only preview using guest-safe projections, including while unpublished, without granting guest mutation authority. |
| Publishing validation | Required names/site settings are not an exhaustive checklist. | Proposed minimum for later approval: both names, city, wedding date, valid timezone, and supported theme; introduction/cover optional. Do not silently add a mandatory function or image. |

Guest preview and publishing validation remain unapproved; resolve each before dependent implementation. Wedding, function and task creation retry retention are approved. Vendor creation was subsequently approved under the same minimal permanent-record policy on 29 November 2026. Later creation kinds still need their own durable replay policy.

## Authorised Tasks slice (29 November 2026)

The owner authorised Tasks with no computer-use testing and economical focused automated checks, followed by owner-run browser flows. Implement task CRUD, completion/reopening, filters, optional current-member assignment and function links, versioned edits, relevant in-app notifications and dashboard progress/My tasks. Retain removed assignees as approved above. The owner explicitly approved permanent minimal task-creation retry receipts, following the wedding/function policy. Do not add guest emails, reminders, files or unrelated features.

## Authorised manual Vendors slice (29 November 2026)

The owner approved implementing the reviewed Vendor table/mobile-card and drawer forms with PRD-aligned corrections, and explicitly approved permanent minimal vendor-creation retry receipts. Implement scoped manual CRUD, supported categories/Other, optional contact/link fields, four statuses, private notes, bounded multi-function associations, visible search/filters, safe retries and versioned edits. Wedding-wide means no explicit associations. Google discovery and financial/document features remain outside this slice. Keep the requested economical validation and no computer-use testing.

## Later milestones

### Authorised wedding-team Gallery slice (30 November 2026)

The owner authorised gallery implementation for signed-in Admins/Organisers: album-filtered paginated photos, enlarged viewing, multiple-file upload progress/results/retry, move/delete photos and create/edit/default/delete albums with optional function associations. Guest sharing/QR, guest uploads/sessions, cover images, RSVP and publishing remain deferred. Use the reviewed Stitch grid/drawer direction with the recorded PRD corrections and current shared shell/overlays. No computer-use or extensive manual testing; use focused automated checks and short owner flows.

The owner explicitly approved permanent minimal album-creation receipts, following the existing wedding/function/task/vendor/household policy. Retain IDs, canonical fingerprint and timestamp only after album deletion. Uploads use their own stable upload UUID, persisted request fingerprint and processing/cleanup metadata; retries must not create or publish duplicates.

Advanced storage dashboards, provider-operation budgets and maintenance automation are deferred. Retain the basic file/pixel bounds, private object access, image validation/re-encoding, transactional admission reservations/accounting and explicit resumable cleanup required for functioning uploads. The implementation uses conservative configurable defaults of 2 GiB per deployment/database and 1 GiB per wedding. These are application admission limits, not a provider-enforced Cloudflare billing ceiling; separate environments still share account allowances. No background service, approval queue, paid storage tier or fake provider health is added.

### Authorised manual Households slice (29 November 2026)

The owner approved implementing the reviewed Guests screens with the recorded corrections and permanent minimal household-creation receipts. Implement manual CRUD, optional contact/group fields, explicit function eligibility, scoped search/filtering and shared table/mobile-card/detail/form drawers. No selection means invited to no functions; future functions are never included automatically. Keep eligibility writes separately versioned so contact editing cannot replace RSVP data. Creation prepares the API-specified encrypted internal household link, without exposing it or enabling guest access. Link sharing/regeneration, RSVP entry/summaries, household emails and guest sessions remain later work. Use economical focused tests and owner-run manual flows, without computer-use testing.

Creation receipts contain wedding/creator/request/household IDs, fingerprint and timestamp only; retain indefinitely after deletion, with no contact snapshots or token. Replay verifies current access and household lifecycle and cannot recreate a deleted household. The owner explicitly approved this policy on 29 November 2026.

1. Planning workspace: settings, functions, tasks, manual vendors, overall estimate, and derived dashboard; implement required notifications alongside their triggering mutations.
2. Household invitations and RSVP: manual households, eligibility, revocable household capabilities, scoped guest sessions, and versioned per-function responses.
3. Email workflow: previews, immutable delivery snapshots, quota-aware manual batches, explicit retry/reconciliation, and truthful unavailable states.
4. Guest experience/media: at least two themes, staff preview, guest-access controls, private R2 photo pipeline, one shared gallery link/QR, and external streaming.
5. Completion: configured vendor discovery, recovery/maintenance, accessibility, representative-scale checks, and isolated deployment verification.

CSV tools, itemised finances, travel, document storage, activity feeds, detailed wedding-day timelines, and automated reminders remain out of scope. No queue, worker, scheduler, Redis service, or mandatory WebSocket transport is introduced. Infrastructure setup, external sending, Git commits/pushes, and deployment are outside this scaffold.

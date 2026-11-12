# ShaadiSorted project status

**Last updated:** 13 November 2026 (Asia/Kolkata)  
**Current stage:** Application scaffold, public homepage, and brand integration completed locally. Functional wedding workflows have not started.

This file records implementation progress and verification. The [PRD](shaadisorted-prd.md), [system design](shaadisorted-system-design.md), [database design](shaadisorted-database-design.md), [API design](shaadisorted-api-design.md), and [implementation plan](implementation-plan.md) remain the requirements and scope references. Listing a next milestone here does not authorise starting it.

## Completed

| Area | What is in place | Boundary |
| --- | --- | --- |
| Design documentation | Four companion specifications, implementation plan, module conventions, repository guidance, and approved visual guidelines | Specifications describe intended behaviour; they are not implemented features |
| Application foundation | Next.js App Router, strict TypeScript, pinned dependencies/lockfile, ESLint, CSS Modules, and shared styling | One modular monolith; no additional backend service |
| Layouts and routes | Shared account/planning layouts; `/login`, `/weddings`, selected-wedding redirect, dashboard shell, error and not-found states | Public presentation shells; no authentication, membership checks, or saved wedding data |
| Server infrastructure | Server-only configuration validation, truthful integration-configuration reporting, cached Mongoose connection helper, HTTP response/error primitives | No models, index migrations, API wrapper, limiter, or API endpoints |
| Database tooling | Read-only `db:check` connectivity command | Live Atlas connectivity has not been verified |
| Public homepage | Reviewed Stitch layout adapted to warm ivory; responsive navigation; function/task illustrations; guest-access explanation; native FAQs; closing call to action | Illustrations are labelled; account actions open the existing preview; no fabricated saved totals or functional planning workflows |
| Typography and palette | Locally hosted Newsreader and Plus Jakarta Sans with licences; shared ivory, aubergine, and brass tokens | Builds and rendering do not require Google Fonts requests |
| Branding | Original Stitch logo SVG preserved; compact emblem and shared wordmark used in headers, footer, homepage accents, and browser icons | Static local assets; no runtime Stitch dependency |
| Progress tracking | This status file linked from README, implementation plan, and repository guidance | Update after meaningful work rather than logging every edit |

Key implementation locations:

- [Homepage components](../src/components/home/home-page.tsx) and [styles](../src/components/home/home-page.module.css).
- [Shared header](../src/components/layout/site-header.tsx) and [brand components](../src/components/layout/brand-logo.tsx).
- [Original logo](../public/brand/shaadisorted-logo.svg) and [compact emblem](../public/brand/shaadisorted-emblem.svg).
- [Design guidelines](design-guidelines.md), including the Stitch source screens and approved content corrections.
- [Module conventions](../src/modules/README.md) for later feature implementation.

## Not implemented yet

| Milestone | Status |
| --- | --- |
| Access foundation: API wrapper/limiter, registration, separate sign-in, sessions, reset, wedding creation/selection, team invitations and revocation | Not started |
| Planning: settings persistence, functions, tasks, required notifications, vendors, overall budget, derived dashboard | Not started |
| Households: manual guest management, eligibility, household links, per-function RSVP | Not started |
| Email: previews, persisted campaigns/deliveries, manual sending, quotas, retry/reconciliation | Not started |
| Guest experience/media: themes, staff preview, guest-access controls, gallery, upload pipeline, gallery link/QR, external stream access | Not started |
| Completion: configured vendor discovery, recovery/maintenance, representative-scale checks, isolated deployment verification | Not started |

The homepage introduces these planned capabilities; it does not make them operational. Resend, R2, and Google Places application integrations have not been implemented. Stitch was used successfully as a development/design source, which is separate from those runtime integrations.

## Decisions

Approved and reflected in the owning documents:

- **Admin count:** Two admins is the usual creator/partner setup, with no hard cap. At least one admin must remain; general admin removal, role editing, and ownership transfer remain outside the MVP.
- **Visual direction:** Warm ivory canvas, aubergine and brass accents, and the reviewed Stitch typography and logo.
- **Homepage scope:** Correct Stitch's examples to the existing PRD: one shared workspace, Admin/Organiser access, per-function household RSVP, vendor details, and one overall INR estimate. Omit payment, travel, dietary, custom-role, separate-family-workspace, activity-feed, and live-sync examples.

Four implementation decisions remain open in the [implementation plan](implementation-plan.md#material-decisions-still-open):

| Decision | Required clarification |
| --- | --- |
| Task reassignment | How to distinguish a removed member's tasks needing reassignment from ordinary unassigned tasks |
| Staff guest preview | Membership-authorised, read-only preview behaviour, including unpublished weddings |
| Publishing validation | Exact required-content checklist before enabling guest access |
| Replay after hard deletion | Durable request-key tombstones and retention to prevent replay from recreating deleted resources |

The Stitch copy corrections do not resolve these four decisions. Resolve each before implementing its dependent behaviour.

## Verification record

Latest application checks were completed during homepage/logo work, most recently on **13 November 2026**. These are recorded results, not claims that checks rerun automatically.

| Check | Recorded result |
| --- | --- |
| `npm.cmd run typecheck` | Passed |
| `npm.cmd run lint` | Passed |
| `npm.cmd run build` | Passed |
| Browser layouts at 320, 375, 768, 1024, and 1440px | Checked; no horizontal overflow after corrections; logo assets loaded |
| Homepage section navigation, mobile menu, and keyboard FAQ interaction | Passed manual browser smoke checks |
| Start-planning/account-preview navigation | Verified destination is the existing `/login` shell |
| HTTP route smoke checks | Homepage/account/selector/dashboard returned 200; selected-wedding redirect returned 307; missing page and unimplemented auth API returned 404 |
| Logo assets and shared branding | Assets returned 200; branding present on homepage, account, selector, and dashboard shells; original SVG preserved unchanged |
| Local documentation links | Passed; rechecked when this status file was added |
| Live Atlas, authentication/tenant isolation, email, storage, and vendor discovery | Not verified; functional implementation and isolated resources are still required |

No automated workflow test suite exists yet. Add meaningful access, tenant-isolation, concurrency, and workflow tests with their functional milestones. Documentation-only work uses link/content checks rather than a full application build.

## Next milestone

The recommended next functional milestone is **access foundation**, as described in the [implementation plan](implementation-plan.md#first-complete-functional-milestone-access-foundation). It has not started and requires separate task authorisation.

Before dependent implementation:

1. Resolve creation replay/tombstone retention before implementing durable wedding creation/deletion guarantees.
2. Configure an isolated development Atlas database and the required local application/security settings.
3. Implement and verify the common API wrapper and one shared MongoDB-backed per-IP limiter before exposing any API endpoint.
4. Build and test the persisted register → separate sign-in → draft wedding → select/switch → team invite/accept/revoke journey, with the remaining access-foundation requirements.

Email-dependent real-user actions must remain unavailable until sending is configured. Automated credential-flow tests can use an injected test transport. Real-guest sending, infrastructure provisioning, and deployment have not been performed as part of this work.

## Repository delivery

On 13 November 2026, the project owner authorised committing and pushing the work completed so far to `origin/main` in [vrover/ShaadiSorted](https://github.com/vrover/ShaadiSorted). This status snapshot is part of that delivery; Git history and the remote branch record the actual delivered revision. Source delivery does not authorise infrastructure provisioning or deployment.

The pre-commit review found no credential-pattern matches in the candidate text files. Local environment files, dependencies, build output, and generated TypeScript files are ignored. The developer's Stitch MCP configuration remains outside the repository.

## Recent progress

| Date | Completed work |
| --- | --- |
| 12 November 2026 | Reviewed design documents and scaffold; verified local startup and baseline checks; aligned the approved no-hard-cap admin decision; reviewed Stitch homepage; built the warm-ivory public homepage with PRD-aligned content and visual guidelines |
| 13 November 2026 | Completed Stitch brand-logo integration and responsive/asset checks; added this project status file and its ongoing maintenance rule; reviewed files and prepared the scaffold, homepage, branding, and documentation for the authorised commit/push |

## Keeping this file current

- After each meaningful completed task, update the current stage, affected completed/pending items, verification record, and a short dated progress entry.
- Record only checks actually run. Keep unverified behaviour and blocked prerequisites explicit; do not mark a whole functional milestone complete because its UI exists.
- Link decisions to their owning design document or implementation-plan entry. Keep unapproved recommendations separate from approved decisions.
- Use this as a concise handoff, not a transcript. Keep secrets, tokens, private access URLs, credentials, and user-specific MCP configuration out of it.

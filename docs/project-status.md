# ShaadiSorted project status

**Last updated:** 26 November 2026 (Asia/Kolkata)

**Current stage:** Homepage/branding, accounts/password reset, draft onboarding, wedding details and team access are implemented locally. The owner reports the invitation email flow is working. Functions, tasks and publishing remain future work.

This file records implementation progress and actual verification. The [PRD](shaadisorted-prd.md), [system design](shaadisorted-system-design.md), [database design](shaadisorted-database-design.md), [API design](shaadisorted-api-design.md), and [implementation plan](implementation-plan.md) own requirements and scope. A roadmap entry does not authorise later work.

## Implemented locally

| Area | What is in place | Boundary |
| --- | --- | --- |
| Documentation/foundation | Companion specifications, implementation plan, module conventions, strict Next.js/TypeScript modular monolith, pinned dependencies, shared layouts/styles | Specifications cover more than implemented code |
| Homepage/branding | Responsive Stitch-based warm-ivory homepage, local fonts/licences, original SVG logo, new horizontal navbar logo in shared headers/footer, compact emblem and browser icons, native FAQs | Original artwork preserved locally; illustrations are labelled; planning capabilities remain upcoming |
| Shared API pipeline | All supported methods/unknown paths pass through one MongoDB per-IP UTC-window limiter, bounded JSON, method/query/Origin validation, strict schemas, safe no-store envelopes | Initial 300/60 seconds; 429 when exceeded; fail closed 503 if unavailable; two-process shared-counter proof passed |
| Account services/models | Argon2id passwords, normalised unique email, generic registration, separate sign-in, opaque sessions, logout, 30-minute hash-only reset credentials, transactional password/auth-version change | Registration and reset require a separate sign-in. Reset invalidates all old sessions |
| Account UI | `/register`, `/login`, `/forgot-password`, `/reset-password`; shared warm-ivory shell, singular blank-email error, password/confirmation validation, visibility controls, retained failure input | Chrome verified auth journey, validation fix, recovery navigation/unavailable state, missing-link state and fragment removal; full reset verified through isolated injected transport |
| Account email | Resend adapter, ACCOUNT/PASSWORD_RESET delivery records, transactionally reserved shared UTC day/month capacity, safe accepted/rejected/unknown settlement, optional test-recipient restriction | Live password-reset delivery remains unverified. Interrupted or unknown sends need manual reconciliation. Replacement uses a new token |
| Wedding onboarding | Revised Stitch form, empty/populated selectors, confirmation and shared account header; POST creation atomically saves the non-expiring request record, draft, creator Admin membership, General album and encrypted gallery link | Blank drafts allowed; guest access stays off; no sending, publishing, gallery operations or sample records |
| Protected planning reads | `/weddings`, `/weddings/new`, confirmation, dashboard and settings independently verify session and applicable membership/role/lifecycle; selector uses signed user-bound pagination | Dashboard shows saved wedding details. Planning totals remain future work |
| Wedding details | Admins and Organisers can edit names, city, date, time zone, introduction and one optional overall INR budget. Version checks reject stale saves and the form retains edits until the user chooses to load the latest details | Settings do not publish the wedding or send invitations |
| Wedding team | Member list, Admin/Organiser invitation dialog, invitation history, replacement and revocation, signup-first invitation entry with separate sign-in and explicit acceptance, wedding-specific Organiser removal | Links expire in seven days and require the invited email. Task assignment cleanup belongs to the future tasks module |
| Database tooling | Cached connection, read-only `db:check`, explicit reviewed `db:setup` plan/apply, runtime index verification | Development connectivity and setup apply passed; existing indexes preserved; no automatic runtime collection/index creation |
| Test suite | Node unit suite plus isolated Atlas account, reset, onboarding, settings, team access, concurrency and quota verification | Latest recorded full runs passed 16 unit and 24 integration tests. Targeted browser checks used isolated fixtures |

Key locations: [auth](../src/modules/auth/service.ts), [password reset](../src/modules/auth/password-reset.ts), [email adapter](../src/lib/email/resend.ts), [wedding reads](../src/modules/weddings/read-service.ts), [API wrapper](../src/lib/http/api-handler.ts), [limiter](../src/lib/rate-limit/api-limit.ts), [index plan](../src/lib/db/access-indexes.ts), [integration tests](../tests/access.integration.test.ts), [homepage](../src/components/home/home-page.tsx), and [design guidelines](design-guidelines.md).

## Pending work

| Milestone | Status |
| --- | --- |
| Remaining access foundation | Later wedding lifecycle operations remain unimplemented |
| Planning | Functions/tasks, notifications with triggering actions, manual vendors, overall budget, derived dashboard; not started |
| Households/RSVP | Manual records, eligibility, household capabilities, per-function responses; not started |
| Email | Account reset and team invitations use shared provider quota and delivery tracking. Household preview/campaigns, manual batches and reconciliation tooling remain pending |
| Guest/media | Themes, staff preview, access controls, gallery/upload pipeline, gallery link/QR, external stream access; not started |
| Completion | Configured discovery, recovery/maintenance, scale checks, isolated deployment; not started |

Resend reset and team invitation integrations were verified with a test transport. Local email is enabled, and the owner reports the live invitation flow works. The local shared Resend sender is restricted to the email address on the Resend account. Live password-reset delivery remains unverified. R2, Google Places and household email workflows remain unimplemented. Stitch is a development/design source.

## Decisions

Approved:

- **Admins:** usual creator/partner setup, no hard cap; at least one must remain. General admin removal/role editing/ownership transfer stay outside MVP.
- **Visuals:** warm ivory, aubergine/brass, reviewed Stitch typography/logo; PRD-aligned homepage examples with one shared workspace and one overall INR estimate.
- **Onboarding:** owner approved the revised compositions with review corrections and development of draft creation/confirmation/selection. Settings and team access were approved and delivered in subsequent slices.
- **Creation-key retention:** keep minimal creator/request/fingerprint/wedding-ID records indefinitely, including after wedding deletion. No TTL, wedding content or credential/response snapshots. Replay checks current access and cannot resurrect deleted weddings; changed input is 409. The [implementation plan](implementation-plan.md#authorised-onboarding-and-retained-creation-keys-13-november-2026) records the approval.

Three material decisions remain open in the [implementation plan](implementation-plan.md#material-decisions-still-open): reassignment indicator, staff guest preview and publishing checklist. Wedding-creation retention is now approved and implemented; other creation kinds need their own durable replay treatment before implementation.

## Verification record

Checks actually run on **13 November 2026**:

| Check | Result |
| --- | --- |
| `npm.cmd test` | 13 passed: existing auth/reset/API tests plus blank-draft canonicalisation, valid/past/leap calendar dates and regional zones, strict ownership/role fields, context-bound AES-GCM token encryption and creation API guards |
| `npm.cmd run test:integration` | 22 passed, 0 skipped in guarded `shaadisorted_test`. Existing account/reset/tenant/limiter/quota proofs plus complete five-record bootstrap, same-key concurrent convergence, canonical replay, changed-input conflict, per-creator key scope, transaction rollback, current membership/lifecycle checks, replay after hard deletion, missing-key/session failure, and safe 201/200 API DTOs |
| `npm.cmd run typecheck` | Passed |
| `npm.cmd run lint` | Passed |
| `npm.cmd run build` | Final build passed after the date-control correction; new dynamic creation/confirmation pages included |
| `npm.cmd run db:setup` | Dry-run plan and `--apply` passed; reviewed development collections/indexes created or verified without dropping existing indexes |
| `npm.cmd run db:check` after URI configuration | Passed after the project owner added the current IP to Atlas's active access list. Earlier TLS internal-alert failure is resolved; certificate validation remains enabled |
| Actual local API missing-configuration smoke | Session, registration, unknown API, OPTIONS, HEAD, and `/api` returned 503 with private/no-store; no unmetered success path |
| Anonymous planning access | Selector, selected-wedding root, and direct dashboard returned 307 to `/login`; browser confirmed login destination |
| Account UI | Registration field validation and unavailable-service banner checked; entered form retained on failure; sign-in/registration links work |
| Persisted browser journey | Generic registration acknowledgement, no automatic login (selector still redirects), separate sign-in, genuine empty selector, sign-out, and selector redirect after sign-out passed. Uniquely identified browser test account and its session removed afterward |
| Responsive account layouts | Login and registration checked at 320, 375, 768, 1024, 1440px; no horizontal overflow |
| Onboarding browser workflow | Isolated production preview on port 3002/test DB: separate sign-in, empty selector, blank and named draft creation, saved historical date and Europe/London zone, date undecided/restore toggle, confirmation, protected dashboard, two-card selector and sign-out passed. Anonymous `/weddings/new` returned to login |
| Lost creation response | Test-only loopback proxy dropped the first successful 201 response after commit. Browser retained/locked the entered names/city/date/zone; explicit same-key retry recovered the saved wedding. Selector showed exactly one card before a separately requested blank draft. No automatic retry or duplicate creation |
| Onboarding responsive layouts | Creation form, confirmation and populated selector checked at 320/375/768/1024/1440px; no horizontal overflow. Desktop/mobile screenshots in `artifacts/onboarding-20261113/`. Date-toggle issue found during QA was corrected and saved-date persistence rechecked |
| Requested six-group manual onboarding follow-up | Chrome, isolated test-DB production preview: blank/named persistence, optional names/past date/toggle restoration, rapid double-click, deliberately lost-response recovery, two-account isolation and 375px keyboard/layout checks completed. Incomplete native date was incorrectly saved as undecided; complete invalid date shows duplicate messages. Both synthetic accounts/eight weddings cleaned; preview stopped and viewport restored. See [manual QA report](onboarding-manual-test-2026-11-13.md). No application fixes or automated/build rerun in this task |
| Isolated preview cleanup | Temporary preview processes stopped. Explicit guarded cleanup removed each run's uniquely identified test account/sessions/weddings/bootstrap rows/receipts; final run removed two synthetic weddings. No sample weddings were inserted in the app database; normal dev app restarted at port 3000 |
| Manual Google Chrome auth checks | Registration, separate sign-in, validation/boundaries, duplicate non-overwrite, exact passwords, session persistence, protected access and logout checked at the configured `127.0.0.1` address. `localhost` remains blocked by the exact-origin mismatch. Redundant blank-email messages were subsequently fixed. After user approval, guarded cleanup removed the one manual-test account and two sessions; zero matching records remain. See [manual report](auth-manual-test-2026-11-13.md) for original observations and follow-up |
| Chrome reset/fix follow-up | Singular blank-email errors verified on login/registration/recovery, recovery link and malformed email validation checked, honest email-unavailable state retained input, missing-link recovery and fragment removal/reset required-field errors passed. Credential change is verified in the isolated integration suite, not through a real account/email UI. See [reset verification](password-reset-verification-2026-11-13.md) |
| Production recovery HTTP smoke | Temporary loopback production server: both recovery pages 200, private/no-store, no-referrer and noindex/nofollow; server stopped afterward |
| Previous homepage/logo checks | Navigation, mobile menu, keyboard FAQ, branding/assets, responsive widths passed during homepage work |
| Horizontal navbar logo update | Fetched Stitch screen `77f71a0b5f234b50a91f14e87942ee39`; typecheck, lint and build passed. Browser verified homepage header/footer SVG instances, locally hosted lettering and unique gradient IDs, no overflow at 320/375/768/1024/1440px, compact fallback at 320px, and account header at 375px. Screenshots saved in `artifacts/brand-navbar-20261113/` |
| Live Atlas/account success/session/tenant/concurrency | Passed via persisted integration suite and browser journey. Development server restarted with network access for Atlas |
| Local documentation links / `git diff --check` | All checked local Markdown file targets resolved; no whitespace errors |
| Wedding settings design review | Inspected all seven Stitch screenshots/HTML exports. Base desktop/mobile layouts are useful; five state variants introduce unsupported fields, validation and operational claims. Corrections recorded in the settings review; no application changes or live prototype tests |
| Real email, storage, discovery, deployment | Not performed |

Documentation link checks are recorded after updates. The dev app runs at <http://127.0.0.1:3000>; `APP_ORIGIN` must match the browser origin. See [README setup](../README.md) for exact commands. The isolated integration suite uses a separate test database and cleans only its own uniquely identified fixtures, never database/collection drops.

Checks on **26 November 2026**:

| Check | Result |
| --- | --- |
| Unit suite | 15 passed, including singular date errors, settings field boundaries, and precise INR amount parsing and formatting |
| Typecheck, lint and production build | All passed with the settings route included in the production build |
| Integration suite | 23 passed, 0 skipped on a temporary loopback MongoDB replica set using isolated test databases. The settings scenario verifies Admin/Organiser access, non-member and revoked-member denial, field clearing, zero budget, stale-version conflicts and the winning value on reload |
| Atlas test connection | TLS handshake failed before fixture setup. The local replica set supplied the integration and browser test database for this change |
| Onboarding date regression | Browser with an incomplete native date stayed on the form, kept the name and city, and showed a complete-date error. An out-of-range date produced one message. A valid past date saved and prefilled settings |
| Settings browser flow | Saved details from the dashboard. A stale second tab retained its unsaved city and blocked saving until Load latest details, then displayed the winning city and exact INR amount. At 375px the form had no horizontal overflow. A cleared date and zero budget survived reload. Synthetic browser fixture removed |

Team access follow-up on **26 November 2026**:

| Check | Result |
| --- | --- |
| Development database | Atlas connectivity passed. The reviewed setup created or verified team invitation and team delivery indexes |
| Unit and Atlas integration suites | 16 unit tests and 24 integration tests passed. The team scenario covers concurrent invitation sends, truthful delivery outcomes, cross-wedding scope, matching-email acceptance, replacement, concurrent acceptance replay, expiry, signed cursors, versioned removal and rejoining. It uses a simulated transport. All 9 wedding integration tests passed again after the browser request parsing fix |
| Typecheck, lint, production build | Passed with the wedding team and invitation pages |
| Browser workflow | Isolated production preview: missing-link state, fragment removal and reopening, wrong-account rejection, account switching, registration followed by separate sign-in, invitation acceptance and Organiser team view passed. An Admin saw email unavailable and successfully removed the Organiser. The removed account could neither replay its accepted link nor reopen the team page. Browser verification found a bodyless DELETE parsing defect, corrected and retested. Two synthetic accounts and one wedding were removed after testing |
| Live email readiness | Development Atlas connectivity and 16 no-send unit tests passed. Resend returned `restricted_api_key` for the read-only domain check, consistent with a send-only key. At the owner's direction, enabled email locally for manual browser use. Configuration preflight passed and the homepage returned HTTP 200. The configured sender is on Resend's shared test domain. No email was sent during this check |
| Live team invitation | The owner reported that the invitation email flow was working after trying it in the local app. Live password-reset delivery remains unverified |
| Signup-first invitation entry | A signed-out invitation now opens account creation and offers Sign in for existing users. The browser check used a synthetic fragment and verified both form switches and fragment removal. It submitted no forms and sent no email |
| Invitation form dialog | The Admin's Invite teammate button opens the form on demand. Typecheck, lint and production build passed. The browser check verified the closed default, initial focus, validation, Escape, Cancel, draft preservation and the 375px layout. The synthetic fixture was removed, with zero invitations or email delivery records created |

## Repository delivery and recent progress

Scaffold, homepage and branding were pushed to `origin/main` as `024ade9`. Account access and draft onboarding were pushed as `ad1ff8d` to [vrover/ShaadiSorted](https://github.com/vrover/ShaadiSorted). The 26 November local checkpoint, `Implement wedding settings and team access`, includes the onboarding date fixes, settings, team invitations and removal, signup-first invitation entry, and the on-demand invitation dialog. Local environment files and Stitch credentials remain outside Git.

| Date | Progress |
| --- | --- |
| 12 November 2026 | Reviewed specifications/scaffold, verified baseline startup/checks, approved no admin cap, adapted Stitch homepage to warm ivory and PRD boundaries |
| 13 November 2026 | Integrated logo, added status tracking, completed authorised source commit/push |
| 13 November 2026 | Implemented first account slice, shared API protection and explicit DB setup; added unit/integration suites, verified build/UI/failure states; live Atlas proof remains pending |
| 13 November 2026 | Resolved Atlas access-list connectivity, applied development indexes, passed all five database scenarios and complete browser account journey, cleaned test fixtures; authorised first account slice now verified |
| 13 November 2026 | Fixed duplicate blank-email validation; added reset request/consumption, warm-ivory forms, Resend account delivery/shared quota, explicit reset/email indexes; passed 10 unit and 15 isolated integration tests and Chrome form checks. Real sending remains unconfigured; wedding/team work stays pending |
| 13 November 2026 | Integrated the new Stitch horizontal navbar logo across shared headers/footer; preserved source SVG and compact emblem, verified build and responsive layouts, updated visual guidelines |
| 13 November 2026 | Implemented approved draft onboarding and permanent creation records: optional form, atomic bootstrap, safe explicit retry, confirmation, real selector and dashboard context. Passed 13 unit/22 isolated integration tests, typecheck/lint/build, responsive browser workflow and deliberate lost-response recovery. Fixed date-toggle persistence, cleaned synthetic fixtures and restarted the normal dev app |
| 13 November 2026 | Manually exercised all six requested onboarding groups in Chrome using isolated fixtures. Core workflows and 375px keyboard/layout checks passed; incomplete-date acceptance and duplicate date messages recorded as pending defects. Cleaned two accounts/eight weddings and stopped the isolated preview; application code unchanged |
| 14 November 2026 | Prepared the owner-authorised source checkpoint before wedding settings development. Re-ran all 13 unit tests successfully, checked candidate files against configured private values and credential patterns, confirmed local environment exclusion and fetched origin with no branch divergence. Documentation links/whitespace checked. Earlier integration/typecheck/lint/build results remain dated above; no settings implementation or date-validation fix was added |
| 26 November 2026 | Fixed both onboarding date-validation issues and implemented Wedding details editing, versioned saves and explicit conflict recovery. Verified the onboarding and settings flows with an isolated browser preview and local replica set |
| 26 November 2026 | Implemented team invitations, acceptance and Organiser removal. Applied development indexes and passed the isolated Atlas suite with simulated email delivery |
| 26 November 2026 | Owner verified live team invitation email in the local app. Changed signed-out invitation entry to start at signup and moved the Admin invitation form into a dialog. Verified browser behaviour without sending test emails |

## Onboarding design review — 13 November 2026

Fetched the empty selector, creation form and populated selector screenshots/HTML through Stitch MCP. Recorded source IDs, useful design choices, requirement mismatches and missing confirmation/mobile references in the [review](onboarding-design-review-2026-11-13.md). No Stitch edits, application changes, creation APIs or database mutations were performed. Verification for this documentation task is limited to source/content and local-link checks; no application test/build rerun was needed.

Follow-up: fetched all eight revised desktop/mobile screenshots and HTML exports after the correction prompt. Confirmed the main improvements and recorded remaining mobile blank-draft validation, demo-state, unsupported-feature-copy and presentation issues in the [revised-set review](onboarding-design-review-2026-11-13.md#revised-set-review). Original screen copies remain in Stitch, so revised IDs are recorded explicitly. No remote/app mutations or workflow tests were performed.

Implementation follow-up: the owner subsequently approved these corrections and the permanent creation-record policy. The onboarding slice is implemented and verified as recorded above. The preceding paragraphs describe the earlier design-only reviews.

## Wedding settings design review — 13 November 2026

Reviewed the two base settings screens and five state variants through Stitch MCP. The [settings review](wedding-settings-design-review-2026-11-13.md) records source IDs and corrections: retain the base form, optional draft fields and one non-negative INR estimate; remove invented allocations/venues/concierge/live-sync claims; simplify conflicts and preserve consistent branding/account navigation. This is a design assessment, not owner approval of the corrections or authorisation to implement settings. Only documentation was changed; application and remote Stitch screens remain unchanged.

On 26 November the owner approved implementing the reviewed base settings layouts and fixing the onboarding date issues. Wedding details editing is connected from the dashboard, with one form for normal, saving, success, failure and conflict states.

## Keeping this file current

Update completed/pending scope, decisions, and dated verification after meaningful work. Record only checks actually run. Do not equate UI/code completion or skipped tests with a verified workflow. Keep secrets, private access URLs, tokens, credentials, and personal MCP configuration out of this file.

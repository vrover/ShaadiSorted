# ShaadiSorted

A shared space for planning an Indian wedding. One deployment supports independent weddings, each with its own planning team and guest access.

See [project status](docs/project-status.md) for completed work, actual checks, open decisions, and the next authorised slice. Update it after meaningful changes.

## Current implementation

The public homepage, account flows and draft-wedding onboarding are implemented locally: registration, separate sign-in, password reset, opaque sessions/logout, atomic wedding creation, confirmation, membership-scoped selection/direct dashboard reads, the common API wrapper and one shared MongoDB per-IP rate limit. Screens follow the reviewed Stitch designs and [warm-ivory guidelines](docs/design-guidelines.md).

Admins and Organisers can edit wedding details through the dashboard, including an optional introduction and one overall INR estimate. Admins can invite teammates and revoke Organiser access. Invitation and reset email require provider configuration. See [project status](docs/project-status.md) for verification. Publishing, planning tools and guest/media operations remain upcoming.

## Local development

Use Node.js **26.x**, npm **11.x**, and the pinned `package-lock.json`:

```powershell
npm.cmd ci
npm.cmd run dev -- --hostname 127.0.0.1
```

Open <http://127.0.0.1:3000>. Public pages and account forms render without credentials. Successful account operations need the configuration below. Use `npm` in other shells; `.cmd` avoids PowerShell's restricted script shim. To change ports, append `--port 3001` and match `APP_ORIGIN`.

Bind development to loopback: the local limiter deliberately uses one loopback identity and ignores forwarded headers. Vercel uses its platform-supplied `x-vercel-forwarded-for` header. Other ingress fails closed until explicitly supported.

TypeScript stays on 6.0 while the TypeScript ESLint parser requires `<6.1`. ESLint 9 is deprecated upstream but retained for the current Next.js React plugin peer range. The scoped parser `minimatch` override pins patched 11.0.1 (GHSA-g3hv-75wg-m249); review these pins together when upgrading tooling.

| Route | Behaviour |
| --- | --- |
| `/` | Public homepage, labelled illustrations, guest-access explanation, and FAQs |
| `/register`, `/login` | Registration and separate sign-in forms |
| `/forgot-password`, `/reset-password` | Request a reset email; choose/confirm a new password using the emailed fragment link |
| `/weddings` | Session-protected, membership-scoped list with a genuine empty state |
| `/weddings/new` | Signed-in optional-details creation form; a completely blank draft is allowed |
| `/weddings/<weddingId>/created` | Membership-protected draft confirmation; active weddings redirect to dashboard |
| `/weddings/<weddingId>` | Verifies session/membership before redirecting to dashboard |
| `/weddings/<weddingId>/dashboard` | Verifies current session, membership, wedding state, and role; no fabricated totals |
| `/weddings/<weddingId>/settings` | Edit wedding details, introduction and overall INR budget with conflict recovery |
| `/weddings/<weddingId>/team` | Members, invitation history and Admin access management. **Invite teammate** opens the invitation form |
| `/team-invitation` | Signed-out invitees start at signup or choose Sign in. Accept using the invited email |
| `/api/auth/register`, `/api/auth/login`, `/api/auth/logout` | POST through the common wrapper; logout returns 204 |
| `/api/auth/session` | GET safe session projection; absent/invalid session returns unauthenticated |
| `/api/auth/forgot-password` | POST `email`; generic 202 after configured preflight, uniform 503 if unavailable |
| `/api/auth/reset-password` | POST `token`, `newPassword`; atomic consumption/password change/session invalidation, then separate sign-in |
| `/api/weddings` | POST with an Idempotency-Key UUID; atomic draft bootstrap, 201 first creation / 200 authorised replay |
| `/api/weddings/<weddingId>` | GET current team-visible details; PATCH allowed settings with `expectedVersion` |

Each protected service checks access independently of layouts. Non-members receive 404; anonymous planning visitors go to login. Every supported API method, including OPTIONS/HEAD and unknown paths, enters the common limiter.

## Configuration and explicit database setup

Create the ignored `.env.local` only if it does not already exist:

```powershell
if (!(Test-Path .env.local)) { Copy-Item .env.example .env.local }
```

Account operations require `MONGODB_URI`, `MONGODB_DB`, `APP_ORIGIN`, and a separate cryptographically random `RATE_LIMIT_IP_SECRET` of at least 32 characters. Use a dedicated development Atlas resource. `APP_ORIGIN` must exactly match the browser hostname/protocol/port. Keep secrets in the ignored file, never chat, logs, or `NEXT_PUBLIC_*` variables. Configuration errors report field names only.

After configuring development Atlas, check connectivity, review the index plan, then apply it:

```powershell
npm.cmd run db:check
npm.cmd run db:setup
npm.cmd run db:setup -- --apply
```

`db:check` only connects, pings, and disconnects. Setup explicitly creates the reviewed account/email/counter, memberships, weddings, weddingCreations, albums and guestLinks collections/indexes. It never drops or synchronises indexes. Rerun the reviewed setup when the index plan changes; missing indexes fail closed. Runtime requests do not perform setup. Creation inserts the retained request record, draft wedding, creator Admin membership, General album and encrypted gallery link in one transaction. No demo weddings or memberships are seeded.

CLI commands load `.env`, then `.env.local`; existing process variables take precedence. Their `react-server` condition enables server-only imports under Node's built-in TypeScript support. CLI processes disconnect their own connections. Runtime code reuses the cached connection, with bounded timeouts, maximum pool size five, no minimum, and buffering/automatic collection/index creation disabled.

Wedding creation also requires `TOKEN_ENCRYPTION_KEY`: a separate random 32-byte AES key encoded as 64 hex characters, with `TOKEN_ENCRYPTION_KEY_VERSION`. It seals the initial gallery token with authenticated wedding/link/generation context. The raw token, encrypted box and gallery URL never appear in creation responses. Store this key only in ignored/server configuration; retain it for later authorised link recovery. `WEDDING_MEDIA_LIMIT_BYTES` defaults to 1 GiB of bookkeeping capacity, without enabling media uploads.

Creation request records contain IDs, canonical input fingerprints and timestamps. They have no TTL and survive wedding deletion. A retry rechecks current access; changed input returns 409, and absent/deleting weddings or revoked membership return 404. Deleted weddings are never recreated using the retained key. On an ambiguous browser result, the form locks its input and reuses the original key only on explicit retry; it does not autosave or retry automatically. Input/request state is held in page memory, so after leaving/reloading, check Your weddings before starting a new creation intent.

Email and vendor discovery default to disabled. Resend, R2 and Google may remain unconfigured; credentials do not prove implemented or healthy integrations. Creating the gallery-link record does not enable guest access, expose a share link, or implement the gallery.

### Account and team email

Reset requests require `EMAIL_ENABLED=true`, `RESEND_API_KEY`, a plain `EMAIL_FROM` mailbox on a verified sending domain, and the exact `APP_ORIGIN`. Keep these values in the ignored local environment file. Optionally set `EMAIL_TEST_RECIPIENT` to restrict sending to that one existing account; the recovery page labels test mode without revealing the configured address. Leave email disabled until intentionally configured. No provider/domain setup or real sending was performed during implementation.

Team invitations use the same settings and quota counters. Run the reviewed `npm.cmd run db:setup -- --apply` in development after enabling the team code so the team invitation and delivery indexes exist. With email disabled, members remain viewable and an Admin can revoke existing access. A team link lasts seven days. It uses a fragment kept in page memory, so if you reload or leave before accepting, reopen the original invitation. With a loopback `APP_ORIGIN`, the link only works from the machine running the local app. The integration suite uses an in-memory email transport.

For a live smoke test, set `EMAIL_TEST_RECIPIENT` to an inbox you control before enabling sending. Use an isolated test database and synthetic accounts for one password reset and one team invitation. Confirm both messages arrive and both actions complete. A send-only Resend key is sufficient for sending. Domain or message lookup can be unavailable with that key, so use the test inbox or Resend dashboard to verify delivery. Provider acceptance alone does not establish inbox delivery.

Links expire in 30 minutes and only the newest link remains usable. Tokens are hash-only; outgoing plain-text content exists only in request memory. Email links put the token in a fragment, which the reset page removes immediately, keeping it out of server request URLs. Reopen the original email link if the page was reloaded after removal. A successful reset consumes the token, changes the Argon2id hash, and increments `authVersion` in one transaction, invalidating all old sessions. It clears the browser cookie and never signs in automatically.

Account sends use shared UTC day/month `providerUsage` reservations (`EMAIL_DAILY_LIMIT=100`, `EMAIL_MONTHLY_LIMIT=3000` defaults), coupled transactionally to account delivery records. These are configurable admission limits, not a guarantee of remaining provider quota. `SENT` means provider acceptance; rejected sends release capacity, while unknown outcomes hold uncertain capacity. Interrupted `SENDING` records retain their reservation for manual inspection/reconciliation. Raw reset payloads cannot be recovered or blindly retried: a user requests a new link/send intent. No worker, automatic retry, campaign UI, or reconciliation command is added by this slice. Provider behavior follows the [Resend send API](https://resend.com/docs/api-reference/emails/send-email) and [idempotency contract](https://resend.com/docs/dashboard/emails/idempotency-keys).

## Verification and production startup

```powershell
npm.cmd test
npm.cmd run test:integration
npm.cmd run typecheck
npm.cmd run lint
npm.cmd run build
npm.cmd start -- --hostname 127.0.0.1
```

Vendors include focused coverage in `tests/vendors.test.ts` and [owner manual flows](docs/vendors-manual-test-flows.md). Use `node --env-file=.env.local --conditions=react-server --test tests/vendors.test.ts` for an isolated no-email run. Apply the reviewed setup indexes before opening Vendors. Google discovery remains future work.

Tasks include focused coverage in `tests/tasks.test.ts`. For a targeted no-email run against the isolated test configuration, use `node --env-file=.env.local --conditions=react-server --test tests/tasks.test.ts`. The reviewed `db:setup -- --apply` also creates task and permanent task-creation receipt indexes. See [Tasks manual flows](docs/tasks-manual-test-flows.md) for owner-run browser checks.

Stop development before starting production on the same port. Build/typecheck/lint need no Atlas credentials. `typecheck` generates Next.js route types first. Lint is independent of build.

Unit tests use Node's built-in runner. The integration suite requires `TEST_MONGODB_URI` pointing to a development/test cluster and a separate database named `shaadisorted_test` or `shaadisorted_test_<suffix>` (`TEST_MONGODB_DB`). Never use production. Without the URI it explicitly skips. It covers duplicate/concurrent registration, session rotation/expiry/revocation/account status, two-tenant roles and revoked membership, two-process counters, cookie-only credentials, and reset replacement/expiry/concurrent consumption/rollback/session invalidation/email quota settlement. Reset tests inject an in-memory transport; no Resend request or real mail is sent. Quota tests use unused future UTC periods in the isolated test database. Tests create explicit indexes and clean only uniquely identified fixtures; they never drop databases or collections. See [project status](docs/project-status.md) for checks actually run.

Onboarding integration tests also verify all five bootstrap records, concurrent same-key convergence, changed-input conflicts, creator-scoped keys, rollback, current access/lifecycle checks, replay after deletion, missing configuration and safe API responses. The test-only `tests/fixtures/onboarding-preview.ts` harness serves an isolated production preview and deliberately loses the first committed creation response for browser retry verification. It is not application code and must use its guarded test database; the normal app has no failure-simulation controls.

## Source boundaries

- `src/app`: thin pages, presentation layouts, and the API catch-all Route Handler.
- `src/components/home`, `src/components/layout`: homepage, shared presentation, and branding.
- `src/app/fonts`: local Newsreader/Plus Jakarta Sans assets and licences.
- `src/lib`: server configuration, cached DB, HTTP pipeline, trusted IP selection, rate limiting, Resend adapter and shared email quota/delivery persistence.
- `src/modules/auth`: schemas, Argon2id passwords, account/session/reset services/models, and account UI.
- `src/modules/weddings`: authorised creation, reads and settings, models, explicit projections, and wedding UI.
- `scripts`: read-only connectivity and reviewed index setup.
- `tests`: workflow, isolation, and concurrency verification.

Follow [module conventions](src/modules/README.md). Server Components call authorised services directly. Browser mutations use `/api/`; there are no Server Actions or memory persistence fallbacks. Server logic imports `server-only`; DTOs explicitly allowlist output.

The wrapper applies the shared fixed-window limit (initially 300 requests per 60-second UTC window), method/query checks, strict schemas, exact Origin checks, and 64 KiB JSON bodies with bounded read time. Responses use safe envelopes, request IDs, and private/no-store headers. Exceeded allowance returns 429 with retry timing; unavailable limiting returns 503. Passwords use Argon2id; only session token hashes are stored. Cookies are host-only, HttpOnly, SameSite=Lax, and Secure on HTTPS.

## Design references

Wedding-team **Gallery** provides album-filtered photos, enlarged viewing, direct private R2 uploads, move/delete, album management and explicit upload/cleanup recovery. Guest sharing/QR, guest uploads, cover photos and storage dashboards remain deferred. See [quick gallery flows](docs/gallery-manual-test-flows.md) and [R2 setup](docs/r2-setup.md). Apply reviewed photo/album indexes before using the feature. `R2_TOTAL_MEDIA_LIMIT_BYTES` defaults to 2 GiB per deployment/database; `WEDDING_MEDIA_LIMIT_BYTES` defaults to 1 GiB. These are conservative admission bounds, not provider spending caps.

Focused gallery verification: `node --env-file-if-exists=.env.local --conditions=react-server --test tests/gallery.test.ts` uses the isolated TEST_MONGODB_URI with simulated storage and sends no emails. The opt-in `tests/gallery.r2.test.ts` requires RUN_LIVE_R2_SMOKE=true and the exact dedicated development bucket; it transfers one tiny synthetic image and removes its three objects. It is intentionally excluded from routine integration runs. On cleanup failure, its ignored `.env.gallery-smoke.local` manifest retains only the synthetic object keys for explicit recovery.

Manual Guests/household management is available from the wedding navigation. It includes explicit function invitations, optional contacts/groups, versioned edits and safe creation retries; RSVP entry, sharing and household emails remain future work. See [manual household flows](docs/households-manual-test-flows.md). Apply reviewed indexes with `npm.cmd run db:setup -- --apply` on the intended development database before using the feature. Focused isolated verification: `node --env-file-if-exists=.env.local --conditions=react-server --test tests/households.test.ts` (requires TEST_MONGODB_URI; sends no emails).

- [PRD v1.5](docs/shaadisorted-prd.md)
- [System design v1.3](docs/shaadisorted-system-design.md)
- [Database design v1.2](docs/shaadisorted-database-design.md)
- [API design v1.1](docs/shaadisorted-api-design.md)
- [Implementation plan and open decisions](docs/implementation-plan.md)

No infrastructure was provisioned, real-guest messages sent, or deployment performed. Commit/push requires a separate request.

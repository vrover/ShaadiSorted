# ShaadiSorted — System Design and Architecture

**Version:** 1.3  
**Date:** 12 November 2026  
**Companion requirements:** [PRD v1.5](shaadisorted-prd.md)  
**Detailed data specification:** [Database Design v1.2](shaadisorted-database-design.md)  
**HTTP contracts:** [API Design v1.1](shaadisorted-api-design.md)  
**Purpose:** Implementation design for the agreed portfolio MVP  
**Status:** Architecture direction approved; operational defaults remain configurable

## 1. Architecture summary

ShaadiSorted is a multi-tenant modular monolith: one Next.js application contains its React interface, HTTP APIs, access checks, business logic, and integrations. It runs on Vercel's Node.js runtime and uses MongoDB Atlas through Mongoose.

Each wedding is an independent tenant. Users have global login accounts and wedding-specific memberships. Guests have no accounts: a household invitation link grants household-specific access, while one shared gallery link/QR grants gallery-only access for a wedding.

MongoDB stores application records, sessions, access-link metadata, email progress, and simple API rate-limit counters. A private Cloudflare R2 bucket stores photos. Resend sends explicitly requested emails. Google Places supplies basic vendor discovery when configured. Existing streaming providers handle broadcasting and video delivery.

There is one codebase and one application deployment. Vercel can execute it across multiple function instances; a monolithic application does not imply one permanently running process. Durable state therefore belongs in Atlas/R2 rather than process memory or the local filesystem.

This document specifies design, not completed implementation or measured capacity. It does not create infrastructure, send emails, or deploy the app.

## 2. Decisions and scope

| Area | Decision |
| --- | --- |
| Language | TypeScript throughout the app |
| Framework | Next.js App Router with React |
| Server runtime | Node.js for database, authentication, and integration operations |
| Hosting | One Vercel application |
| Architecture | Modular monolith; no separate Express service |
| Database | MongoDB Atlas, shared database and collections |
| Database library | Mongoose |
| Validation | Zod at input boundaries; Mongoose schemas for persistence |
| Staff authentication | Custom email/password authentication and database-backed cookie sessions; no Better Auth |
| Tenant | A wedding; membership determines the user's role within it |
| Photos | Private Cloudflare R2 Standard storage |
| Email | Resend Free, manually initiated resumable batches |
| API rate limiting | Application-owned, MongoDB-backed, one fixed-window per-IP policy |
| Guest invitations | One unique access link per household |
| Gallery | One shared gallery link/QR per wedding |
| Collaboration | Refresh/revalidation after changes; no required WebSocket service |
| Background infrastructure | No scheduler, queue, or separate worker in the MVP |

Use mutually compatible stable releases and a Vercel-supported Node.js LTS at implementation time; commit the dependency lockfile. Do not infer production package versions from examples in this document. Mongoose requires the Node.js runtime rather than the Edge runtime. [Source](https://mongoosejs.com/docs/nextjs.html)

The MVP retains manual household entry, one overall budget amount, one invitation design, several guest website themes, photos only, and external streaming. CSV tools, documents, detailed wedding-day timelines, itemised finances, travel arrangements, activity history, automated reminders, and WhatsApp integration remain deferred.

## 3. System context

```mermaid
flowchart TB
    Staff["Couple and family organisers"] --> App
    Guests["Guests: household link or gallery QR"] --> App
    subgraph Vercel["Vercel: one Next.js deployment"]
        App["Pages and API Route Handlers"] --> Guard["Validation, sessions, tenant access, API limiter"]
        Guard --> Modules["Wedding planning modules and integration adapters"]
    end
    Modules --> Atlas["MongoDB Atlas"]
    Modules --> R2["Private Cloudflare R2 bucket"]
    Modules --> Email["Resend"]
    Modules --> Places["Google Places"]
    App -. "temporary object URLs" .-> Guests
    Guests -->|"authorised upload/view"| R2
    Guests --> Stream["External streaming provider"]
```

The browser never connects to Atlas or receives database/service credentials. R2 credentials stay on the server; temporary URLs allow narrowly scoped browser access. The stream provider serves video directly.

## 4. Application structure and request flow

### 4.1 Modules

| Module | Responsibilities |
| --- | --- |
| Auth | Registration/login, password hashing, sessions, resets |
| Weddings and team | Create/select wedding, settings, memberships, team invitations |
| Functions | Dates, venues, instructions, cancellation, stream configuration |
| Tasks | Assignments, due dates, priorities, completion |
| Vendors | Saved vendors, function associations, Places adapter |
| Households and RSVP | Household records, invited functions, per-function responses |
| Invitations | Email previews, send requests, delivery records, manual resume |
| Guest access | Household/gallery tokens, guest sessions, revocation |
| Gallery | Albums, upload authorisation/finalisation, private viewing, deletion, QR |
| Notifications | Actionable in-app notifications and unread state |
| Shared infrastructure | Mongo connection, API wrapper, validation, rate limiting, errors, logs |

Suggested source layout:

```text
src/
  app/
    (auth)/
    (planning)/weddings/[weddingId]/
    invite/[token]/
    gallery-link/[token]/
    guest/[linkId]/
    api/
  modules/
    auth/ weddings/ functions/ tasks/ vendors/
    households/ invitations/ guest-access/ gallery/ notifications/
  lib/
    db/ http/ validation/ security/ rate-limit/ integrations/
  components/
```

Modules contain service functions and scoped database operations. Route Handlers stay thin. Shared UI components do not own access-control decisions. Mark database and integration modules server-only.

### 4.2 Server and browser responsibilities

- Server Components load initial page data by calling authorised services directly; they do not call the app's own HTTP APIs.
- Client Components handle interactive forms, filters, RSVP controls, upload progress, and notification interactions.
- Browser data mutations and incremental fetches use Route Handlers under `/api/`.
- Do not introduce Server Actions as an alternate browser mutation path in this MVP; this keeps the common API wrapper and limiter consistently applied.
- Use explicit response projections so guest responses never contain internal planning fields.
- After a mutation, refresh/revalidate relevant views. Long lists use bounded pagination, not unbounded downloads.

Server-side reads still require authorisation even though they bypass HTTP API routing. Next.js recommends a server data-access layer for new applications. [Source](https://nextjs.org/docs/app/guides/data-security)

### 4.3 Common API pipeline

```text
Request
  -> shared MongoDB-backed IP rate limiter
  -> allowed method/content type and bounded body validation
  -> origin/CSRF checks for browser mutations
  -> planning session OR guest capability validation
  -> wedding membership/role or guest-scope check
  -> Zod validation and tenant-scoped service
  -> database/integration operation
  -> projected response + request ID
```

Public login/reset/link-exchange endpoints skip membership checks but retain rate limiting and applicable request validation. Unauthenticated endpoints never infer privileged access from a submitted role or wedding ID.

## 5. Multi-tenancy and authorisation

### 5.1 Shared collections, explicit wedding context

Use one Atlas database with shared collections. Every wedding-owned document includes `weddingId`; the wedding document's `_id` is the tenant identifier. Global users, login sessions, reset tokens, provider usage, and IP rate-limit counters are deliberate exceptions.

The service layer receives a validated context such as `{ userId, weddingId, role }`. A URL/body wedding ID is an input to verification, not proof of access. Read/update/delete queries include both the resource ID and wedding ID. Related function, assignee, vendor, household, album, and photo IDs must be checked against the same wedding. Aggregation lookups and dashboard totals must maintain that scope.

Shared collections with a tenant field are a supported Atlas tenancy pattern; logical isolation is the application's responsibility. [Source](https://www.mongodb.com/docs/atlas/build-multi-tenant-arch/)

### 5.2 Membership rules

- One unique membership per `(weddingId, userId)`.
- Roles are `ADMIN` and `ORGANISER`; no global admin flag grants access to every wedding.
- Creating a wedding creates the wedding and its creator-admin membership together.
- Wedding selection lists only the current user's active memberships. A remembered selection is convenience, not authority.
- Invite acceptance requires a valid invite and a signed-in user whose normalised email matches the invited email.
- Only admins manage team access and delete a wedding. Organisers otherwise share the planning capabilities in the PRD.
- Preserve at least one admin. The creator plus partner-admin model is the usual setup, not a maximum; existing admins may invite additional admins through the same email-scoped team-invitation flow. Maintain the admin count through a serialised wedding update within the membership transaction so concurrent changes cannot remove the final admin or lose count increments. No hard admin cap is imposed.
- Removal applies only to the selected wedding. Check active membership on subsequent protected requests rather than relying on a role copied into a long-lived cookie.

Guests have no membership. Their context is derived from a valid access link and guest session, and cannot be upgraded by supplying a user ID or another wedding ID.

### 5.3 Media, caching, and identifiers

R2 keys use `weddings/{weddingId}/...` prefixes, but prefixes alone do not authorise access. Validate the photo record and caller scope before signing any object URL.

Authenticated pages, household responses, guest-link landing pages, and private gallery metadata use dynamic, non-publicly-cacheable responses. Any later server cache must include wedding and viewer scope in its key. Do not use a public image-optimisation cache to serve private gallery originals. Static theme assets may use normal public caching.

## 6. MongoDB data design

All records use UTC timestamps. IDs use a consistent MongoDB ObjectId representation; API DTOs serialise them as strings. Calendar dates and function times are displayed using the wedding timezone, defaulting to `Asia/Kolkata`.

### 6.1 Core collections

| Collection | Important fields and purpose |
| --- | --- |
| `users` | Normalised email, display name, password hash, account status |
| `sessions` | User ID, token hash, expiry, revoked state |
| `passwordResets` | User ID, token hash, expiry, consumed state |
| `weddings` | Couple details, city, date, timezone, theme, guest-access flag, overall budget, lifecycle status, admin count, media usage |
| `memberships` | Wedding ID, user ID, role, active/revoked status |
| `teamInvitations` | Wedding ID, normalised email, role, token hash, expiry, acceptance/revocation state |
| `functions` | Wedding ID, name, schedule, embedded venue/address, instructions, status, stream URL |
| `tasks` | Wedding ID, optional function ID/assignee ID, due date, priority, status |
| `vendors` | Wedding ID, manual contact details, category, status, bounded function ID array, Google place ID, internal notes |
| `households` | Wedding ID, display/contact details, optional group, lifecycle status |
| `householdFunctions` | Wedding ID, household ID, function ID, invited flag, response, accompanying count, response version |
| `guestLinks` | Wedding ID, `HOUSEHOLD` or `GALLERY` scope, optional household ID, token hash, encrypted recoverable token, revocation/version state |
| `guestSessions` | Guest-link ID, wedding ID, token hash, scope, optional household ID, expiry |
| `albums` | Wedding ID, optional function ID, title |
| `photos` | Wedding ID, album ID, upload ID, server-generated object keys, byte counts, dimensions, processing/removal state |
| `emailCampaigns` | Wedding ID, initiating member, invitation/reminder/update type, immutable content snapshot, progress |
| `emailDeliveries` | Explicit household/team/account scope; campaign/wedding/household or account identifiers as applicable; recipient, payload hash, encrypted household payload snapshot, idempotency key, provider ID, status, attempt state |
| `notifications` | Wedding ID, recipient user ID, type, target, read state, deduplication key |
| `rateLimits` | Hashed client-IP/window key, count, window start, cleanup expiry |
| `providerUsage` | Application-wide daily/monthly email reservations and media-byte reservations |

Do not embed all households, photos, tasks, or notifications inside the wedding document. Embed small bounded value objects, such as venue addresses. The vendor/function array is acceptable for the small number of wedding functions; validate its IDs.

`householdFunctions` combines invitation eligibility and the RSVP for that household/function. The PRD's invitation and RSVP concepts therefore do not require two independently updated collections.

Guest links, notifications, and operational email records are not a general activity-history feature.

### 6.2 Required indexes

| Collection | Index |
| --- | --- |
| Users | Unique normalised email |
| Memberships | Unique `(weddingId, userId)`; lookup by `(userId, status)` |
| Functions | `(weddingId, status, startsAt)` |
| Tasks | `(weddingId, status, dueAt)` and `(weddingId, assigneeId, status)` |
| Vendors | `(weddingId, category, status)`; partial unique `(weddingId, googlePlaceId)` only when a valid place ID exists |
| Households | `(weddingId, displayName)` and `(weddingId, group)` |
| Household functions | Unique `(weddingId, householdId, functionId)`; `(weddingId, functionId, invited, response)` |
| Guest links | Unique token hash; partial unique active household link per `(weddingId, householdId)` and active gallery link per wedding |
| Sessions/reset/guest sessions | Unique token hash; TTL on expiry; partial unique pending reset per user |
| Team invitations | Unique token hash; lookup by wedding/email/status |
| Photos | `(weddingId, status, createdAt, _id)` and `(weddingId, albumId, status, createdAt)` |
| Email deliveries | Partial unique `(campaignId, householdId)` for household scope; globally unique idempotency key; lookup by wedding/scope/campaign/status |
| Notifications | Recipient-scoped unread and all-feed time indexes; unique wedding/recipient/deduplication key |
| Rate limits | Unique deterministic `_id`; TTL on cleanup expiry |

TTL cleanup is asynchronous. Always check session, reset-token, and guest-session expiry during authorisation. Create indexes through an explicit setup/migration command; do not depend on production startup auto-indexing. Use unique indexes for durable duplicate prevention. [TTL source](https://www.mongodb.com/docs/manual/core/index-ttl/), [unique-index source](https://www.mongodb.com/docs/v8.0/core/index-unique/)

### 6.3 RSVP and dashboard rules

- `AWAITING`, `ATTENDING`, and `NOT_ATTENDING` are separate response states.
- Accompanying count is a non-negative integer; attending total is `1 + accompanyingCount` only for `ATTENDING`.
- The count excludes the responding household representative; the UI states this explicitly.
- Count only invited records for active functions and active households.
- Save against the existing household/function record; do not upsert arbitrary invitations from guest input.
- Use a response version for concurrent edits. A stale update returns `409` and the latest response, avoiding silent overwrites between a relative and an organiser.
- Compute task progress and RSVP totals from scoped records. Do not maintain separate attendee counters in the MVP.
- Store overall estimated budget as one validated amount, preferably integer paise; no actual-spend or balance calculations.

## 7. Authentication and session design

### 7.1 Planning users

Use custom session authentication rather than Better Auth or a shared application API key. Password hashing uses an established Argon2id implementation with parameters chosen and tested for the deployed runtime; do not implement password cryptography manually. [Password-storage guidance](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html)

On successful login:

1. Generate a cryptographically random 32-byte opaque session token.
2. Store its SHA-256 hash, user ID, and expiry in `sessions`.
3. Set the raw token in a host-only `Secure`, `HttpOnly`, `SameSite=Lax` cookie in production.
4. On protected requests, validate the session and current wedding membership.

Starting session lifetime is seven days, configurable. Rotate tokens on login and invalidate affected sessions after password reset. Logout revokes the database session and clears its cookie. Authentication errors must not disclose whether an email address exists.

Registration returns the same generic acknowledgement for a valid new or existing email and does not establish a session. The user signs in afterwards; an existing account/password is never overwritten. Login/reset responses remain non-disclosing. Exact status/envelope behaviour is defined in the API contract.

Password reset uses an emailed, short-lived, single-use random token, stored only as a hash. A `GET` opens the reset form; only a validated `POST` consumes the token. Consume the reset and update password/session invalidation atomically. Apply strict input lengths before expensive password-hash work.

Use same-origin JSON requests and explicit Origin validation for cookie-authenticated browser mutations; reject unexpected/missing origins in deployed browser flows. Cookies and frontend redirects do not replace permission checks in services. Do not put session credentials into local storage. [Session guidance](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html)

### 7.2 Registration and creating weddings

There is no global first-admin bootstrap. A registered user may create their own wedding but cannot enter an existing one without membership. Create the wedding, admin membership, default General album, and initial gallery-link record in one database transaction. Use a client request ID so a repeated create request does not accidentally create duplicate weddings.

Approved on 13 November 2026: that transaction also inserts a minimal creator-scoped `weddingCreations` record with the request UUID, canonical fingerprint and wedding ID. Retain it indefinitely, including after hard deletion; there is no TTL or stored wedding-content/response snapshot. Replay verifies current account, membership and lifecycle. A removed resource stays unavailable instead of being recreated. Gallery access remains disabled; the initial token is hashed and authenticated-encrypted without being returned by onboarding.

Joining a team requires both the signed-in matching email and possession of the invitation token delivered to that email. A token scoped to one wedding cannot be used to join another. Role values come from the invitation record, not the request body.

## 8. Household links, shared gallery links, and guest sessions

### 8.1 Two scopes

| Scope | Allowed access |
| --- | --- |
| Household | Wedding welcome content, invited active functions, own household RSVP, shared gallery, relevant streams |
| Gallery | Shared wedding gallery viewing/uploading only |

Create one active household link per household and one active gallery link per wedding. They use the same wedding theme, not personalised invitation content. Gallery albums are a shared wedding-wide space; household function invitations do not create photo-level audience partitions.

### 8.2 Token lifecycle and repeat sharing

Generate random 32-byte tokens. Store a hash for validation. Because organisers must later copy/resend the same link and regenerate its QR, also store an authenticated-encrypted copy of the active household/gallery token using a server-only encryption key. This is a deliberate exception to hash-only storage: login, reset, and team-invitation tokens do not need recoverable copies.

Only authorised planning services may decrypt household/gallery tokens. Use a standard AES-GCM library/API, fresh nonce per encryption, and key-version metadata; keys never enter MongoDB or client bundles. Document the key rotation/re-encryption procedure before replacing a production key.

The landing page contains no third-party embeds or analytics. A same-origin POST exchanges the link for a separate guest-session cookie, then the browser navigates to `/guest/{linkId}` so the share token is absent from subsequent navigation. Opening a link does not consume it, update attendance, or send mail. Redact tokens from application logs and configure `Referrer-Policy: no-referrer` on guest/token pages.

The MVP may keep one active guest context per browser; opening another household or wedding link replaces that guest context. Planning-user login remains separate. A guest request must match its session to the requested link context; a stale tab must not modify another household.

Each request checks the originating guest link is active, the wedding is active, and guest access is enabled. Revoking/regenerating a link invalidates sessions derived from the old link on subsequent requests. Household removal and wedding deletion have the same effect. Already-issued R2 view URLs can remain usable until their short expiry; revocation is not retroactive to those URLs.

Anyone holding a valid link has its limited access. The MVP intentionally does not identify or verify the individual family member using it.

## 9. HTTP API boundaries

Use JSON and consistent error responses, for example `{ error: { code, message, requestId, fieldErrors? } }`. Never return stack traces, database details, raw tokens, or secret values in errors. Return `401` for missing/expired authentication, `403` for a disallowed role within an accessible context, and `404` for missing or inaccessible tenant resources. Use `409` for version conflicts, `413` for oversized requests, `429` for API throttling, and `503` for unavailable dependencies.

Representative routes; detailed schemas can be derived during implementation:

| Area | Representative endpoints |
| --- | --- |
| Auth | `POST /api/auth/register`, `/login`, `/logout`, `/forgot-password`, `/reset-password`; `GET /api/auth/session` |
| Weddings | `GET/POST /api/weddings`; `GET/PATCH/DELETE /api/weddings/{weddingId}` |
| Team | `/api/weddings/{weddingId}/members`, `/team-invitations`; `POST /api/team-invitations/accept` |
| Planning | `/api/weddings/{weddingId}/functions`, `/tasks`, `/vendors`, `/households` with item routes |
| RSVP management | `/api/weddings/{weddingId}/households/{householdId}/functions/{functionId}` |
| Dashboard/notifications | `/api/weddings/{weddingId}/dashboard`, `/notifications` |
| Email | `POST /api/weddings/{weddingId}/email-campaigns`; `POST .../email-campaigns/{campaignId}/send-next`; `GET .../{campaignId}` |
| Guest entry | `POST /api/guest/exchange`, `GET /api/guest/{linkId}/home` |
| Guest RSVP | `PUT /api/guest/{linkId}/functions/{functionId}/rsvp` |
| Gallery | `GET /api/guest/{linkId}/photos`; `POST .../uploads`; `POST .../uploads/{uploadId}/complete` |
| Planning gallery | `/api/weddings/{weddingId}/photos`, `/albums`, `/gallery-link`, `/gallery-qr` |
| Vendor discovery | `GET /api/weddings/{weddingId}/vendor-search` |

For guest operations, derive wedding/household identity from the validated capability; do not accept it as authoritative body data. Planning gallery actions use the same gallery service with a membership-based context. Parse allowed fields explicitly and reject MongoDB operators or arbitrary filter objects from clients.

Use default list size 25 and a maximum of 100; photo pages default to 24. Prefer cursor pagination with stable timestamp/ID ordering for gallery/notification lists. Small planning lists can use bounded page pagination. Do not return all private photo URLs or all households in a generic wedding response.

## 10. Simple application-owned API rate limiting

### 10.1 One policy

Apply one shared fixed-window limit to all API routes, before business processing. All API paths and weddings share the same counter for a client IP in the current minute. There are no per-feature tiers, Redis service, or Vercel rate-limiting rules.

Starting configuration, subject to load/venue-Wi-Fi testing:

| Setting | Initial value |
| --- | --- |
| Window | 60 seconds, aligned to UTC minute boundaries |
| Maximum | 300 API requests per client IP per minute |
| Counter identity | HMAC of normalised client IP plus current window identifier |
| Storage | `rateLimits` collection in Atlas |
| Old-record cleanup | TTL approximately 10 minutes after the window |
| On exceeded limit | HTTP 429 and `Retry-After` until next window |
| On limiter/database failure | HTTP 503; do not silently bypass |

The threshold is an operational default, not a proven capacity or product constraint. Adjust one setting if venue guests sharing an IP are blocked during representative testing.

### 10.2 Algorithm

1. Obtain the platform-supplied client IP using Vercel's documented headers, behind the expected Vercel ingress. Use an explicit local-development fallback; never trust arbitrary user-selected identity headers. [Header source](https://vercel.com/docs/headers/request-headers)
2. Compute `windowStart = floor(now / 60 seconds) * 60 seconds`.
3. Build a deterministic unique key from the environment, HMAC-protected IP, and window start. Do not include API path or wedding ID, which would let a caller obtain a fresh allowance by changing paths/tenants.
4. Atomically increment `count` with `findOneAndUpdate`, using upsert and returning the updated document. Initialise the expiry/window values on insertion.
5. If two first requests race to create the same key, handle the unique-key collision by retrying the increment against the existing key. Do not perform a separate read-then-write count.
6. Allow if the returned count is within the threshold; otherwise return 429. Rejected requests may still increment the counter, without extending the fixed window.
7. MongoDB removes stale records through TTL. The window identifier, not physical deletion, determines when a new allowance begins.

Single-document updates provide the required atomic increment behaviour. [Source](https://www.mongodb.com/docs/manual/core/write-operations-atomicity/)

### 10.3 Limits of this intentionally small design

There is one database update per API request. Fixed windows permit bursts around their boundary. Shared IPs share an allowance. The rule covers API requests, not Next.js page rendering, direct R2 transfers, or video delivery. It is basic abuse control, not a substitute for infrastructure-level flood protection or provider spending controls. These are accepted MVP trade-offs; no more complex limiter is required initially.

## 11. Private photo storage and uploads

### 11.1 Storage structure

Use a private R2 Standard bucket with server-generated keys:

```text
weddings/{weddingId}/pending/{uploadId}
weddings/{weddingId}/photos/{photoId}/display.webp
weddings/{weddingId}/photos/{photoId}/thumb.webp
```

The browser can upload only to its temporary pending key. It never receives bucket credentials or write access to published photo keys. Cover images can use the same validated image pipeline with a planning-only scope.

### 11.2 Upload sequence

```mermaid
sequenceDiagram
    participant G as Guest browser
    participant A as Next.js API
    participant D as MongoDB Atlas
    participant R as Private R2
    G->>A: Request upload permission
    A->>D: Check capability, reserve bytes, create pending photo
    A-->>G: Short-lived PUT URL and upload ID
    G->>R: Upload to temporary key
    G->>A: Complete upload
    A->>R: Read and validate uploaded image
    A->>R: Write sanitised display image and thumbnail
    A->>D: Mark ready and settle byte reservation
    A->>R: Delete temporary object
    A-->>G: Ready photo metadata
```

Direct browser uploads avoid routing photo request bodies through Vercel Functions. Vercel currently documents a 4.5 MB function request/response payload limit; upload metadata and API responses stay small. [Vercel limits](https://vercel.com/docs/functions/limitations), [R2 signed URLs](https://developers.cloudflare.com/r2/api/s3/presigned-urls/)

Initial technical defaults:

- Accepted inputs: JPEG, PNG, WebP; no SVG, GIF animation, or video.
- Maximum input: 5 MiB and 32 megapixels; clear errors for larger/unsupported files.
- Upload URL expiry: five minutes. View URL expiry: two minutes.
- Process/finalise one image per request; the browser sends a bounded number of concurrent uploads.
- Validate actual bytes, decode success, dimensions, and content; do not trust the filename, declared MIME type, or client-reported size.
- Re-encode a bounded display image and thumbnail with Sharp, strip unnecessary metadata, and preserve correct visual orientation. Pixel limits and output handling are configurable. [Sharp input](https://sharp.pixelplumbing.com/api-constructor/), [Sharp output](https://sharp.pixelplumbing.com/api-output/)
- Publish the database record as ready only after validated output objects exist. This is automatic validation, not organiser approval.

Use a processing claim/version so repeated completion requests return the existing result rather than publish duplicates. Recheck the guest capability at completion, including whether the wedding is still accepting guest access.

### 11.3 Viewing, removal, and quotas

Return signed thumbnail/display URLs only after validating the viewer's current wedding access. A gallery page gets a bounded set of URLs. Use private/no-store page metadata; guest images bypass any public Next.js optimisation cache. Public theme assets remain cacheable.

On removal, mark the photo unavailable immediately and delete its published objects. If storage deletion fails, keep a cleanup-needed record rather than forgetting the keys. A documented, manually invoked maintenance command cleans abandoned uploads and failed deletions; it must be restartable. TTL deletion of a MongoDB record does not delete R2 objects.

Reserve media capacity atomically before authorising uploads and settle actual final bytes afterwards. Initial portfolio admission targets are 5 GiB app-wide and 1 GiB per wedding, configurable deployment limits rather than permanent product limits. Include display/thumbnail objects and temporary reservations in accounting.

These controls reduce spending risk but are not a guaranteed R2 billing ceiling: temporary uploads, reusable signed URLs until expiry, cleanup failures, and request operations still consume provider resources. Configure CORS for exact app origins and restrict bucket credentials to the required bucket/actions. R2's included allowance is account-wide, not per wedding. [CORS/signed URL guidance](https://developers.cloudflare.com/r2/api/s3/presigned-urls/)

## 12. Resend email and manual resumable batches

### 12.1 Sending model

An organiser previews recipients/content and explicitly creates a campaign. Persist the recipient list and encrypted immutable household-email payload snapshots. Creating a campaign alone does not send mail. Delivery records distinguish household, team-invitation, and account emails so shared quota accounting includes every scope without exposing global account emails in tenant lists. Team/reset credential payloads are built in request memory; replacement requests issue new tokens rather than persisting recoverable reset/invitation secrets.

The browser calls `send-next` to process a small batch, initially up to five deliveries per request with bounded concurrency. Await provider responses and write results before returning. Continue only while the organiser's page is open and sending is enabled; closing it leaves unfinished records for a later manual resume. No fire-and-forget loop, cron, or worker is required.

Store per-recipient states such as `PENDING`, `SENDING`, `SENT`, `FAILED`, `UNKNOWN`, `QUOTA_BLOCKED`, and `CANCELLED`. `SENT` means accepted by Resend, not read or delivered. The interface can summarise these into the PRD's simple send states with explanatory details.

### 12.2 Retry and duplicate prevention

- Each campaign/household delivery has a durable unique record and stable idempotency key.
- An atomic processing claim prevents two organisers/tabs from sending the same delivery concurrently.
- Use the same payload and idempotency key when retrying the same delivery. Intentional resends create a new delivery intent/key.
- If the provider accepts an email but the database update fails, treat the result as unknown and reconcile/retry with the same key within the provider's deduplication period.
- Resend currently retains idempotency keys for 24 hours. An unresolved unknown outcome after that window requires reconciliation or explicit organiser acknowledgement before a new send; do not promise exactly-once delivery across arbitrary outages. [Source](https://resend.com/docs/dashboard/emails/idempotency-keys)
- Link regeneration, content edits, or recipient edits invalidate pending payloads. Rebuild them as new confirmed send intents; do not silently mutate a payload associated with an existing idempotency key.

### 12.3 Free-plan accounting and deferred setup

Resend Free currently allows 100 transactional emails per UTC day and 3,000 per month. These allowances are shared across all weddings and account/membership/reset emails. [Source](https://resend.com/docs/knowledge-base/account-quotas-and-limits)

Use an application-wide quota reservation when claiming a send, including concurrent campaigns. Honour provider errors/rate-limit headers; an internal estimate is not authoritative when emails are also sent from another tool or provider dashboard. Preserve unsent work, show quota exhaustion, and let the organiser manually resume after allowance is available. Do not automatically resume the next day.

A verified sending domain remains deferred setup. Without it, use a clearly labelled preview/test-recipient mode and never mark an unsent invitation as sent. Real-recipient sending remains disabled until configured. [Domain requirement](https://resend.com/docs/knowledge-base/403-error-resend-dev-domain)

## 13. Vendor discovery, streaming, and notifications

### 13.1 Vendor discovery

Put Google Places behind a server-side adapter. Only planning members may search; the chosen location comes from the wedding/function or their explicit override. Keep the API key server-only, request only required fields, and use provider quotas.

Google billing enablement is deferred. Before configuration, display a truthful unavailable/not-configured state and keep manual vendor management usable. Fictional demo results must be labelled. Do not scrape Google search pages as a replacement.

Store a Google place ID and user-authored planning data separately from Google-sourced content. Fetch/display source details and attribution according to permitted retention rules rather than permanently copying all returned business details. Google requires billing for Places use and restricts storage of source content, with place IDs an exception. [Billing](https://developers.google.com/maps/documentation/places/web-service/usage-and-billing), [content policies](https://developers.google.com/maps/documentation/places/web-service/policies?hl=en)

### 13.2 Streaming

Store a validated HTTPS URL on the function. An allowlisted provider adapter builds a supported embed from a parsed video ID; otherwise display a normal external link. Never accept arbitrary HTML/iframe scripts or fetch arbitrary URLs on the server. Authorise the function before revealing its stream. The provider may impose its own viewing requirements; the app cannot override them.

### 13.3 Notifications

Persist actionable notifications for task assignments/due-date changes and function schedule/venue/cancellation changes. Write them with the related mutation where consistency is required, using deterministic deduplication keys. No external event bus is needed.

Read notifications through wedding-and-recipient scoped queries. Mark-read updates use the same scope. Show new values after navigation/mutation refresh; optional polling can run while the notification panel is open. There is no general activity feed or mandatory real-time transport.

## 14. Consistency, concurrent edits, and deletion

### 14.1 Database boundaries

Prefer atomic single-document writes. Use short Atlas/Mongoose transactions for wedding creation with initial membership, team acceptance, admin-count/membership changes, password reset/session invalidation, and changes that must persist with their notification records. Do not call Resend, R2, or Google inside a transaction callback, since transaction retries could repeat external side effects. [Transaction guidance](https://www.mongodb.com/docs/manual/core/transactions/)

RSVP writes target an existing invited record and use a version. Use version checks for other forms where concurrent family edits could lose information. Return 409 with a reload/review path. Avoid UI optimistic updates for destructive changes; show success after the server confirms.

### 14.2 Function and household changes

Cancelled functions remain visible as cancelled where appropriate but are excluded from active prompts/totals. Removing a household's invitation changes its eligibility in `householdFunctions`, preventing future guest access and excluding its response from active totals.

Before hard deletion, mark a function/household inactive so access and totals change immediately. Remove linked invitation/RSVP data and detach tasks/vendor associations in bounded operations consistent with the PRD. Preserve independent tasks/vendors. Recheck active eligibility on RSVP save.

### 14.3 Wedding deletion

Only an admin can confirm deletion of the selected wedding. Mark it `DELETING` first; normal planning/guest access, new uploads, and email sends are blocked immediately. Keep the deleting admin's ability to view/resume deletion progress through a dedicated control.

Delete tenant records and R2 keys in bounded, restartable chunks triggered by the deletion page or an explicit maintenance command. Remove the wedding and memberships last. Do not claim all provider objects were deleted after one successful database update. Closing the browser may pause cleanup; the state must remain resumable without granting ordinary access again.

Deleting one wedding must not delete its members' global user accounts, their other memberships, other weddings' objects, or global shared service settings.

## 15. Vercel deployment and Atlas connection management

- Deploy one Next.js project with Node.js Route Handlers and server-rendered planning/guest pages. A static export cannot fulfil the runtime requirements.
- Use one shared connection helper and cached connection promise per warm instance. Register models once; handle development hot reload without recompiling models.
- Never close the Mongo connection at the end of each request. Configure conservative pool sizes and timeouts against the selected Atlas tier; do not assume one warm instance represents the entire deployment.
- Start pool tuning around five connections per instance with no minimum warm pool, then measure against actual Atlas connection limits. This is a starting setting, not guaranteed cluster capacity.
- Place application compute and Atlas near each other where available. Select the actual region after checking account/plan availability.
- Configure Atlas network access explicitly. Standard serverless egress may require a broader allowlist than a fixed server; choose supported egress controls or document the restricted-credential/TLS trade-off before production use. Never embed a database password in a URI printed to logs.
- Use private development/preview resources separate from production. Preview deployments must not send to real recipients or mutate production weddings.
- Do not depend on the local disk, in-memory sessions/counters, work continuing after a response, or long-lived sockets.
- Direct R2 uploads and bounded email/finalisation requests keep work within the selected Vercel plan's function limits. Verify duration/memory settings on that plan during deployment rather than assuming a fixed limit here.

Mongoose documents connection reuse for serverless environments. [Mongoose source](https://mongoosejs.com/docs/lambda.html), [Next.js deployment](https://nextjs.org/docs/app/getting-started/deploying)

## 16. Configuration, secrets, and operating defaults

Validate server configuration at startup; never expose these secrets through `NEXT_PUBLIC_*` variables.

| Configuration | Purpose |
| --- | --- |
| `APP_ORIGIN` | Canonical link generation and origin validation; never derive trusted email links from arbitrary request Host headers |
| `MONGODB_URI`, `MONGODB_DB` | Atlas connection and environment database |
| `TOKEN_ENCRYPTION_KEY`, key version | Recoverable household/gallery link encryption |
| `RATE_LIMIT_IP_SECRET` | HMAC IP counter identities |
| `RATE_LIMIT_MAX`, `RATE_LIMIT_WINDOW_SECONDS` | One API policy; initial 300 requests / 60 seconds |
| `SESSION_TTL_SECONDS` | Planning-session lifetime; initial seven days |
| `RESEND_API_KEY`, `EMAIL_FROM`, `EMAIL_ENABLED` | Email provider and explicit real-sending switch |
| `R2_ACCOUNT_ID`, bucket, access key, secret | Private object-storage access |
| Upload/view expiry, max bytes/pixels, storage targets | Bounded media operations |
| `GOOGLE_PLACES_API_KEY`, `VENDOR_DISCOVERY_ENABLED` | Optional configured discovery |

Use 30-minute reset tokens, seven-day team invitations, 24-hour guest sessions, five-minute upload URLs, and two-minute image-view URLs as initial defaults. Long-lived household/gallery links remain active until revoked, regenerated, or their wedding is disabled/deleted. Expiry values must be explicit in both validation and cookies where applicable.

R2 Standard currently includes 10 GB-month storage, one million Class A operations, and ten million Class B operations per month, with free direct internet egress. Usage beyond included allowances can be billed; other metered services can have their own charges. All weddings share the account's allowances. [R2 pricing](https://developers.cloudflare.com/r2/pricing/)

Service limits are verified as of this document's date and must be rechecked before launch. Do not present a free-plan configuration as a guarantee of zero operating cost.

## 17. Errors, observability, and maintenance

| Failure | Expected behaviour |
| --- | --- |
| Invalid/expired login session | Clear cookie as appropriate; request login; reveal no protected data |
| Revoked guest link or disabled wedding access | Guest unavailable state; no new signed media URLs |
| Tenant/resource mismatch | No data returned; inaccessible-resource response |
| Rate exceeded | 429 with retry timing; keep form values |
| Atlas/limiter unavailable | 503; no silent unauthorised or unmetered operation |
| R2 upload/finalisation failure | Keep retryable pending/failed state; do not publish broken image |
| Resend failure/quota exhausted | Preserve delivery progress and expose manual retry/resume |
| Unknown email outcome | Reconcile using durable record/idempotency window; no blind resend |
| Google unavailable/unconfigured | Search error/unavailable state; manual vendor entry remains usable |
| Stream unavailable | Clear message and external link where valid |
| Concurrent form update | 409 and latest data; user reviews before retry |

Log request ID, route template, result, duration, and internal tenant/resource identifiers where useful. Never log passwords, session/share/reset tokens, full invitation URLs, provider secrets, or raw email payloads. Avoid logging guest personal details unnecessarily. Platform access logs and error reporting also need review for token-bearing landing URLs.

Track basic operational signals: error rates, 429 frequency, slow database queries, connection pressure, upload failures, pending deletions, and email pending/failed/unknown counts. These are operational logs, not an activity-history product feature.

Provide explicit maintenance commands for index setup, orphaned media cleanup, deletion resumption, and demo-data seeding. Commands must support a dry-run/review mode and be environment-scoped. Do not delete metadata needed to find abandoned provider objects.

Backup and restore capability depends on the chosen Atlas tier. Document a practical database export/restore procedure and R2 retention/deletion behaviour before real wedding use. Keep deploy rollback separate from database/schema rollback; use additive, versioned data changes where possible.

## 18. Validation and release checks

The following tests are required during implementation; they have not been executed by creating this document.

### 18.1 Access and tenant isolation

- Seed at least two weddings, a user with membership in both, and users belonging to only one.
- Attempt cross-wedding reads/writes using changed wedding IDs, resource IDs, task assignees, vendor function IDs, albums, photos, campaign IDs, and aggregation filters.
- Confirm removal from one wedding stops that access without affecting the user's other wedding.
- Confirm roles are wedding-specific; an admin of Wedding A cannot manage Wedding B as an organiser.
- Verify reset/invitation tokens expire, are single-use where specified, and cannot assign submitted roles.
- Race final-admin changes and confirm at least one admin remains.

### 18.2 Guest and RSVP journeys

- Verify household links expose only invited functions and their own RSVP.
- Verify gallery QR access cannot obtain household data, RSVP endpoints, or streams.
- Open different guest links in the same browser and confirm stale contexts cannot affect another household.
- Test revoked links, disabled guest access, removed households, cancelled functions, and stale guest sessions.
- Test attending with accompanying count, declined, pending, partial completion, repeated submissions, and concurrent household/organiser edits.
- Confirm dashboard totals exclude inactive/uninvited records and remain correct after changes.

### 18.3 Concurrency, rate limiting, and external failures

- Send concurrent requests from two application instances for the same IP/window; confirm one shared allowance and no duplicate counter documents.
- Test minute transitions, delayed TTL deletion, missing/spoofed client-IP inputs, 429 headers, and limiter failure behaviour.
- Test multiple guests on a shared venue IP before accepting the initial threshold.
- Test email double clicks, concurrent organisers, provider timeouts, accepted-but-not-saved outcomes, quota exhaustion, manual resume, and regenerated invitation links.
- Test photo size/type spoofing, decode/pixel limits, repeated completion, upload URL reuse, revoked access before completion, cross-tenant object IDs, and failed storage deletion.
- Confirm previously issued media URLs expire as documented and no public cache exposes private gallery content.

### 18.4 Capacity and usability

Use several functions, two admins, around 5–6 organisers, and approximately 500 attendees for a representative wedding, plus a second tenant for isolation. Attendees are not the same as household records. Exercise paginated households/photos, dashboard aggregation, and saved responses.

Aim for the PRD's normal-operation two-second target for core list/filter/RSVP operations, excluding external-provider delays. Measure and report cold starts and database contention separately; the target is not a claim about simultaneous support for unlimited weddings.

Validate phone layouts, keyboard navigation, labelled forms, preserved inputs after errors, and clear distinction between saved, sent, accepted, failed, and awaiting states. Run checks against a production-like Vercel preview with isolated data before release.

## 19. Implementation sequence and later evolution

1. Establish TypeScript/Next.js structure, Mongoose connection helper, schemas/indexes, custom authentication, shared API wrapper, and rate limiter.
2. Implement wedding creation/selection, invitations/memberships, and automated tenant-isolation tests before adding all planning modules.
3. Add functions, tasks, vendors, overall budget, and scoped dashboard queries.
4. Add manual households, household/function invitations, guest-link exchange, and RSVP concurrency handling.
5. Add email previews, durable delivery records, quota-aware manual batches, and safe retry behaviour.
6. Add themes, private R2 uploads/viewing, gallery QR, and streaming adapter.
7. Add notifications, configured vendor discovery, failure recovery, maintenance commands, and representative deployment testing.

Do not add Redis, queues, workers, WebSockets, database-per-tenant provisioning, sharding, or microservices by default. Reconsider only when measured need or changed product requirements justify them. Candidate triggers include sustained database load from counters, a requirement to finish email sends after browser closure, heavier image processing, or strict enterprise tenant isolation.

Documents, detailed timelines, financial breakdowns, automated reminders, and other PRD exclusions remain product roadmap choices; multi-tenancy does not automatically add them.

## 20. Deferred setup and document alignment

The design has no unresolved architectural blocker. The following are intentionally left for implementation/deployment:

- Verify a sending domain and enable real Resend sending.
- Decide Google billing/account setup and enable live Places discovery.
- Select exact compatible package/runtime releases, Atlas tier, Vercel region/plan settings, and network access configuration.
- Finalise visual branding, theme choices, and validate initial operational limits through testing.

Until services are configured, use explicit unavailable/preview states rather than fake success. Do not silently remove features from the PRD.

PRD v1.5 accompanies this document and restores multiple independent weddings, wedding-scoped memberships, and wedding selection. It retains the removal of CSV import/export and records application-owned API rate limiting. The documents agree on household invitation links, one shared gallery link/QR per wedding, custom staff authentication, and the existing MVP exclusions. Database Design v1.2 specifies exact fields, indexes, scoped email-delivery records, and consistency/lifecycle rules. API Design v1.1 defines HTTP operations and refines durable replay fingerprints and campaign-building metadata; these details do not add product features.

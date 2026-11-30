# ShaadiSorted — API Design and Contracts

**Version:** 1.1  
**Date:** 12 November 2026  
**Implementation target:** Next.js Route Handlers on the Node.js runtime  
**Companions:** [PRD v1.5](shaadisorted-prd.md), [System Design v1.3](shaadisorted-system-design.md), [Database Design v1.2](shaadisorted-database-design.md)  
**Status:** MVP specification; registration/login/session/logout, password reset and atomic draft-wedding creation are implemented locally. See [project status](project-status.md) for verification, email configuration limits, and remaining endpoints. Nothing deployed.

## 1. Purpose and API boundaries

This document defines the MVP HTTP interface: routes, inputs, output projections, authentication, tenant permissions, validation, pagination, concurrency, retry behaviour, and errors.

The application is a Next.js/Node.js modular monolith backed by MongoDB Atlas through Mongoose. Each wedding is a tenant. Planning users authenticate with email/password sessions; guests use household-specific or shared-gallery capabilities without accounts.

All browser-initiated mutations use `/api/` Route Handlers and the common API wrapper. Server Components may call the same authorised services directly for initial page reads, without a loopback HTTP request. No alternate Server Action mutation interface is introduced in the MVP. [Next.js Route Handlers](https://nextjs.org/docs/app/getting-started/route-handlers)

The API does not expose database queries, index setup, global user administration, raw R2 credentials, operational quota-counter editing, or an application-wide list of weddings. No CSV, payment, document, travel, scheduled-message, or video-upload endpoints exist.

## 2. Transport and common conventions

### 2.1 URLs, methods, and formats

- Base path: `/api`. This document is contract version 1; no `/v1` path segment is added for the first private application API.
- HTTPS in deployed environments. The browser uses the same origin as the app.
- Request/response JSON uses camelCase. Resource IDs are 24-character hexadecimal ObjectId strings; request/upload IDs are UUIDs.
- Dates/times are ISO 8601 UTC strings ending in `Z`; date-only wedding dates use `YYYY-MM-DD`.
- Enum values match database enums. Counts and money are integers; budget values are paise, not rupees.
- `PATCH` changes only supplied allowlisted fields. Omitted means unchanged; `null` clears a nullable field. Empty strings do not silently clear dates, IDs, or amounts.
- JSON mutation bodies require `Content-Type: application/json`. Initial body limit is 64 KiB. Images upload directly to R2, never as JSON/base64 or app multipart bodies.
- No request body on `GET` or `DELETE`. Delete preconditions use explicit query parameters described below.
- Unrecognised body fields and query parameters return a validation error, preventing accidental mass assignment.
- Passwords/tokens are not trimmed or logged. Human-readable fields follow the database's text normalisation rules.
- `GET` never sends email, consumes an invitation, updates an RSVP, completes an upload, or advances deletion.

General method/status semantics follow HTTP standards; application-specific concurrency checks below use explicit versions rather than HTTP ETags. [HTTP semantics](https://www.rfc-editor.org/rfc/rfc9110.html)

### 2.2 Success envelopes

Single resource/action:

```json
{
  "data": {
    "id": "700000000000000000000001",
    "version": 2
  },
  "meta": {
    "requestId": "7f08eedd-7fd6-4aa3-9042-314fed42be47"
  }
}
```

Lists:

```json
{
  "data": {
    "items": [],
    "pageInfo": {
      "hasMore": false,
      "nextCursor": null
    }
  },
  "meta": {
    "requestId": "7f08eedd-7fd6-4aa3-9042-314fed42be47"
  }
}
```

`204 No Content` has no JSON body. `201 Created` includes a `Location` header for the resource. A replayed idempotent create returns `200` and the same resource, after current access checks. Headers remain available on empty responses.

`202 Accepted` means the described state was saved and further work remains. It does not imply a background worker exists. Upload completion, campaign building, and deletion resume only through explicit follow-up requests when necessary.

### 2.3 Error envelope

```json
{
  "error": {
    "code": "VERSION_CONFLICT",
    "message": "This response changed. Review the latest values before saving again.",
    "requestId": "7f08eedd-7fd6-4aa3-9042-314fed42be47",
    "retryable": false,
    "fieldErrors": {},
    "details": {
      "currentVersion": 3
    }
  }
}
```

`fieldErrors` and `details` are optional, allowlisted objects. Field-error keys are dotted request paths and values are arrays of friendly strings. Details never include raw database documents, stack traces, credential hashes, ciphertext, provider secrets, or another household's information.

### 2.4 Headers and cookies

| Header/cookie | Contract |
| --- | --- |
| `X-Request-Id` response | Server-generated correlation ID, also in JSON |
| `Cache-Control` response | `private, no-store` for application API responses, including private signed URLs and previews |
| `Origin` request | Must equal configured app origin for browser mutations; reject missing/unexpected origins in deployed browser flows |
| `Idempotency-Key` request | UUID, required only for wedding and email-campaign creation |
| `Retry-After` response | Integer seconds for API throttling and known temporary waits |
| `X-RateLimit-Limit` response | Configured API request allowance |
| `X-RateLimit-Remaining` response | Remaining allowance, bounded at zero |
| `X-RateLimit-Reset` response | Current window's end as Unix seconds |
| Planning cookie | Production `__Host-ss_session`: Secure, HttpOnly, SameSite=Lax, Path=/, no Domain |
| Guest cookie | Production `__Host-ss_guest` with the same cookie protections |

Use distinct development cookie names when local HTTP cannot satisfy production cookie requirements. Cookies contain opaque session credentials; APIs do not accept a user-selected role or wedding as a substitute. No bearer API-key or local-storage token scheme is required.

### 2.5 Pagination and filters

Use cursor pagination consistently. Common list parameters: `limit` (default 25, max 100) and optional `cursor`. Gallery default is 24. Vendor search returns at most 20 results per provider page as an initial policy.

Each route below lists its additional permitted filters. Sorting is server-defined and stable, using ID as a tiebreaker. Cursors are opaque, bounded, and bound to the tenant/view/filter/sort context; they never contain executable MongoDB queries. Changing filters invalidates an old cursor and returns `400 INVALID_CURSOR`.

An empty list is `200`, not `404`. Responses do not promise an exact total count for every paginated collection; dedicated summary endpoints provide meaningful totals.

## 3. Authentication, tenancy, and permissions

Access labels used in the route tables:

| Label | Meaning |
| --- | --- |
| Public | No login session required; rate limit and request validation still apply |
| User | Active global login session; no wedding membership implied |
| Team | Active Admin or Organiser membership in the route's wedding |
| Admin | Active Admin membership in the route's wedding |
| Household | Valid guest session derived from the matching active household link |
| Gallery | Valid household OR shared-gallery guest session for the route context |
| Deleting admin | Admin allowed only to inspect/resume deletion of that wedding |

Permission rules:

- A route wedding ID is untrusted input. Every planning operation checks current membership and scopes resource queries by that wedding.
- A logged-in nonmember receives the same `404 RESOURCE_NOT_FOUND` response as a missing wedding/resource. A member with an insufficient role receives `403 FORBIDDEN`.
- Related assignees, functions, vendors, households, albums, photos, campaigns, and delivery IDs must belong to the same wedding.
- Guest operations derive wedding/household identity from the session's active link. Bodies must not contain authoritative wedding, household, user, or role fields.
- Opening another guest link replaces the browser's active guest context. A request whose `{linkId}` differs from its guest session receives `409 GUEST_CONTEXT_CHANGED` with no current-household details.
- Missing/expired guest cookies return `401 GUEST_SESSION_REQUIRED`. A revoked link or disabled/inactive wedding returns `404 GUEST_ACCESS_UNAVAILABLE`; reopening an invalid share link cannot restore access.
- Gallery capability permits only shared GALLERY photo/album operations. It cannot read RSVP, the household directory, planning data, or stream configuration.
- Deleted resources remain unavailable even when a notification or old tab retains their ID.

All APIs pass through one MongoDB-backed per-IP fixed-window rate limiter: initial 300 requests per UTC minute, shared across all routes/weddings for that IP. No endpoint-specific matrix or Vercel rate-limit feature is required. `429 API_RATE_LIMITED` includes seconds until the next window. An unavailable limiter returns `503 SERVICE_UNAVAILABLE`. These values are adjustable operational defaults. [429 semantics](https://www.rfc-editor.org/rfc/rfc6585.html#section-4)

## 4. Shared output models

These definitions specify public output fields, not direct Mongoose serialisation. IDs are strings, dates are ISO strings, absent optional display values are null, and sensitive server fields are never implicitly returned.

| DTO | Fields |
| --- | --- |
| `UserDTO` | `id`, `displayName`, `email`; no password hash/auth version |
| `WeddingSummaryDTO` | `id`, couple names, city, date, theme key, lifecycle status, `myRole` |
| `WeddingDTO` | Summary fields plus timezone, introduction, cover photo ID, guest-access flag, overall budget paise, currency, form version, creation/update times |
| `MemberDTO` | Membership ID, user ID, display name, email, role, status, joined time, version |
| `TeamInvitationDTO` | ID, recipient email, role, status, expiry, accepted time, delivery summary; no token hash/raw token |
| `FunctionDTO` | ID, name, start/end UTC times, venue, dress code, guest instructions, internal notes, stream URL, status, version, timestamps |
| `TaskDTO` | ID, title, description, function ID, assignee ID, due time, priority, status, completed time, derived overdue flag, version, timestamps |
| `VendorDTO` | ID, user-authored label/contact fields, category, Google place ID if present, function IDs, status, internal notes, version, timestamps |
| `HouseholdDTO` | ID, display/contact name, email, phone, group, status, contact/form versions, timestamps; no invitation token |
| `HouseholdListItemDTO` | HouseholdDTO plus bounded functionResponses, invited/awaiting function counts, and latest invitation-email summary; scoped batch projection, not one browser request per row |
| `RsvpDTO` | ID, function ID, invited flag, response, accompanying count, derived attendee count, responded time, version |
| `AlbumDTO` | ID, title, optional function ID, default flag, status, version |
| `PhotoDTO` | id, albumId, purpose, status, width, height, contentType, createdAt, thumbnailUrl, displayUrl, urlExpiresAt when permitted, version; no raw keys/credentials |
| `GuestContextDTO` | Link ID, scope, expiry, wedding display title/theme, capability booleans; no membership role or household directory |
| `GuestFunctionDTO` | ID, name, schedule, venue/map link, dress code, guest instructions, cancellation status, RSVP DTO; no internal notes/vendors/tasks |
| `CampaignDTO` | ID, kind, status, selected function IDs, selectedCount, excludedCount, targetCount, derived counts by delivery state, template version, version, timestamps, can-build/can-send/can-resume flags |
| `DeliveryDTO` | ID, household ID for household scope, recipient email, kind, status, attempt times, safe error/cancellation code, whether retry is allowed; no encrypted payload, tokens, or quota internals |
| `NotificationDTO` | ID, type, title/message, target type/ID, read time, creation time |
| `DeletionDTO` | Resource type/ID, lifecycle state, phase, completed flag, continuation-required flag, safe error code; no deleted record payload |

Optional derived relationships such as a task's assignee display name must be explicitly projected from the same wedding. Do not return an unrestricted populated user or function object.

`PhotoDTO` includes signed URLs only for READY media authorised for that caller. Their short expiry remains effective after API response receipt. Shared gallery responses never include COVER media; the household website can obtain its separately authorised cover through the welcome response.

## 5. Authentication APIs

| ID | Method and path | Access | Input | Success |
| --- | --- | --- | --- | --- |
| AUTH-01 | `POST /api/auth/register` | Public | `displayName`, `email`, `password` | 200 generic acknowledgement; no login cookie |
| AUTH-02 | `POST /api/auth/login` | Public | `email`, `password` | 200 `{ user: UserDTO, expiresAt }`; set planning cookie |
| AUTH-03 | `GET /api/auth/session` | Public | None | 200 `{ authenticated, user, expiresAt }` |
| AUTH-04 | `POST /api/auth/logout` | Public/session optional | Empty object | 204; revoke presented valid session and clear planning cookie |
| AUTH-05 | `POST /api/auth/forgot-password` | Public | `email` | 202 generic acknowledgement |
| AUTH-06 | `POST /api/auth/reset-password` | Public | `token`, `newPassword` | 200 acknowledgement; invalidate old sessions and clear planning cookie |

Input rules: display name 1–120 characters; valid email max 254; initial password policy 12–128 characters, with no trimming. Token inputs are bounded base64url random-secret strings generated by the service, not arbitrary URLs.

Registration deliberately returns the same acknowledgement for a newly registered or already registered valid email: `Continue by signing in. If needed, use password reset.` It does not claim a new account was created or establish a session. This avoids an account-existence response while keeping the email/password flow simple. Internally, uniqueness conflicts are handled without changing the existing account or password. Invalid input still receives validation errors; unavailable infrastructure receives 503.

Login failures use `401 INVALID_CREDENTIALS` for unknown email, wrong password, or a disabled account, with comparable handling. Session probe is the exception to protected-endpoint 401 semantics: an invalid/absent session returns `authenticated:false`, `user:null`, `expiresAt:null`, clearing invalid cookies where appropriate.

Forgot-password gives the same 202 response for existing/unknown addresses and does not expose provider status. Internal failures are logged safely; service-wide preflight outages may return a uniform 503 before looking up the account. A reset token is single-use and short-lived. Invalid/expired/consumed reset attempts return `400 RESET_LINK_INVALID` without identifying the account. A valid reset changes the password and invalidates existing sessions atomically.

No reset/invitation token is returned in the JSON response. Email remains the delivery channel. Until sending is configured, real-email actions are unavailable or explicitly limited to the configured test recipient; no fake email success is shown in planning screens.

Implemented reset navigation uses `/forgot-password` and `/reset-password#token=<opaque-token>`. The browser reads and removes the fragment; it is never sent to the server as a query/path. GET does not inspect or consume reset credentials. Reset pages are dynamic, private/no-store, no-referrer, and excluded from indexing. POST submits only `token` and `newPassword`; success clears the planning cookie and requires separate sign-in. Password comparison/confirmation is also available in the UI without changing the API body. Reloading after fragment removal requires reopening the original email link or requesting a replacement.

## 6. Weddings, settings, and team

### 6.1 Wedding endpoints

| ID | Method and path | Access | Input | Success |
| --- | --- | --- | --- | --- |
| WED-01 | `GET /api/weddings` | User | `limit`, `cursor` | List of accessible WeddingSummaryDTO |
| WED-02 | `POST /api/weddings` | User | Wedding create body; required Idempotency-Key | 201 WeddingDTO; replay 200 |
| WED-03 | `GET /api/weddings/{weddingId}` | Team | None | 200 WeddingDTO |
| WED-04 | `PATCH /api/weddings/{weddingId}` | Team | Allowed settings + expectedVersion | 200 updated WeddingDTO |
| WED-05 | `DELETE /api/weddings/{weddingId}` | Admin | Query `expectedVersion`, `confirm=true` | 202 DeletionDTO |
| WED-06 | `GET /api/weddings/{weddingId}/deletion` | Deleting admin | None | 200 DeletionDTO |
| WED-07 | `GET /api/weddings/{weddingId}/configuration` | Team | None | 200 supported themes/categories, validation limits, integration availability |

Create body: optional `couple:{partnerOneName?,partnerTwoName?}`, `city`, `weddingDate`, `timezone`, `introduction`, `themeKey`, `overallBudgetPaise`. Missing content remains a draft. Server chooses lifecycle state, creator membership, default album, and initial gallery link. Guest access starts false.

The implemented onboarding POST permits an entirely blank draft and valid historical dates; it imposes no future-date requirement. The initial supported creation theme key is `warm-ivory`; theme selection/rendering remains later work. A creation UUID is required in `Idempotency-Key`. The creator-scoped fingerprint and resulting wedding ID are retained indefinitely in `weddingCreations`, including after deletion, without storing wedding content. A matching replay returns 200 with the current safe WeddingDTO only after current session/membership/lifecycle checks; absent/deleting resources or revoked membership return 404 and are never recreated. Changed accepted input returns 409 `IDEMPOTENCY_KEY_REUSED`. First successful creation returns 201. Neither response exposes bootstrap tokens, encrypted boxes, request fingerprints or media counters. Server Component selector/detail/confirmation/settings reads use authorised services directly.

Patch fields: `couple`, `city`, `weddingDate`, `timezone`, `introduction`, `themeKey`, `coverPhotoId`, `overallBudgetPaise`, `guestAccessEnabled`. `expectedVersion` is required. Couple object changes are merged only through its known keys. Currency is fixed INR; IDs/counters/memberships/lifecycle internals cannot be patched.

The implemented settings slice supports WED-03 and WED-04 for both active Admin and Organiser members. It accepts partner names, city, date, time zone, introduction and one non-negative INR budget in integer paise. Omitted fields retain their values. Names/city/date/budget can be cleared, and introduction can be set to an empty string. Theme, cover photo and guest access editing remain outside this slice. A stale save returns `409 VERSION_CONFLICT` with the current version. Load latest details uses the authorised WED-03 read. Partner names, city, date, timezone or introduction changes advance the invitation content version. Changes only to the planning budget leave the invitation content version unchanged.

Enabling guest access validates required names and guest-site settings, then activates the draft. Disabling guest access does not delete records or automatically resend emails. A form edit increments its version; email-relevant edits also advance the appropriate content version. Timezone changes do not silently reinterpret existing UTC function instants.

Configuration reports readiness, not service credentials: e.g. `email.status:NOT_CONFIGURED`, `vendorDiscovery.status:NOT_CONFIGURED`, and allowed upload sizes/types. Do not expose global personal data or quota-counter documents.

### 6.2 Team endpoints

| ID | Method and path | Access | Input | Success |
| --- | --- | --- | --- | --- |
| TEAM-01 | `GET /api/weddings/{weddingId}/members` | Team | Common pagination | MemberDTO list |
| TEAM-02 | `DELETE /api/weddings/{weddingId}/members/{userId}` | Admin | Query expectedVersion | 204 after organiser revocation |
| TEAM-03 | `GET /api/weddings/{weddingId}/team-invitations` | Admin | Common pagination; optional status | TeamInvitationDTO list |
| TEAM-04 | `POST /api/weddings/{weddingId}/team-invitations` | Admin | `email`, `role` | 201 `{ invitation, delivery }` |
| TEAM-05 | `POST /api/weddings/{weddingId}/team-invitations/{invitationId}/replace` | Admin | `confirm:true` | 201 new invitation and delivery summary |
| TEAM-06 | `DELETE /api/weddings/{weddingId}/team-invitations/{invitationId}` | Admin | No body | 204 for pending-invite revocation |
| TEAM-07 | `POST /api/team-invitations/accept` | User | `token` | 200 `{ weddingId, membership: MemberDTO }` |

Role input for creation is restricted to `ORGANISER` or `ADMIN`; acceptance always uses the stored role. The creator/partner setup is typical, with no hard admin cap; additional admins use the same invitation endpoints. Existing active members are not reinvited. A pending invitation conflicts with a new create; use explicit replacement to revoke the old token and issue a new one. Expired pending records are resolved before creating replacements.

Team removal in the MVP targets organisers. Attempting to remove an admin through this endpoint returns `409 ADMIN_REMOVAL_NOT_SUPPORTED`; no general role-editor or ownership-transfer API is added. The data/service layer still protects the final-admin invariant and maintains an accurate transactional admin count without a two-admin cap. Organiser removal clears their assignments only in this wedding.

Invalid/expired/revoked acceptance tokens return `400 INVITATION_INVALID`. A signed-in mismatching email returns `403 INVITATION_ACCOUNT_MISMATCH` without revealing the expected email. Repeating an already accepted token as the same still-active member returns that membership; it must not reactivate a subsequently revoked member.

The email link opens `/team-invitation` with a token fragment. The page removes the fragment during hydration and keeps the token in memory through registration and separate sign-in. A successful replay requires the same still-active membership grant and an unexpired invitation. A later invitation creates a new grant and does not restore the authority of an older token. Organiser removal in this slice revokes membership; task cleanup ships with the future task module.

When email is unconfigured, creating/replacing a real email invitation fails preflight with `503 EMAIL_NOT_CONFIGURED`. If persistence succeeds but the provider fails/has an unknown outcome, return 201 with the real invitation and truthful delivery state. Replacement is explicit because the old raw credential is not recoverable. Revoking an accepted invitation does not remove its membership; use the organiser membership endpoint where supported.

## 7. Functions and tasks

### 7.1 Function endpoints

| ID | Method and path | Access | Input | Success |
| --- | --- | --- | --- | --- |
| FUN-01 | `GET /api/weddings/{weddingId}/functions` | Team | Common pagination; optional status/from/to | FunctionDTO list, chronological |
| FUN-02 | `POST /api/weddings/{weddingId}/functions` | Team | Function create body | 201 FunctionDTO |
| FUN-03 | `GET /api/weddings/{weddingId}/functions/{functionId}` | Team | None | 200 FunctionDTO |
| FUN-04 | `PATCH /api/weddings/{weddingId}/functions/{functionId}` | Team | Function patch + expectedVersion | 200 FunctionDTO |
| FUN-05 | `DELETE /api/weddings/{weddingId}/functions/{functionId}` | Team | Query expectedVersion, confirm=true | 202 DeletionDTO |

Create requires `name`, UTC `startsAt`; optional `endsAt`, `venue:{name,address,mapUrl}`, `dressCode`, `guestInstructions`, `internalNotes`, `streamUrl`. Patch allows the same fields plus `status:SCHEDULED|CANCELLED` and requires expectedVersion. Deleting state is server-owned.

Validate end not before start against the combined candidate record. URLs must be valid HTTPS links; stream configuration accepts a supported provider URL or normal external link, never arbitrary HTML. Only cancellation/schedule/venue changes trigger the agreed relevant in-app notifications. No guest email is sent automatically.

Cancellation retains saved RSVPs but removes active prompts/counts. Uncancelling does not silently reset previously saved responses; the team can send an explicit update if needed. Deletion unlinks tasks/vendors/albums and removes associated invitation/response records through controlled steps.

### 7.2 Task endpoints

| ID | Method and path | Access | Input | Success |
| --- | --- | --- | --- | --- |
| TASK-01 | `GET /api/weddings/{weddingId}/tasks` | Team | Common pagination; status, priority, functionId, assigneeId, overdue, dueFrom/dueTo | TaskDTO list |
| TASK-02 | `POST /api/weddings/{weddingId}/tasks` | Team | Task create body | 201 TaskDTO |
| TASK-03 | `GET /api/weddings/{weddingId}/tasks/{taskId}` | Team | None | 200 TaskDTO |
| TASK-04 | `PATCH /api/weddings/{weddingId}/tasks/{taskId}` | Team | Task patch + expectedVersion | 200 TaskDTO |
| TASK-05 | `DELETE /api/weddings/{weddingId}/tasks/{taskId}` | Team | Query expectedVersion | 204 |

Create requires `title`; optional `description`, `functionId`, `assigneeId`, `dueAt`, `priority`, `status`. Defaults: wedding-wide/unassigned/no deadline, MEDIUM, TODO. Patch accepts these fields, not completedAt or author IDs. Status values are TODO, IN_PROGRESS, COMPLETED. The server sets/clears completedAt and derives overdue.

New assignments require an active member/account of this wedding, regardless of roles elsewhere. Approved 29 November 2026: removing a member retains task assignment; DTOs display the assignee as inactive/removed, and unrelated edits may preserve that assignment. Reassignment uses the normal patch to a current member or null; removal is not blocked by tasks. `assigneeId=me` is a list-filter shorthand only; mutations use a validated user ID. `functionId=none` or `assigneeId=none` means null. Related notifications are written atomically with task changes.

The implemented create endpoint requires an Idempotency-Key UUID. Minimal wedding/creator-scoped request receipts are retained indefinitely, including after deletion. Same-key/same-input replay returns 200 with the existing task; changed input is 409; deleted-task replay is unavailable. Ordinary creates return 201. Task DTOs add assigneeName, assigneeInactive and functionName from authorised scoped lookups. `GET /api/weddings/{weddingId}/task-options?kind=members|functions&cursor=...` supplies bounded current-member/function choices. The list currently uses a 25-item ID cursor, with the documented task filters; no page-number totals are invented.

## 8. Saved vendors and discovery

| ID | Method and path | Access | Input | Success |
| --- | --- | --- | --- | --- |
| VEN-01 | `GET /api/weddings/{weddingId}/vendors` | Team | Common pagination; category, status, functionId, q | VendorDTO list |
| VEN-02 | `POST /api/weddings/{weddingId}/vendors` | Team | Vendor create body | 201 VendorDTO |
| VEN-03 | `GET /api/weddings/{weddingId}/vendors/{vendorId}` | Team | None | 200 VendorDTO |
| VEN-04 | `PATCH /api/weddings/{weddingId}/vendors/{vendorId}` | Team | Vendor patch + expectedVersion | 200 VendorDTO |
| VEN-05 | `DELETE /api/weddings/{weddingId}/vendors/{vendorId}` | Team | Query expectedVersion | 204 |
| VEN-06 | `GET /api/weddings/{weddingId}/vendor-search` | Team | category, q, optional location/functionId/provider cursor | Provider result list |

Vendor create requires a user-authored `displayName` and supported `category`. Optional fields: contactPerson, phone, email, websiteUrl, mapUrl, googlePlaceId, functionIds, status, internalNotes. Status defaults SHORTLISTED and supports CONTACTED, BOOKED, CANCELLED. Patch is field-allowlisted and versioned. Every function ID must belong to this wedding; duplicate array IDs are rejected or normalised consistently before fingerprinting.

The implemented manual vendor slice requires an Idempotency-Key UUID on create. Same creator/wedding/key and canonical input replays as 200; changed input is 409; deleted vendor replay is 404 and cannot resurrect it. Ordinary creation returns 201. Permanent minimal vendor receipts were approved on 29 November 2026. Manual fields are allowlisted; googlePlaceId/discovery remains a future slice. Function IDs are unique, sorted before fingerprinting and limited to 100; each must be a non-deleting same-wedding function. `functionId=none` filters Wedding-wide. Search q is at most 120 characters and is a literal case-insensitive match against business name, contact person or email. List pages use a 25-item ascending-ID cursor (order added); no overall totals or alphabetical ordering are claimed. `GET /api/weddings/{weddingId}/vendor-options?cursor=...` returns 50 authorised function choices and a continuation cursor. DTOs add function labels from wedding-scoped reads.

Vendor search uses the chosen wedding/function location, not the caller's current GPS location. `q` max 120 and explicit location text max 200; a functionId is resolved server-side against this wedding. Results project place ID, display name, address, Google Maps link, supported optional contact/rating fields, and structured attribution. Results are transient Google-sourced content, not automatically copied into permanent user-authored vendor fields.

Saving an existing place ID twice returns `409 VENDOR_ALREADY_SAVED` with the existing same-wedding vendor ID. Manual vendors may share names. No quote, cost, payment, or document endpoints exist.

Unconfigured discovery returns `503 VENDOR_DISCOVERY_NOT_CONFIGURED`; provider failure returns `503 VENDOR_DISCOVERY_UNAVAILABLE`. Manual vendor CRUD remains usable. The API does not scrape search pages or pretend demo results are live.

## 9. Households, invitations, and organiser-entered RSVPs

### 9.1 Household endpoints

| ID | Method and path | Access | Input | Success |
| --- | --- | --- | --- | --- |
| HH-01 | `GET /api/weddings/{weddingId}/households` | Team | Common pagination; q, group, functionId, response | HouseholdListItemDTO list |
| HH-02 | `POST /api/weddings/{weddingId}/households` | Team | Household create body | 201 HouseholdDTO |
| HH-03 | `GET /api/weddings/{weddingId}/households/{householdId}` | Team | None | 200 HouseholdDTO |
| HH-04 | `PATCH /api/weddings/{weddingId}/households/{householdId}` | Team | Household patch + expectedVersion | 200 HouseholdDTO |
| HH-05 | `DELETE /api/weddings/{weddingId}/households/{householdId}` | Team | Query expectedVersion, confirm=true | 202 DeletionDTO |
| HH-06 | `GET /api/weddings/{weddingId}/households/{householdId}/functions` | Team | Common pagination | RsvpDTO list, including invitation eligibility |
| HH-07 | `PUT /api/weddings/{weddingId}/households/{householdId}/functions/{functionId}` | Team | `invited`, expectedVersion or null for first creation | 201 first eligibility record, otherwise 200 RsvpDTO |
| HH-08 | `PUT /api/weddings/{weddingId}/households/{householdId}/functions/{functionId}/rsvp` | Team | RSVP input | 200 RsvpDTO |
| HH-09 | `GET /api/weddings/{weddingId}/functions/{functionId}/rsvp-summary` | Team | None | 200 per-function counts |

**Implemented manual slice — 29 November 2026:** HH-01–05 and HH-07 are connected through the common API pipeline. HH-06/08/09, guest sessions, sharing/regeneration and household email endpoints remain unimplemented. Current household DTOs expose only id, displayName, primaryContactName, email, phone, group, form version and bounded invited-function choices `{id,label,invited,version}`; no RSVP/email summaries, token, access URL or provider claims. The expanded DTOs above describe later slices.

HH-01 supports q (literal search up to 120 characters), exact group, ungrouped=true, functionId (same-wedding ID or `none`), and ID cursor; group and ungrouped cannot be combined. Pages contain 25 records ordered by creation ID and a nextCursor, plus a bounded list of deletions to continue. HH-02 requires Idempotency-Key; returns 201 on creation or 200 on identical replay. Its strict body contains required displayName/primaryContactName, optional nullable email/phone/group and unique invitedFunctionIds (up to 100, default none). Replay fingerprints canonical input and retains minimal receipts permanently after deletion, as approved by the owner. Changed input returns 409; missing/deleting replay targets return 404. The internal encrypted bootstrap link is never included in the response.

HH-04 accepts contact fields and expectedVersion only. HH-07 accepts invited and per-pair expectedVersion (null for initial invited creation), returning `{functionId,invited,version,householdVersion}` with 201/200. Household form version increments for eligibility changes too, without using it as authority to overwrite a pair. Uninvite preserves responses; reinvite resets them. The form saves contacts and then individual eligibility changes, reports partial success, and reloads after uncertain/conflicting edits.

`GET /api/weddings/{weddingId}/household-options?kind=groups|functions&cursor=...&householdId=...` provides 50 scoped choices and nextCursor. householdId is optional and verifies an active household when supplied; function choices then include the saved invitation flag/per-pair version. Group labels are free text with current-wedding suggestions. GET endpoints reject unknown query fields.

HH-05 requires expectedVersion and confirm=true and returns the shared HOUSEHOLD DeletionDTO with 200 completed or 202 pending. The existing `/deletions/preview` and `/deletions/continue` endpoints accept resourceType HOUSEHOLD. Preview reports invitation count and preserved planning records. Deletion revokes hidden links before resumable eligibility cleanup; unresolved delivery/quota evidence returns a reconciliation-required pending state. No sending occurs.

Create requires displayName and primaryContactName; optional email, phone, group, and unique invitedFunctionIds. Create the household, its initial active link, and initial eligibility records together. Creating/editing a household never sends email. A household without email is valid; email campaign selection then reports it as unsendable.

Patch supports displayName, primaryContactName, email, phone, group. Contact changes invalidate relevant unsent payload snapshots; they do not regenerate the link or update responses automatically. Invited functions are managed through HH-07, not a whole-array replacement that could overwrite responses accidentally.

The response filter requires functionId; no ambiguous wedding-wide household RSVP status is invented. Household names/emails are not unique, so possible duplicates do not cause a database conflict by themselves.

Household list enrichment returns only same-wedding eligibility/response projections and the latest INVITATION delivery summary, not arbitrary email payloads. Use a server-side batched query/aggregation for the page. Invitation email status is separate from attendance; reminders or event updates do not overwrite the latest invitation-send summary.

HH-07 is organiser-only invitation eligibility management. First creation requires expectedVersion:null and invited:true. A concurrent existing record returns 409. Uninvite sets invited:false and increments version; re-invite resets response to AWAITING, count 0, response metadata null. Guest APIs never create these records.

RSVP input is `{ response, accompanyingCount, expectedVersion }`. Editable response values are ATTENDING and NOT_ATTENDING. Organiser HH-08 additionally accepts AWAITING to explicitly reset a response; only then may response metadata be cleared. Non-attending/awaiting require accompanyingCount:0. Attending count is a safe integer from 0 through Number.MAX_SAFE_INTEGER minus one; the service also validates derived aggregates remain safely representable. The expected scale is hundreds, not extreme numeric inputs.

HH-09 counts only active households with invited eligibility for a scheduled function. Return confirmedHouseholds, confirmedAttendees, declinedHouseholds, awaitingHouseholds, and invitedHouseholds. A cancelled function returns its status with active counts zero and no active RSVP prompt; historical response listing remains planning-only.

### 9.2 Household share-link controls

| ID | Method and path | Access | Input | Success |
| --- | --- | --- | --- | --- |
| LINK-01 | `GET /api/weddings/{weddingId}/households/{householdId}/invitation-link` | Team | None | 200 link status, ID/generation, shareUrl when active |
| LINK-02 | `POST /api/weddings/{weddingId}/households/{householdId}/invitation-link/regenerate` | Team | `currentLinkId`, `confirm:true` | 201 new link metadata/shareUrl |
| LINK-03 | `DELETE /api/weddings/{weddingId}/households/{householdId}/invitation-link` | Team | Query currentLinkId | 204 |

Share URLs are explicit sensitive-output exceptions for authorised planning members. Never include them in ordinary household lists or logs. The URL uses the canonical configured app origin. Regeneration changes link identity, revokes prior sessions on subsequent access, and invalidates unsent payloads using the old token. It preserves household data and responses.

No active link returns a 200 status object with shareUrl:null; regeneration from a revoked/absent state uses currentLinkId:null. A concurrent link change returns `409 LINK_CHANGED`; clients review current state before retrying. Invitation viewing/copying does not imply sending.

## 10. Guest access, wedding experience, and RSVP

| ID | Method and path | Access | Input | Success |
| --- | --- | --- | --- | --- |
| GUEST-01 | `POST /api/guest/exchange` | Public | `token` | 200 GuestContextDTO; set guest cookie |
| GUEST-02 | `POST /api/guest/logout` | Public/session optional | Empty object | 204; clear/revoke guest session only |
| GUEST-03 | `GET /api/guest/{linkId}/context` | Gallery | None | 200 GuestContextDTO |
| GUEST-04 | `GET /api/guest/{linkId}/home` | Household | None | 200 household wedding welcome projection |
| GUEST-05 | `PUT /api/guest/{linkId}/functions/{functionId}/rsvp` | Household | Guest RSVP input | 200 RsvpDTO |
| GUEST-06 | `GET /api/guest/{linkId}/functions/{functionId}/stream` | Household | None | 200 authorised stream descriptor |
| GUEST-07 | `GET /api/guest/{linkId}/gallery` | Gallery | None | 200 shared gallery header and AlbumDTO list |

GUEST-01 validates the share token against current link/wedding state, creates a guest session, and returns a relative next path `/guest/{linkId}`. The raw share token is not returned. A link stays reusable; exchange does not consume it, respond, or email. Planning login remains separate. Share-token landing pages do not embed streams or third-party assets before exchange.

Household home returns couple names, date/city/timezone, introduction, theme, optionally authorised cover URL, invited function projections, and own responses. It does not render personalised invitation copy or expose another household's information. A shared-gallery session cannot call this endpoint.

Guest RSVP uses ATTENDING or NOT_ATTENDING, accompanyingCount, and expectedVersion. Missing response eligibility, uninvited function, another wedding, or another household always remains inaccessible. Cancellation blocks new responses with `409 FUNCTION_NOT_ACCEPTING_RESPONSES`. Return updated response/version and derived count after saving, not a new response record.

Stream descriptor: `{ functionId, provider, embedUrl, externalUrl, available }`. Only authorised invited active functions qualify. The server creates allowlisted embeds from validated provider IDs; unknown supported external links use embedUrl:null. A cancelled function does not expose an active stream through this API. External providers may impose their own access requirements.

Shared gallery header contains only permitted wedding display title/theme and shared albums. Album function tags organise photos but do not grant function schedule, stream, or invitation access. No guest account/profile creation endpoint exists.

## 11. Albums, photos, uploads, and gallery QR

### 11.1 Planning gallery endpoints

**Implemented team-only subset (30 November 2026):** MEDIA-01–11 are available through the shared pipeline, with GALLERY uploads only. Cover media, guest endpoints and MEDIA-12–15 sharing/QR remain deferred. Albums use 25-record ID pages; photo pages contain 24 READY GALLERY records ordered by creation ID descending. Album creation requires Idempotency-Key, returns 201/200 replay and retains owner-approved permanent minimal receipts. Lists support cursor; current photo filters are albumId and optional functionId (resolved through same-wedding active albums). Expanded purpose/status/common-limit filters in the roadmap remain unimplemented.

Gallery list/detail/move DTOs additionally carry `unavailableReason`: null, `MEDIA_CONFIGURATION_CHANGED`, or `MEDIA_UNAVAILABLE`. If a photo's storage configuration differs or signing is unavailable, its private URLs and expiry are null; other records on the page remain readable. No storage identity, bucket, object key or credential is exposed. Upload/completion/cleanup retain strict storage-identity enforcement. This does not migrate files between environments or verify provider health.

Current PhotoDTO exposes id, albumId, status, width/height, createdAt, version, permitted thumbnailUrl/displayUrl and urlExpiresAt. No keys, leases, uploader IDs, credential material or original metadata are included. URL fields are explicit sensitive-output exceptions, valid for about two minutes, with private/no-store API and object responses. Inputs are JPEG/PNG/WebP up to 5 MiB and 32 megapixels; animated/unsupported, mismatched or undecodable bytes are rejected. The browser uses a raw, cookie-free PUT with the returned Content-Type. The signature also binds the exact Content-Length that the browser supplies from the File body; no additional client-chosen storage headers/keys are accepted.

Upload initiation fingerprints the original normalised request plus current USER actor, including an omitted/default album as null, before resolving that default. A retry cannot renew its original five-minute grant. Upload status and completion require the originating planning user as well as current wedding membership; planning members can view/move/remove READY photos and remove unfinished uploads regardless of uploader. Completion returns 200 PhotoDTO or 202 UploadStatusDTO with Retry-After; GET status performs no processing. Request/processing uncertainty is resolved by checking/retrying that same upload, not by silently creating another ID.

`GET /api/weddings/{weddingId}/gallery-options?kind=albums|functions&cursor=...` returns 50 scoped choices, nextCursor, the default album when applicable and a storageConfigured flag (configuration only, not provider health). `GET .../gallery-recovery` returns at most 25 records needing attention with safe status/version/failure/retry metadata; the upload UUID is only returned to its originating current user. `POST .../photos/{photoId}/cleanup` with `{}` explicitly resumes READY temporary-file cleanup or previously confirmed photo deletion. It does not implicitly confirm deletion of a normal photo. Photo removal hides immediately and can return 202 while its transfer/processing permission or provider cleanup is pending.

The shared deletion preview/continue endpoints accept resourceType ALBUM and PHOTO. Album preview reports the number of records to move; continuation moves at most 100 per call before deleting the album. Photo continuation keeps cleanup evidence on storage failure and does not release quota prematurely. Default-album deletion is 409 until another album is designated. Versioned edits/moves/deletion reject stale values. Basic admission limits remain backend safeguards; no storage dashboard, provider billing cap or background maintenance is claimed.

| ID | Method and path | Access | Input | Success |
| --- | --- | --- | --- | --- |
| MEDIA-01 | `GET /api/weddings/{weddingId}/albums` | Team | Common pagination | AlbumDTO list |
| MEDIA-02 | `POST /api/weddings/{weddingId}/albums` | Team | title, optional functionId | 201 AlbumDTO |
| MEDIA-03 | `PATCH /api/weddings/{weddingId}/albums/{albumId}` | Team | title/functionId/isDefault + expectedVersion | 200 AlbumDTO |
| MEDIA-04 | `DELETE /api/weddings/{weddingId}/albums/{albumId}` | Team | Query expectedVersion, confirm=true | 202 DeletionDTO |
| MEDIA-05 | `GET /api/weddings/{weddingId}/photos` | Team | Common pagination; albumId, purpose, status | PhotoDTO list |
| MEDIA-06 | `GET /api/weddings/{weddingId}/photos/{photoId}` | Team | None | 200 PhotoDTO |
| MEDIA-07 | `PATCH /api/weddings/{weddingId}/photos/{photoId}` | Team | albumId + expectedVersion | 200 PhotoDTO |
| MEDIA-08 | `DELETE /api/weddings/{weddingId}/photos/{photoId}` | Team | Query expectedVersion, confirm=true | 202 DeletionDTO |
| MEDIA-09 | `POST /api/weddings/{weddingId}/uploads` | Team | Upload initiation input | 201 UploadDTO; matching replay 200 |
| MEDIA-10 | `GET /api/weddings/{weddingId}/uploads/{uploadId}` | Team | None | 200 UploadStatusDTO |
| MEDIA-11 | `POST /api/weddings/{weddingId}/uploads/{uploadId}/complete` | Team | Empty object | 200 ready PhotoDTO, or 202 processing state |
| MEDIA-12 | `GET /api/weddings/{weddingId}/gallery-link` | Team | None | 200 active link metadata/shareUrl, or revoked status |
| MEDIA-13 | `POST /api/weddings/{weddingId}/gallery-link/regenerate` | Team | currentLinkId or null, confirm:true | 201 replacement metadata/shareUrl |
| MEDIA-14 | `DELETE /api/weddings/{weddingId}/gallery-link` | Team | Query currentLinkId | 204 |
| MEDIA-15 | `GET /api/weddings/{weddingId}/gallery-qr` | Team | Optional format=png | 200 image/png, attachment filename |

Setting isDefault:true atomically changes the default album designation. Setting the current default to false without designating a replacement is rejected. Deleting the default album returns `409 DEFAULT_ALBUM_REQUIRED`; designate a replacement first. Other album deletion moves photos to the default album before cleanup. Deleting a function only detaches album association.

Planning photo lists default to purpose GALLERY/status READY. Staff may request processing/failure states without receiving reusable upload URLs, raw keys, or other secret internals. Changing album is allowed only for gallery photos. Removing an active cover clears the wedding cover reference as part of the controlled deletion.

The QR endpoint encodes only the current gallery URL, never a household URL or planning session. Return `409 NO_ACTIVE_GALLERY_LINK` if revoked. Response headers include `Cache-Control: private, no-store`, `Content-Type: image/png`, and an attachment filename such as `shaadisorted-gallery-qr.png`. No JSON envelope is used for image success; errors use the standard JSON error envelope. Preview and download use the same authorised route.

### 11.2 Guest media endpoints

| ID | Method and path | Access | Input | Success |
| --- | --- | --- | --- | --- |
| GMEDIA-01 | `GET /api/guest/{linkId}/photos` | Gallery | Common pagination; optional albumId | READY gallery PhotoDTO list |
| GMEDIA-02 | `GET /api/guest/{linkId}/photos/{photoId}` | Gallery | None | 200 authorised READY gallery PhotoDTO |
| GMEDIA-03 | `POST /api/guest/{linkId}/uploads` | Gallery | Guest upload initiation input | 201 UploadDTO; matching replay 200 |
| GMEDIA-04 | `GET /api/guest/{linkId}/uploads/{uploadId}` | Gallery | None | 200 permitted UploadStatusDTO |
| GMEDIA-05 | `POST /api/guest/{linkId}/uploads/{uploadId}/complete` | Gallery | Empty object | 200 ready PhotoDTO, or 202 processing state |

Guests cannot edit/delete photos or albums. Pending upload operations require the upload to originate from the same guest-link identity. The shared gallery link does not identify an individual person, so this is capability-level isolation, not a guarantee of personal uploader ownership. Random upload IDs and current-link validation remain mandatory.

### 11.3 Upload request/response contracts

Initiation input:

```json
{
  "uploadId": "5f416ab5-a94d-4865-8615-da26a6389077",
  "purpose": "GALLERY",
  "albumId": "760000000000000000000001",
  "contentType": "image/jpeg",
  "sizeBytes": 2457600
}
```

Staff may choose GALLERY or COVER. Guest input must omit purpose, which the server fixes to GALLERY; the shown purpose field is therefore for the planning endpoint only. Album is optional for gallery initiation and defaults to the wedding's active default album; COVER requires albumId:null. Allowed inputs are JPEG, PNG, WebP; initial maximum 5 MiB and 32 decoded megapixels. The server validates actual bytes during completion regardless of declared metadata.

UploadDTO:

```json
{
  "data": {
    "uploadId": "5f416ab5-a94d-4865-8615-da26a6389077",
    "photoId": "770000000000000000000001",
    "status": "PENDING",
    "upload": {
      "method": "PUT",
      "url": "https://storage.example.test/temporary-signed-upload",
      "headers": { "Content-Type": "image/jpeg" },
      "expiresAt": "2026-11-11T15:05:00Z"
    }
  },
  "meta": { "requestId": "7f08eedd-7fd6-4aa3-9042-314fed42be47" }
}
```

The storage URL above is fictional. Real signed URLs are sensitive explicit output exceptions. The browser sends raw bytes using only the returned method/headers and `credentials:omit`; it does not send app cookies, add Authorization, or upload to an arbitrary client-selected object key. CORS restricts supported app origins. [R2 signed URL guidance](https://developers.cloudflare.com/r2/api/s3/presigned-urls/)

The client generates uploadId once. Repeating initiation with that ID and the same authorised owner, purpose, album, MIME declaration, and byte count returns the same pending upload identity. A different request fingerprint returns `409 IDEMPOTENCY_KEY_REUSED`; another tenant/owner cannot recover its URL. Initiation does not extend an expired upload grant. If the grant expired and no uploaded object can be completed, start a new upload ID and leave old cleanup metadata intact. An already uploaded, retained object can still be finalised after the PUT URL expires; URL expiry alone is not proof the upload failed.

A matching initiation replay after READY returns an UploadDTO with status READY, upload:null, and the existing photo in a photo field. A nonexpired PENDING replay may issue a URL only until the original expiry. Only temporary keys are client-writable; sanitised published outputs use different server-owned keys.

Completion revalidates current access, storage state, bytes/type/dimensions, and reserves/settles quota as specified in the database design. Repeated READY completion returns the existing photo. Invalid images fail clearly and are not published. A competing live processing lease returns 202 with a status path and Retry-After. GET status does not do processing; if a lease expires after an interrupted request, the client explicitly retries completion to claim/resume it. No background processor is promised.

UploadStatusDTO exposes uploadId, photoId, state, canRetryCompletion, retryAfterSeconds, safe failureCode, and ready PhotoDTO if applicable. It never exposes another capability's upload, raw storage credentials, or unreconciled accounting records.

## 12. Email previews, campaigns, manual sending, and retries

### 12.1 Endpoints

| ID | Method and path | Access | Input | Success |
| --- | --- | --- | --- | --- |
| EMAIL-01 | `POST /api/weddings/{weddingId}/email-campaigns/preview` | Team | Campaign selection input | 200 preview and eligibility summary; no persistence/send |
| EMAIL-02 | `GET /api/weddings/{weddingId}/email-campaigns` | Team | Common pagination; optional status/kind | CampaignDTO list |
| EMAIL-03 | `POST /api/weddings/{weddingId}/email-campaigns` | Team | Campaign selection; Idempotency-Key | 201 CampaignDTO; matching replay 200 |
| EMAIL-04 | `GET /api/weddings/{weddingId}/email-campaigns/{campaignId}` | Team | None | 200 CampaignDTO |
| EMAIL-05 | `POST /api/weddings/{weddingId}/email-campaigns/{campaignId}/build-next` | Team | Empty object | 200 build progress/CampaignDTO |
| EMAIL-06 | `GET /api/weddings/{weddingId}/email-campaigns/{campaignId}/preview` | Team | Required householdId | 200 frozen persisted household preview |
| EMAIL-07 | `GET /api/weddings/{weddingId}/email-campaigns/{campaignId}/deliveries` | Team | Common pagination; optional status | Household DeliveryDTO list |
| EMAIL-08 | `POST /api/weddings/{weddingId}/email-campaigns/{campaignId}/send-next` | Team | confirm:true | 200 send-batch result, or 202 busy state |
| EMAIL-09 | `PATCH /api/weddings/{weddingId}/email-campaigns/{campaignId}` | Team | status:PAUSED or CANCELLED, expectedVersion | 200 CampaignDTO |
| EMAIL-10 | `POST /api/weddings/{weddingId}/email-campaigns/{campaignId}/deliveries/{deliveryId}/retry` | Team | confirm:true | 200 actual DeliveryDTO outcome, or safe conflict/preflight error |

Campaign selection input: `kind` INVITATION/RSVP_REMINDER/EVENT_UPDATE; explicit unique `householdIds` (1–1,000 per campaign as an initial request bound); optional `functionIds` (unique same-wedding IDs, up to 100). No arbitrary email addresses, client HTML, subject overrides, external templates, or CSV upload are accepted.

INVITATION includes relevant currently invited functions; RSVP_REMINDER includes only outstanding active invited functions; EVENT_UPDATE requires selected affected functions and targets only households invited to them. Cancelled affected functions may appear in an explicit cancellation update. Selected households without email, without relevant invitation, or with resolved reminders are reported with a reason and excluded. Invalid/foreign selected IDs receive a non-disclosing selection validation error.

### 12.2 Preview and building semantics

Preview returns kind, recipient eligibility counts, excluded household IDs/reasons for this wedding, template key/version, and a representative `{ subject, html, text, householdId }` preview. It uses the single agreed invitation design. Reminder/update variants are fixed-purpose templates, not an invitation-theme marketplace.

Preview content is an explicit sensitive-output exception: it may contain a household's access URL. Return it only to planning members with no-store headers; never log it or insert unsanitised input into HTML. Do not embed short-lived private R2 image URLs in emails, which would expire before the recipient opens them. Use static brand assets and link to the authorised guest experience instead.

EMAIL-03 persists a bounded, explicit recipient-selection snapshot and initial source versions, then returns BUILDING. It does not send. EMAIL-05 materialises up to 50 selected households per call into immutable encrypted delivery payloads, recording exclusions and progress. It is safe to repeat after an interrupted build because campaign/household identities are unique. Once all selected households are accounted for, the campaign becomes READY.

A preview is informational, not a lock. Source data can change between preview and building. Review the final persisted campaign/delivery preview before send; send-time checks reject or cancel stale intents rather than silently emailing a different payload. If source data changes during building, preserve truthful status and require review/rebuilding through a new confirmed campaign when appropriate.

Final targetCount counts materialised eligible deliveries; selectedCount and excludedCount are returned separately. Do not invent a failed email record for a household with no email. Stored selection/exclusion metadata makes building resumable without process memory.

### 12.3 Sending and recovery

EMAIL-08 explicitly processes up to five eligible PENDING/QUOTA_BLOCKED deliveries per request with bounded provider concurrency. It waits for the provider and records the actual result before responding. It may be called from READY, IN_PROGRESS, or PAUSED after explicit confirmation; the first send/resume sets IN_PROGRESS.

Response data contains campaign, attemptedCount, deliveryResults, hasPending, nextAction, and optional resumeAfter. Next actions are SEND_NEXT, BUILD_NEXT, REVIEW_FAILURES, WAIT_FOR_QUOTA, or COMPLETE. Unknown/failed delivery outcomes pause automatic browser continuation and require review. Closing the browser leaves work persisted; nothing automatically resumes later.

Only SENT/CANCELLED deliveries are fully settled for completion. A campaign with unresolved FAILED, UNKNOWN, QUOTA_BLOCKED, or live SENDING rows is not silently marked successful. Pause/cancel prevents future claims; an external request already in flight can still be accepted and must be recorded. Cancellation does not retract sent email.

EMAIL-10 retries one eligible failed/unknown delivery using its exact immutable payload and idempotency key. Respect current wedding/household/link validity and provider deduplication expiry. An unresolved UNKNOWN outside that period returns `409 EMAIL_RECONCILIATION_REQUIRED`; it is not blindly resent. Operational reconciliation or an explicitly reviewed new campaign is needed to accept possible duplication. Resend's current idempotency retention is 24 hours. [Resend documentation](https://resend.com/docs/dashboard/emails/idempotency-keys)

Intentional resends create a new campaign/key. Changing recipients, content, or links does not mutate an already attempted delivery. Campaign route responses expose only HOUSEHOLD delivery rows within this wedding; team/account operational deliveries are not accidentally included.

Email quota is application-wide across weddings and account/team mail. An unconfigured service or known quota exhaustion returns a clear preflight `503 EMAIL_NOT_CONFIGURED` or `503 EMAIL_QUOTA_EXCEEDED`, with no false SENT state. If a provider call was attempted and its failure was persisted, return 200 with the actual FAILED/UNKNOWN result; clients inspect the business outcome instead of treating every 2xx as email acceptance.

Batch busy returns 202 only when another request owns work, with Retry-After; it does not create a worker. Provider throttling uses `503 EMAIL_PROVIDER_BUSY` with retry timing when known. Do not confuse provider quota/throttling with the application's per-IP 429 limit. Manual retries remain required after daily/monthly quota becomes available.

## 13. Dashboard and in-app notifications

| ID | Method and path | Access | Input | Success |
| --- | --- | --- | --- | --- |
| VIEW-01 | `GET /api/weddings/{weddingId}/dashboard` | Team | None | 200 dashboard projection |
| NOTE-01 | `GET /api/weddings/{weddingId}/notifications` | Team/recipient | Common pagination; unread=true/false | NotificationDTO list |
| NOTE-02 | `PUT /api/weddings/{weddingId}/notifications/{notificationId}/read` | Team/recipient | read:true | 200 NotificationDTO |
| NOTE-03 | `POST /api/weddings/{weddingId}/notifications/read-all` | Team/recipient | Optional before UTC timestamp | 200 markedCount and unreadCount |

Dashboard data: wedding summary, countdown based on wedding date/timezone, upcoming active functions, total/completed/overdue task counts, bounded my-task list, per-function RSVP counts, optional overall budget, unread notification count, and relevant integration availability. No actual spend, remaining budget, travel arrangement, or activity feed appears.

Notification listing and updates always include recipient user ID plus wedding. A planning member cannot mark another member's notification read by changing its ID. Mark-read is idempotent and preserves an existing read time. Read-all cutoff cannot be in the future; if omitted, the server captures the request's current time so later notifications remain unread. Removed targets resolve to an unavailable state through a fresh permission check.

## 14. Controlled deletion and continuation

| ID | Method and path | Access | Input | Success |
| --- | --- | --- | --- | --- |
| DEL-01 | `GET /api/weddings/{weddingId}/deletions/preview` | Team; Admin for wedding | resourceType, resourceId | 200 dependency counts and effects |
| DEL-02 | `POST /api/weddings/{weddingId}/deletions/continue` | Team; deleting Admin for wedding | resourceType, resourceId | 200 completed or 202 remaining DeletionDTO |

Supported resourceType values are WEDDING, FUNCTION, HOUSEHOLD, ALBUM, PHOTO. WEDDING resourceId must equal the route wedding ID. Never accept a collection name, object key, filter, or operator from the client.

Delete entrypoints in earlier tables check expectedVersion and confirm=true, mark the resource unavailable, and return a DeletionDTO. Their query preconditions are application values, not HTTP If-Match headers. Missing preconditions are 422; a version mismatch is 409. Functions/households/albums/photos retain enough status/metadata to derive remaining work; wedding deletion uses its persisted phase/cursor.

DEL-01 is advisory/read-only: show counts/effects to support the PRD's deletion warning. Counts can change before confirmation and do not grant authority. DEL-02 advances a bounded server-chosen chunk only for an already deleting resource. It cannot initiate deletion of an arbitrary active record. Repeated calls are safe and never cross a tenant boundary.

For wedding deletion, normal endpoints deny access once DELETING. Only the current authorised admin may inspect/continue that deletion. Data/member/root cleanup is ordered so the admin can resume until final completion. On final completion, the response confirms completion before the UI returns to wedding selection; later requests may return 404 because the root/membership no longer exists.

Provider deletion failures preserve retryable cleanup metadata and a truthful incomplete state. Photo invisibility does not imply every provider object has been removed. Closing a tab may pause cleanup; no background service is promised.

## 15. Concurrency and idempotency contract

### 15.1 Versioned edits

PATCH/PUT operations for versioned business records require expectedVersion. A successful edit increments the record version once. If the client loses the response and retries the old version, it may receive 409; it must read the latest permitted state and review it. Do not automatically overwrite with a fresh version or report a new success without checking.

DELETE of versioned resources carries expectedVersion in its query. Link controls use currentLinkId as a comparable generation identity. Credential consumption, notification read state, and processing leases use their dedicated conditional transitions rather than a blanket expectedVersion field.

### 15.2 Durable replay protection

| Operation | Identity and behaviour |
| --- | --- |
| Wedding creation | Idempotency-Key scoped to creator; permanent minimal weddingCreations record/fingerprint, retained after wedding removal with no TTL |
| Campaign creation | Idempotency-Key -> creationRequestId scoped to creator/wedding; persist creation fingerprint and explicit recipient selection |
| Upload initiation | Client uploadId scoped to authorised owner/tenant; persist original request metadata/fingerprint |
| Upload completion | Stable upload identity and processing state; READY replay returns existing result |
| Eligibility creation | Unique wedding/household/function; expectedVersion:null only for first creation |
| RSVP update | Existing record and expectedVersion; no guest upsert |
| Email delivery | Stable delivery record/payload/key and provider deduplication window |
| Read notification | Idempotent set-read transition |
| Deletion continuation | Persisted deleting state and completed dependencies; no double release/deletion credit |

Canonicalise validated accepted input before hashing fingerprints, including server defaults and normalised unordered selections. The same key with different canonical input returns `409 IDEMPOTENCY_KEY_REUSED`. A replay still requires current authentication/access and does not resurrect a deleted resource or revoked membership.

Other create POSTs, including tasks, functions, vendors, and households, do not promise durable idempotency. After an ambiguous network failure, clients refresh/reconcile before retrying; they must not blindly replay a create. Duplicate name/email checks are not a substitute for a request identity.

Client/browser retries cannot guarantee exactly-once external effects. Keep uncertain outcomes explicit and follow the database's reservation/reconciliation rules.

## 16. Status and error catalogue

| HTTP | Codes and usage | Client action |
| --- | --- | --- |
| 400 | INVALID_JSON, INVALID_CURSOR, RESET_LINK_INVALID, INVITATION_INVALID | Correct/reopen request; no blind retry |
| 401 | AUTHENTICATION_REQUIRED, INVALID_CREDENTIALS, GUEST_SESSION_REQUIRED | Sign in or reopen original guest link as appropriate |
| 403 | FORBIDDEN, ORIGIN_NOT_ALLOWED, INVITATION_ACCOUNT_MISMATCH, GUEST_SCOPE_NOT_ALLOWED | Do not retry unchanged; explain permitted action |
| 404 | RESOURCE_NOT_FOUND, GUEST_ACCESS_UNAVAILABLE | Show unavailable without leaking another tenant |
| 405 | METHOD_NOT_ALLOWED; include Allow header | Correct the method |
| 409 | VERSION_CONFLICT, IDEMPOTENCY_KEY_REUSED, LINK_CHANGED, ALREADY_MEMBER, INVITATION_ALREADY_PENDING, ADMIN_REMOVAL_NOT_SUPPORTED, DEFAULT_ALBUM_REQUIRED, VENDOR_ALREADY_SAVED, FUNCTION_NOT_ACCEPTING_RESPONSES, GUEST_CONTEXT_CHANGED, EMAIL_RECONCILIATION_REQUIRED, NO_ACTIVE_GALLERY_LINK, CAMPAIGN_NOT_READY, UPLOAD_EXPIRED, SOURCE_CHANGED | Refresh/review or follow the named resolution; no blind overwrite |
| 413 | REQUEST_TOO_LARGE, PHOTO_TOO_LARGE | Reduce payload/file size |
| 415 | UNSUPPORTED_MEDIA_TYPE | Use JSON for app mutations or a supported photo format |
| 422 | VALIDATION_FAILED, INVALID_SELECTION, INVALID_IMAGE | Show field/reason details and preserve entered values |
| 429 | API_RATE_LIMITED | Wait Retry-After; preserve pending interaction |
| 503 | SERVICE_UNAVAILABLE, EMAIL_NOT_CONFIGURED, EMAIL_QUOTA_EXCEEDED, EMAIL_PROVIDER_BUSY, VENDOR_DISCOVERY_NOT_CONFIGURED, VENDOR_DISCOVERY_UNAVAILABLE, STORAGE_UNAVAILABLE, STORAGE_QUOTA_EXCEEDED | Show truthful dependency/capacity state; retry only when safe/available |
| 500 | INTERNAL_ERROR | Generic safe error plus request ID; do not expose internals |

Do not return 402 payment errors: this MVP has no payments. A storage admission quota is a configured capacity limit, not a paid-plan upsell. Specific resource errors are disclosed only after the caller's wedding/guest context has been verified.

429 example, with Retry-After:17:

```json
{
  "error": {
    "code": "API_RATE_LIMITED",
    "message": "Too many requests. Please try again shortly.",
    "requestId": "7f08eedd-7fd6-4aa3-9042-314fed42be47",
    "retryable": true,
    "details": { "retryAfterSeconds": 17 }
  }
}
```

A retryable flag means the condition may clear, not that every POST is safe to repeat. Method/operation-specific replay rules take precedence. Retry-After values use seconds, not milliseconds. [HTTP Retry-After semantics](https://www.rfc-editor.org/rfc/rfc9110.html#name-retry-after)

## 17. Representative request/response examples

Examples are fictional. Request IDs, UUIDs, ObjectIds, and the example.test domains do not refer to a deployed service. Envelope models may be abbreviated where stated; stored database-only fields are not returned.

### 17.1 Create a draft wedding

`POST /api/weddings`, with an active planning session and Idempotency-Key:9c0113a3-1cac-423a-ad19-eb20e65757ad:

```json
{
  "couple": { "partnerOneName": "Aanya", "partnerTwoName": "Arjun" },
  "city": "Jaipur",
  "weddingDate": "2027-02-14",
  "timezone": "Asia/Kolkata",
  "themeKey": "marigold",
  "overallBudgetPaise": 250000000
}
```

The response is 201 WeddingDTO with myRole ADMIN, status DRAFT, guestAccessEnabled false, and version 0. Same key/input returns the existing wedding after current access checks. The illustrative theme key must exist in the configured registry; it is not a visual-design commitment.

### 17.2 Household RSVP

`PUT /api/guest/750000000000000000000001/functions/740000000000000000000001/rsvp`:

```json
{
  "response": "ATTENDING",
  "accompanyingCount": 3,
  "expectedVersion": 0
}
```

Response:

```json
{
  "data": {
    "id": "730000000000000000000001",
    "functionId": "740000000000000000000001",
    "invited": true,
    "response": "ATTENDING",
    "accompanyingCount": 3,
    "attendeeCount": 4,
    "respondedAt": "2026-11-11T15:00:00Z",
    "version": 1
  },
  "meta": { "requestId": "7f08eedd-7fd6-4aa3-9042-314fed42be47" }
}
```

No householdId or weddingId is accepted in the guest body. The cookie/link context supplies both. Declining later requires count 0 and expectedVersion 1. Another function remains unanswered until separately updated.

### 17.3 Create a reminder campaign

`POST /api/weddings/700000000000000000000001/email-campaigns`, with a new Idempotency-Key:

```json
{
  "kind": "RSVP_REMINDER",
  "householdIds": [
    "720000000000000000000001",
    "720000000000000000000002"
  ],
  "functionIds": ["740000000000000000000001"]
}
```

This creates BUILDING state only. The client builds recipient payloads, reviews the persisted preview, then explicitly calls send-next. Resolved households are excluded/cancelled as applicable, not reminded automatically.

### 17.4 Validation failure

```json
{
  "error": {
    "code": "VALIDATION_FAILED",
    "message": "Please check the highlighted fields.",
    "requestId": "7f08eedd-7fd6-4aa3-9042-314fed42be47",
    "retryable": false,
    "fieldErrors": {
      "accompanyingCount": ["Use zero when not attending."],
      "expectedVersion": ["A current response version is required."]
    }
  }
}
```

## 18. Endpoint security and integration requirements

- The common wrapper covers every documented API, including login, guest exchange, QR generation, and retry/continuation routes.
- Validate Origin and content type before cookie-authorised mutations; secure cookies alone do not prevent CSRF.
- Rate limiting does not authorise data access or replace provider/storage quotas. Missing limiter/database access fails closed with 503.
- Never accept arbitrary MongoDB queries, file paths, R2 keys, HTML embeds, or external callback URLs from clients.
- Build share/reset/invitation URLs from configured canonical origin, not untrusted Host/forwarded-host input.
- Reject unknown mutation fields such as role in user registration, weddingId in guest RSVP, or lifecycle/counter fields in settings edits.
- Password/session/reset/team tokens, share URLs, signed upload/view URLs, email HTML, and provider errors are redacted in logs.
- Ordinary DTOs exclude raw secrets. Explicit controlled exceptions are authorised share-link/QR output, authorised email previews, and temporary R2 URLs. No endpoint exposes token hashes, ciphertext, or provider credentials.
- Set Referrer-Policy:no-referrer on token/guest pages and avoid third-party resources before link exchange.
- A provider's external video or storage request is outside app API rate counting. Access to obtain a signed URL is checked; already issued URLs remain valid until expiry.
- Disabled integrations use explicit unavailable/test states. Never claim an invitation was sent or a vendor result was live when no provider call occurred.

## 19. API verification plan

The following are requirements for later implementation tests; creating this document did not execute live endpoints.

1. Validate every route's method, body/query schema, status, envelope, cookies, and no-store behaviour.
2. Cover each access label: public, global user, Admin, Organiser, household capability, shared-gallery capability, and deleting admin.
3. Seed two weddings with overlapping users and different roles; attempt resource-ID, relation-ID, query-filter, campaign, upload, notification, and deletion cross-tenant access.
4. Verify session revocation/auth-version changes and guest-link revocation affect subsequent requests. Test stale guest tabs after another link exchange.
5. Reject forged role/user/wedding fields, cross-origin writes, unsupported methods/content types, oversized JSON, malformed IDs, and unsafe URLs.
6. Test version conflicts and retries after a response is lost. Confirm no guest RSVP upsert and no accidental duplicate create through a documented idempotency key.
7. Test invitation acceptance by matching/mismatching account, expiry, replacement, already accepted state, and revoked membership. Accept additional admins when two already exist, including concurrent acceptances and replay, and verify the admin count remains accurate. Admin removal remains unsupported.
8. Test one API rate limit across paths, tenants, and application instances; verify minute boundaries, 429 headers, delayed TTL cleanup, and limiter failure.
9. Test photo initiation replay, original-request mismatch, expiry, direct upload, MIME/size/pixel validation, duplicate completion, stale processing claims, quota settlement, and cleanup failures.
10. Test campaign building/resume, exclusions, immutable previews, source changes, small send batches, concurrent claimants, provider quota, unknown outcomes, deduplication expiry, manual retry, pause/cancel, and browser closure.
11. Confirm preview/build/GET requests never send email, GET never advances cleanup, and 202 does not assume a worker exists.
12. Confirm attendee arithmetic, pending/declined states, cancelled functions, uninvites, dashboard counts, and pagination remain consistent with stored data.
13. Confirm notifications are recipient-scoped and removed/deleted targets do not bypass access checks.
14. Verify deletion preview/confirm/continuation, provider failures, closing/resuming the page, and final root/membership removal.
15. Test configured and unconfigured Resend/Google/R2 modes using isolated data and test recipients.

## 20. Companion refinements and implementation handoff

The database/architecture companions include small supporting refinements required by these contracts:

- Durable creation fingerprints for wedding/campaign request replay checks.
- Persisted bounded recipient selections/exclusions for resumable campaign building.
- Original declared upload metadata and fingerprint for safe upload-initiation replay.
- Generic registration acknowledgement aligned with account-existence protection.
- Notification all-feed/read-feed support and the existing scoped email-delivery model.

These are technical details supporting already agreed behaviours, not additional product modules. Detailed collections/indexes remain owned by the database document, deployment settings by the architecture/deployment design, and product scope by the PRD.

This is the human-readable contract. A machine-readable OpenAPI specification, Zod DTO schemas, route skeletons, and contract tests can be derived during implementation. They have not been generated or deployed as part of this document.

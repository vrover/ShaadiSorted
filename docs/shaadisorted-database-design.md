# ShaadiSorted — Detailed Database Design

**Version:** 1.2  
**Date:** 12 November 2026  
**Database:** MongoDB Atlas  
**Application data library:** Mongoose with TypeScript  
**Companions:** [PRD v1.5](shaadisorted-prd.md), [System Design v1.3](shaadisorted-system-design.md), and [API Design v1.1](shaadisorted-api-design.md)  
**Status:** MVP specification; user/session/reset models, account-email delivery/shared usage, atomic wedding bootstrap with permanent creation records, and explicit access index setup are implemented locally. See [project status](project-status.md) for verification and remaining collections.

## 1. Purpose and boundaries

This document defines collections, fields, relationships, validation, indexes, access boundaries, important queries, consistency rules, and data cleanup for the ShaadiSorted MVP.

One deployment serves multiple independent weddings. A wedding is the tenant. A user has a global login account and a separate Admin/Organiser membership in each wedding they belong to. Guests do not have login accounts. A household invitation link grants access to that household's invited functions and responses; one separate shared gallery link/QR grants photo access for the wedding.

The design retains manual household entry, attendance plus accompanying count, one overall budget amount, photos only, manual resumable email sending, and one simple application-owned API rate limiter. It does not introduce CSV tools, documents, itemised finances, travel management, activity history, scheduled reminders, or new product roles.

Field-size bounds, expiry durations, and processing limits below are initial implementation defaults. They are not new subscription tiers or promises about production capacity.

## 2. Modelling approach

### 2.1 Database and tenancy

- One Atlas database per environment, with shared collections for all weddings in that environment.
- Every tenant-owned record has an immutable `weddingId` referring to `weddings._id`.
- `users`, `sessions`, `passwordResets`, API `rateLimits`, and application-wide `providerUsage` are global records.
- `emailDeliveries` supports explicit scopes for household, team-invitation, and account emails. Wedding fields are mandatory for household/team scopes and absent for account scope.
- Global records never grant access to an arbitrary wedding. A valid session identifies a user; a membership authorises that user for a requested wedding.
- No collection or database is created dynamically for each wedding.

Shared collections with a tenant field are a supported Atlas approach; access isolation must be enforced by the application. [MongoDB tenancy guidance](https://www.mongodb.com/docs/atlas/build-multi-tenant-arch/)

### 2.2 Embedding and references

Embed bounded value objects: couple details, venue/address, upload object metadata, encrypted-token envelopes, processing leases, and immutable email source metadata.

Reference independently changing or growing records: memberships, functions, tasks, households, responses, photos, deliveries, and notifications. Never put the complete guest list, gallery, task list, or notification history into one wedding document.

One `householdFunctions` document represents both invitation eligibility and the current RSVP for one household/function pair. This avoids independently updating an invitation record and a separate response record.

Vendor `functionIds` is a small bounded array. An initial maximum of 100 unique function references per vendor is an operational validation bound, not a requirement for a wedding to have 100 functions.

### 2.3 Data types and common conventions

| Convention | Definition |
| --- | --- |
| IDs | BSON ObjectId unless explicitly stated otherwise; API representation is a string |
| Normal timestamps | BSON Date in UTC |
| Wedding date | Date-only string `YYYY-MM-DD`, avoiding timezone shifts for a calendar date |
| Function schedule | UTC `startsAt`/`endsAt`; display using the wedding's IANA timezone |
| Money | Safe non-negative integer paise; currency `INR`; `null` means not entered |
| Counts/bytes/versions | Safe non-negative integers; no floating-point fractions |
| Optional values | Use `null` consistently, except conditionally forbidden scope fields, which are omitted |
| Enums | Uppercase persisted values; map to friendly labels in the interface |
| Text | Trim outer whitespace; preserve Unicode names and internal text |
| Email | Store entered email and a trimmed lowercase normalised value; do not strip dots or `+` suffixes |
| Tokens | Random opaque secrets; store SHA-256 hashes for lookup, never raw tokens in ordinary fields |
| Record timestamps | `createdAt`, `updatedAt` on ordinary records |
| Concurrency | Integer `version`, starting at 0, for mutable business records |
| Migration version | `schemaVersion: 1` on ordinary business/security records; counters use their explicit schema |

Common string limits: names/titles 120–200 characters as specified; email 254; phone 32; short labels 80; free-text notes/instructions 4,000; HTTPS URLs 2,048. Reject oversized inputs before persistence. Names need not be unique.

Set Mongoose collection names explicitly to match this document. Use strict schemas, timestamps, explicit projections, and server-owned immutable tenant fields. Do not persist arbitrary `Mixed` request objects. A Mongoose `ref` is a relationship hint, not a foreign-key or authorisation constraint.

## 3. Collection inventory and relationships

| Group | Collections |
| --- | --- |
| Identity | `users`, `sessions`, `passwordResets` |
| Tenant and team | `weddings`, `memberships`, `teamInvitations` |
| Planning | `functions`, `tasks`, `vendors` |
| Guests | `households`, `householdFunctions`, `guestLinks`, `guestSessions` |
| Media | `albums`, `photos` |
| Messaging | `emailCampaigns`, `emailDeliveries`, `notifications` |
| Infrastructure | `rateLimits`, `providerUsage` |

These are 20 logical collections. Infrastructure/security collections support the product; they are not separate user-facing modules.

```mermaid
erDiagram
    USERS ||--o{ MEMBERSHIPS : has
    WEDDINGS ||--|{ MEMBERSHIPS : authorises
    USERS ||--o{ SESSIONS : authenticates
    WEDDINGS ||--o{ TEAM_INVITATIONS : invites
    WEDDINGS ||--o{ FUNCTIONS : contains
    WEDDINGS ||--o{ TASKS : contains
    WEDDINGS ||--o{ VENDORS : contains
    WEDDINGS ||--o{ HOUSEHOLDS : invites
    HOUSEHOLDS ||--o{ HOUSEHOLD_FUNCTIONS : responds
    FUNCTIONS ||--o{ HOUSEHOLD_FUNCTIONS : includes
    WEDDINGS ||--o{ GUEST_LINKS : scopes
    HOUSEHOLDS o|--o{ GUEST_LINKS : identifies
    GUEST_LINKS ||--o{ GUEST_SESSIONS : grants
    WEDDINGS ||--o{ ALBUMS : groups
    ALBUMS o|--o{ PHOTOS : contains
    WEDDINGS ||--o{ EMAIL_CAMPAIGNS : sends
    EMAIL_CAMPAIGNS o|--o{ EMAIL_DELIVERIES : tracks
    WEDDINGS ||--o{ NOTIFICATIONS : owns
    USERS ||--o{ NOTIFICATIONS : receives
```

The diagram shows conceptual relationships. MongoDB does not enforce their referential integrity automatically. Account email deliveries have no wedding/campaign relationship. Cover photos may have no album. The wedding document owns itself and therefore does not contain a duplicate `weddingId`.

## 4. Collection specifications

Unless noted otherwise, each collection includes `_id`, `createdAt`, `updatedAt`, and `schemaVersion`. Field tables list additional fields. Sensitive fields are server-only and excluded from ordinary selections/DTOs.

### 4.1 `users`

**Scope:** Global. One record per login account; no global wedding role.

| Field | Type | Requirement/default |
| --- | --- | --- |
| `email` | String | Required; validated address, max 254 |
| `emailNormalized` | String | Required; server-derived from email; unique |
| `displayName` | String | Required, 1–120 characters |
| `passwordHash` | String | Required Argon2id encoded hash; server-only, excluded by default |
| `status` | Enum | `ACTIVE` or `DISABLED`; default `ACTIVE` |
| `authVersion` | Integer | Default 0; increment on password reset or global session invalidation |
| `passwordChangedAt` | Date/null | Set on password creation/change |

Do not store plaintext passwords or access roles here. Email changes are outside MVP account settings; no automatic remapping of memberships/invitations by a submitted email. Handle duplicate normalised email internally as a controlled uniqueness conflict; the public registration API returns the same generic acknowledgement for new/existing emails without changing an existing account or password.

### 4.2 `sessions`

**Scope:** Global planning-user login sessions. No wedding role is copied into the record.

| Field | Type | Requirement/default |
| --- | --- | --- |
| `userId` | ObjectId | Required user reference |
| `tokenHash` | String | Required unique 64-character SHA-256 hex value |
| `userAuthVersion` | Integer | Required snapshot of `users.authVersion` at issuance |
| `expiresAt` | Date | Required; initial lifetime seven days |
| `revokedAt` | Date/null | Default null |

A session is valid only if not revoked, not expired, its user is active, and its version matches the user's current `authVersion`. TTL removes expired records later; it is not the authentication check.

Store only the token hash. The raw token exists in the secure cookie, not a recoverable database field. Logout sets `revokedAt`; password reset changes `authVersion`, immediately invalidating all old sessions on subsequent requests without requiring an unbounded session update.

### 4.3 `passwordResets`

**Scope:** Global, short-lived, single-use credentials.

| Field | Type | Requirement/default |
| --- | --- | --- |
| `userId` | ObjectId | Required |
| `tokenHash` | String | Required unique hash |
| `status` | Enum | `PENDING`, `CONSUMED`, `REVOKED`; default `PENDING` |
| `userAuthVersion` | Integer | Required issuance-time user auth version; a later auth-version change invalidates the link |
| `expiresAt` | Date | Required; initial lifetime 30 minutes |
| `consumedAt` | Date/null | Default null |

A new reset request revokes previous pending reset records for the user in a short transaction before issuing a new one. A partial unique pending-token index serialises concurrent issuance; retry the transaction after a conflicting issuance rather than leaving two pending credentials. Consuming a reset conditionally changes `PENDING` to `CONSUMED`, sets a new password hash, and increments user `authVersion` in one transaction. Concurrent attempts cannot both consume it. Expired records may remain physically present until TTL cleanup but never authorise a reset.

### 4.4 `weddings`

**Scope:** Tenant root.

| Field | Type | Requirement/default |
| --- | --- | --- |
| `couple` | Object | `partnerOneName`, `partnerTwoName`; strings max 120, draft may be incomplete |
| `city` | String/null | Max 120 |
| `weddingDate` | String/null | Valid calendar date `YYYY-MM-DD` |
| `timezone` | String | Valid IANA timezone; default `Asia/Kolkata` |
| `introduction` | String | Default empty, max 4,000 |
| `coverPhotoId` | ObjectId/null | Same-wedding `photos` record with purpose `COVER` and ready status |
| `themeKey` | String | Required key from the supported theme registry |
| `status` | Enum | `DRAFT`, `ACTIVE`, `DELETING`; default `DRAFT` |
| `guestAccessEnabled` | Boolean | Default false |
| `overallBudgetPaise` | Integer/null | Non-negative safe integer, default null |
| `currency` | Enum | Fixed `INR` |
| `createdBy` | ObjectId | Required user; immutable |
| `creationRequestId` | String | Required UUID; immutable request-deduplication key |
| `creationFingerprint` | String | Required immutable SHA-256 of canonical accepted creation input; detects mismatched key reuse |
| `adminCount` | Integer | Initial 1; positive safe integer in active/draft wedding; serialised with membership changes; no hard product cap |
| `invitationContentVersion` | Integer | Initial 0; increment when email-relevant wedding content changes |
| `mediaUsage` | Object | `reservedBytes`, `storedBytes`, `limitBytes`, all safe integers |
| `deletion` | Object/null | `requestedAt`, `requestedBy`, `phase`, `cursor`, `lastErrorCode`; operational progress only |
| `version` | Integer | Initial 0; compare/increment for form edits |

Publishing validates required couple/site content before enabling guest access. Disabling guest access does not delete data. A `DRAFT` or `DELETING` wedding never grants guest access even if an inconsistent flag is accidentally true.

`adminCount` and media counters are controlled technical summaries with transactional reconciliation rules, not arbitrary editable settings. No itemised budget, paid amount, or balance exists.

### 4.4a `weddingCreations` and onboarding defaults

Wedding onboarding also stores a minimal global `weddingCreations` record scoped to its creator. On 13 November 2026 the owner approved permanent retention, including after wedding hard deletion. Fields are `_id`, `createdBy`, `requestId` (UUID), `fingerprint` (SHA-256 of canonical accepted input), `weddingId`, timestamps and `schemaVersion`. No names, city, original request body, token, or response snapshot are retained there. The unique `{ createdBy:1, requestId:1 }` index has no TTL; runtime setup verification rejects TTL indexes on this collection. New wedding creation inserts this record in the same transaction as all four bootstrap records. A retained record pointing to a missing/deleting wedding, or one for which current membership is absent/revoked, returns unavailable; it never creates a replacement. Same-key/different-input returns 409 even after resource removal. Later deletion must preserve these records.

Initial onboarding stores `warm-ivory` as its theme key, without implementing guest-theme rendering. All names/city/date may be empty; canonical names/city/date are null, time zone defaults to `Asia/Kolkata`, budget is null and introduction is empty. The initial media limit comes from `WEDDING_MEDIA_LIMIT_BYTES` (default 1 GiB); this does not enable storage. The encrypted gallery token uses AES-256-GCM, a fresh 12-byte nonce and associated data `guest-link:GALLERY:<linkId>:<weddingId>:1`, with the configured key version. No token or gallery URL is exposed by creation.

### 4.5 `memberships`

**Scope:** Wedding-owned. One persistent membership per user/wedding pair.

| Field | Type | Requirement/default |
| --- | --- | --- |
| `weddingId` | ObjectId | Required, immutable |
| `userId` | ObjectId | Required, immutable |
| `role` | Enum | `ADMIN` or `ORGANISER` |
| `status` | Enum | `ACTIVE` or `REVOKED`; default `ACTIVE` |
| `joinedAt` | Date | Required; initial activation time |
| `revokedAt` | Date/null | Default null |
| `invitedBy` | ObjectId/null | Null for creator; otherwise same-wedding inviting admin |
| `version` | Integer | Initial 0 |

Use the same record on re-invitation/reactivation; the unique user/wedding pair persists. Removing a member revokes access rather than deleting their user. Task assignments are cleared for that wedding, so reactivation does not silently restore old responsibilities.

Membership and admin-count changes share a transaction that writes the wedding root, serialising concurrent admin changes. Admin invitation acceptance increments the count exactly once when activating an admin membership, with no two-admin slot check. Two admins is the usual creator/partner setup, not a hard cap; never trust a caller-supplied role.

### 4.6 `teamInvitations`

**Scope:** Wedding-owned, delivered to a specific email address.

| Field | Type | Requirement/default |
| --- | --- | --- |
| `weddingId` | ObjectId | Required |
| `email`, `emailNormalized` | Strings | Validated recipient and server-normalised value |
| `role` | Enum | `ADMIN` or `ORGANISER` |
| `tokenHash` | String | Required unique hash; no recoverable token field |
| `invitedBy` | ObjectId | Current same-wedding admin at creation |
| `status` | Enum | `PENDING`, `ACCEPTED`, `REVOKED`, `EXPIRED` |
| `expiresAt` | Date | Required; initial lifetime seven days |
| `acceptedAt`, `acceptedBy` | Date/ObjectId or null | Set together on acceptance |
| `acceptedMembershipVersion` | Integer/null | Membership version created by this acceptance. Replay only while the same grant remains active |

Only one `PENDING` invitation may exist per wedding/email. Before issuing a replacement, explicitly mark an elapsed pending invite `EXPIRED` or revoke a valid pending invite. A partial unique index cannot automatically exclude records by the moving current time.

Acceptance requires a matching signed-in normalised email and an unexpired token. In one transaction: consume the invitation, create/reactivate membership, update wedding admin count if relevant. Accepted/revoked records are retained until controlled cleanup or wedding deletion; no expiry TTL deletes operational invitation state.

### 4.7 `functions`

**Scope:** Wedding-owned event/function records.

| Field | Type | Requirement/default |
| --- | --- | --- |
| `weddingId` | ObjectId | Required |
| `name` | String | Required, 1–120; custom names supported |
| `startsAt` | Date | Required when creating a scheduled function |
| `endsAt` | Date/null | If set, must be at/after start |
| `venue` | Object | Optional `name` 200, `address` 1,000, `mapUrl` 2,048 |
| `dressCode` | String/null | Max 200 |
| `guestInstructions` | String | Default empty, max 4,000 |
| `internalNotes` | String | Default empty, max 4,000; planning-only |
| `streamUrl` | String/null | Validated HTTPS URL; no arbitrary embed HTML |
| `status` | Enum | `SCHEDULED`, `CANCELLED`, `DELETING`; initial `SCHEDULED` |
| `createdBy`, `updatedBy` | ObjectId | Planning user identifiers |
| `version` | Integer | Initial 0 |

Schedules are instants, with the timezone stored on the wedding. Validate local-time input against that timezone before converting to UTC. Internal notes never appear in guest DTOs.

Cancellation retains the function and response records, but excludes it from active prompts/counts. Deletion first sets `DELETING`, then removes its response records and detaches related records through the lifecycle procedure.

### 4.8 `tasks`

**Scope:** Wedding-owned.

| Field | Type | Requirement/default |
| --- | --- | --- |
| `weddingId` | ObjectId | Required |
| `title` | String | Required, 1–200 |
| `description` | String | Default empty, max 4,000 |
| `functionId` | ObjectId/null | Null means wedding-wide |
| `assigneeId` | ObjectId/null | New assignments require active same-wedding membership; retain the reference after removal and derive inactive/removed presentation from current membership/account state (approved 29 November 2026) |
| `dueAt` | Date/null | Optional due instant |
| `priority` | Enum | `LOW`, `MEDIUM`, `HIGH`; default `MEDIUM` |
| `status` | Enum | `TODO`, `IN_PROGRESS`, `COMPLETED`; default `TODO` |
| `completedAt` | Date/null | Set on completion; clear if reopened |
| `createdBy`, `updatedBy` | ObjectId | Planning user identifiers |
| `version` | Integer | Initial 0 |

Overdue is derived from `dueAt < now` and status not completed; do not store a stale `isOverdue` flag. A task is never assigned to a household or guest session. Function removal unlinks the task rather than deleting it.

The approved removal policy retains task assignees and does not block membership removal or add a separate reassignment flag. Unrelated edits may preserve the existing inactive assignee; changing assignment requires a current member or null. Task projections include a safe display name and derived inactive flag after a wedding-scoped membership lookup.

Task creation uses `taskCreations`: wedding ID, creator ID, request UUID, canonical input fingerprint, task ID and creation timestamp. A unique wedding/creator/request index has no TTL. Create task/receipt/required notification atomically. Retain minimal receipts after task deletion; replay checks current access and cannot recreate a missing task. This policy was explicitly approved on 29 November 2026.

### 4.9 `vendors`

**Scope:** Wedding-owned, with user-authored details distinct from Google source data.

| Field | Type | Requirement/default |
| --- | --- | --- |
| `weddingId` | ObjectId | Required |
| `displayName` | String | Required, 1–200; user-entered business label |
| `category` | String | Required: `VENUE`, `CATERING`, `PHOTOGRAPHY`, `VIDEOGRAPHY`, `MAKEUP`, `MEHENDI`, `DECORATION`, `ENTERTAINMENT`, or `OTHER` |
| `contactPerson` | String/null | User-entered, max 120 |
| `phone`, `email`, `websiteUrl` | Strings/null | User-entered contact fields; bounded/validated |
| `mapUrl` | String/null | User-entered map link or permitted reference |
| `googlePlaceId` | String | Optional non-empty source ID; omit when not used |
| `functionIds` | ObjectId array | Default empty; unique same-wedding IDs, maximum 100, canonical ID ordering |
| `status` | Enum | `SHORTLISTED`, `CONTACTED`, `BOOKED`, `CANCELLED` |
| `internalNotes` | String | Default empty, max 4,000 |
| `createdBy`, `updatedBy`, `version` | IDs/integer | Standard business-record fields |

Only the place ID and user-authored planning information are durable by default. Google-origin display content must follow the integration's permitted retention/display rules; do not copy returned contact data into permanent user-authored fields automatically. A discovered result can be saved as a place-ID reference, with a label independently entered/confirmed from the user's own information.

Vendor creation uses `vendorCreations`: wedding ID, creator ID, request UUID, canonical-input fingerprint, vendor ID and timestamp. The wedding/creator/request unique index has no TTL. Write the vendor and receipt atomically; retain minimal receipts after vendor deletion, and recheck current access on replay. No contact data or private notes are retained in receipts. Approved by the owner on 29 November 2026.

Manual vendors may share a name. Source IDs, when present, are unique within a wedding, not across all weddings. No price, payment, agreement, or attachment fields exist.

### 4.10 `households`

**Scope:** Wedding-owned guest groups, not user accounts.

| Field | Type | Requirement/default |
| --- | --- | --- |
| `weddingId` | ObjectId | Required |
| `displayName` | String | Required, 1–120 |
| `displayNameNormalized` | String | Server-derived search/sort value |
| `primaryContactName` | String | Required, 1–120 |
| `email`, `emailNormalized` | Strings/null | Optional; both null or both valid |
| `phone` | String/null | Max 32 |
| `group` | String/null | Max 80; simple family/friend label |
| `status` | Enum | `ACTIVE`, `DELETING`; default `ACTIVE` |
| `contactVersion` | Integer | Initial 0; increment on contact/email changes |
| `createdBy`, `updatedBy`, `version` | IDs/integer | Standard fields |

Email is required only to send an email invitation. A household can receive a copied link and have responses entered manually without an email. Do not require unique household names/emails; two records might legitimately share a family contact. Potential duplicates may be presented as a warning, not an enforced email uniqueness rule.

Do not store individual attendees, dietary preferences, or an assumed household size. Actual counts are per function in the response records. Manual household management only; no CSV staging collection.

### 4.11 `householdFunctions`

**Implemented manual slice (29 November 2026):** `householdCreations` permanently retains only `_id`, weddingId, createdBy, requestId, fingerprint, householdId and createdAt, with a unique wedding/creator/request index and no TTL. This is owner-approved replay metadata; deletion never resurrects the household. Household creation atomically creates its internal encrypted link and initial eligibility records. There is no sharing or guest endpoint in this slice.

Runtime indexes cover household wedding/status/ID and group pagination; unique household/function pairs; invited pairs by household/function; creation receipts; and one active HOUSEHOLD link per wedding/household. Existing global guest-token hash uniqueness remains required by bootstrap. Pages contain 25 households; function/group choices contain 50. A household can currently have up to 100 explicit invited functions. Eligibility writes and function-deletion cleanup also increment the household form version, while eligibility still has its own independent expectedVersion. Contact-only patches preserve response records. Uninvite retains response history; reinvite resets it. Deletion marks DELETING, revokes links and removes encrypted credentials immediately, then cleans at most 100 eligibility records per continuation before removing the household. Revoked hash records and minimal creation receipts remain; unrelated planning records remain intact. Sending/unknown deliveries or unsettled quota reservations block final cleanup for reconciliation.

**Scope:** Wedding-owned invitation eligibility and current RSVP.

| Field | Type | Requirement/default |
| --- | --- | --- |
| `weddingId` | ObjectId | Required |
| `householdId` | ObjectId | Required same-wedding household |
| `functionId` | ObjectId | Required same-wedding function |
| `invited` | Boolean | Default true |
| `response` | Enum | `AWAITING`, `ATTENDING`, `NOT_ATTENDING`; default `AWAITING` |
| `accompanyingCount` | Integer | Default 0; non-negative; zero unless attending |
| `respondedAt` | Date/null | Null for awaiting, otherwise required |
| `respondedBy` | Object/null | `{ kind: USER, userId }` or `{ kind: GUEST_LINK, guestLinkId }` |
| `version` | Integer | Initial 0; required compare-and-increment on updates |

Unique `(weddingId, householdId, functionId)` means one current response per invited pair. `invited:false` removes eligibility and active counts without losing identity during a simple uninvite. Re-inviting resets response to `AWAITING`, count to 0, and response metadata to null; it does not assume an old acceptance still applies.

Attendance is derived: attending = `1 + accompanyingCount`; not attending/awaiting = 0. Never persist a separate editable total. A guest update only targets an existing eligible record; it cannot create an invitation. Declining resets the count to 0. The responder's household representative is included in the `1`; every other attending family member is in the accompanying count.

Actor metadata identifies a planning user or an access link, not a verified individual guest. A shared gallery link cannot be the actor for an RSVP.

### 4.12 `guestLinks`

**Scope:** Wedding-owned long-lived capabilities.

| Field | Type | Requirement/default |
| --- | --- | --- |
| `weddingId` | ObjectId | Required |
| `scope` | Enum | `HOUSEHOLD` or `GALLERY` |
| `householdId` | ObjectId | Required for household scope; omitted for gallery scope |
| `tokenHash` | String | Required unique token hash |
| `tokenEncrypted` | EncryptedBox | Required for active links; server-only recoverable copy |
| `status` | Enum | `ACTIVE` or `REVOKED` |
| `generation` | Integer | Starts at 1 for a link series |
| `replacesLinkId` | ObjectId/null | Previous link on regeneration |
| `revokedAt` | Date/null | Set on revocation |
| `createdBy` | ObjectId | Authorised planning user |

One active household link per wedding/household; one active gallery link per wedding. Regeneration revokes the old record and creates a new token/record in one transaction. The new record gets a new ID, avoiding stale guest-context reuse. Historical revoked records are not TTL-deleted while deliveries/sessions may reference them.

`EncryptedBox` is `{ keyVersion, iv, ciphertext, authTag }` for an authenticated encryption API. Include purpose, record ID, wedding ID, and generation as authenticated associated data. Encryption keys stay outside MongoDB. Hash lookup validates access; decryption supports later copy/resend/QR actions by planning members. The token is never a plain database string.

### 4.13 `guestSessions`

**Scope:** Wedding-owned short-lived sessions derived from a guest link.

| Field | Type | Requirement/default |
| --- | --- | --- |
| `weddingId` | ObjectId | Required |
| `guestLinkId` | ObjectId | Required |
| `scope` | Enum | Snapshot `HOUSEHOLD` or `GALLERY` |
| `householdId` | ObjectId | Household scope only; omitted for gallery scope |
| `tokenHash` | String | Required unique hash; raw token only in cookie |
| `expiresAt` | Date | Required; initial lifetime 24 hours |
| `revokedAt` | Date/null | Default null |

The snapshot is convenience, not independent authority. Every request validates the current link, scope, tenant, wedding guest-access state, and household if applicable. Link revocation therefore invalidates derived sessions even if their own TTL has not expired. Guest and planning cookies are separate.

### 4.14 `albums`

**Scope:** Wedding-owned shared gallery organisation.

| Field | Type | Requirement/default |
| --- | --- | --- |
| `weddingId` | ObjectId | Required |
| `title` | String | Required, 1–120 |
| `functionId` | ObjectId/null | Optional same-wedding function association |
| `isDefault` | Boolean | Default false; one active default album per wedding |
| `status` | Enum | `ACTIVE`, `DELETING` |
| `createdBy`, `version` | ID/integer | Standard fields |

Create an initial General album with the wedding. Allow basic custom/function albums. Album titles are not access-control boundaries. Removing a function detaches its album's function reference; it does not silently delete wedding photos. Album deletion moves gallery photos to the default album in controlled chunks before removing the album. Block deletion of the default album unless another album is first designated atomically.

### 4.15 `photos`

**Implemented team-gallery slice (30 November 2026):** photo records use the USER uploader discriminator, schemaVersion 1, stable upload UUID/request fingerprint, storage-identity hash, private pendingKey/displayKey/thumbKey fields, and an `attempts` array of fenced processing attempts. Attempt output keys include a fresh claim UUID under the photo prefix. Persist their keys before writing objects; stale processors cannot overwrite another attempt's published outputs. Processing/cleanup leases last 120 seconds; there are at most three output attempts. No image bytes, original filenames or EXIF are stored in MongoDB.

The initial conservative reservation is 20 MiB: up to 5 MiB of input plus three output-attempt allowances of up to 5 MiB each. READY settlement counts the pending input, actual published bytes and conservative allowances for any uncertain prior attempts. The global `providerUsage` record `_id:r2:media` and wedding mediaUsage move reserved/stored bytes together in short transactions; quota changes are conditional and cannot release bytes twice. Default admission bounds are 2 GiB per deployment/database and 1 GiB per wedding (also respecting the wedding's stored limit). The two deployment budgets are not an account-wide R2 meter or a billing guarantee.

Cleanup never removes a pending object until its five-minute PUT permission expires. READY temporary-file cleanup and confirmed DELETING photo cleanup are explicitly resumed; failed provider removal retains keys/accounting. Completed photo deletion leaves a DELETED operational tombstone containing replay/cleanup identity and original request metadata, with no image data or viewing URL. No TTL removes upload metadata or unfinished cleanup. A storage-identity mismatch fails closed instead of signing/deleting keys in a different configured bucket. Previously issued private view URLs can last until their short expiry.

Albums now have permanent `albumCreations` receipts with only `_id`, weddingId, createdBy, requestId, fingerprint, albumId and createdAt (owner-approved), unique by wedding/creator/request and without TTL. Setting a new default updates the old/new album flags atomically. Non-default album deletion marks DELETING and moves up to 100 photo records to the current default per continuation, preserving photos and pending-upload identities. Function deletion only detaches album.functionId and increments its version. Explicit setup adds album pagination, permanent receipt, unique wedding/upload and bounded gallery/album photo indexes; runtime only verifies them.

**Scope:** Wedding-owned media and upload processing metadata. R2 holds the files.

| Field | Type | Requirement/default |
| --- | --- | --- |
| `weddingId` | ObjectId | Required |
| `purpose` | Enum | `GALLERY` or `COVER` |
| `albumId` | ObjectId/null | Required for gallery; null for cover |
| `uploadId` | String | Required unique UUID; stable completion identity |
| `uploadedBy` | Object | User ID or guest-link ID with a discriminator |
| `status` | Enum | `PENDING`, `PROCESSING`, `READY`, `FAILED`, `DELETING`, `CLEANUP_REQUIRED` |
| `requestedBytes` | Integer | Claimed size validated at initiation; not trusted as actual size |
| `requestedContentType` | Enum | Original JPEG/PNG/WebP MIME declaration; not trusted as decoded content |
| `requestFingerprint` | String | Immutable hash of canonical initiation owner/purpose/album/type/size; compare on upload-ID replay |
| `objects` | Object | Pending/display/thumbnail entries, each server-generated key and known actual byte count; absent entries null |
| `width`, `height` | Integer/null | Validated decoded dimensions |
| `contentType` | String/null | Validated published format |
| `uploadExpiresAt` | Date | Expiry of pending upload permission |
| `lease` | Object/null | Processing `owner`, `expiresAt`; bounded claim |
| `usageState` | Enum | `RESERVED`, `COMMITTED`, `RELEASED` |
| `reservedBytes` | Integer | Admission reservation for temporary plus output allowance |
| `accountedBytes` | Integer | Actual charged stored bytes after settlement |
| `failureCode` | String/null | Safe bounded error code, no credentials |
| `version` | Integer | Initial 0; processing/accounting compare-and-set |

Only `READY` gallery photos are listed. `PENDING`/`PROCESSING` are automatic validation states, not organiser approvals. A guest cannot choose object keys or claim `COVER` uploads. Changing an album requires same-wedding validation.

Store all still-existing object keys until deletion succeeds, including an undeleted temporary original. Never TTL-delete a photo record that is needed to find or account for provider objects. Remove public visibility first, then perform restartable object cleanup. Expiry on an upload permission does not imply its object was removed.

### 4.16 `emailCampaigns`

**Scope:** Wedding-owned, manually initiated household email batches.

| Field | Type | Requirement/default |
| --- | --- | --- |
| `weddingId` | ObjectId | Required |
| `kind` | Enum | `INVITATION`, `RSVP_REMINDER`, `EVENT_UPDATE` |
| `createdBy` | ObjectId | Current planning member |
| `creationRequestId` | String | Required UUID for create-request deduplication |
| `creationFingerprint` | String | Required immutable hash of canonical kind/recipient/function selection |
| `status` | Enum | `BUILDING`, `READY`, `IN_PROGRESS`, `PAUSED`, `COMPLETED`, `CANCELLED` |
| `templateKey`, `templateVersion` | String/integer | Fixed invitation template or appropriate reminder/update template |
| `functionIds` | ObjectId array | Selected affected functions, unique and same-wedding |
| `recipientHouseholdIds` | ObjectId array | Immutable explicit selection, unique/same-wedding; initially bounded to 1,000 per campaign |
| `exclusions` | Object array | Server-owned household ID/reason entries for unsendable or no-longer-eligible selections; bounded by selection size |
| `targetCount` | Integer | Confirmed recipient target count after build |
| `sourceWeddingContentVersion` | Integer | Snapshot of email-relevant wedding content version |
| `buildCursor` | String/null | Restartable recipient materialisation progress |
| `version` | Integer | Initial 0 |

Create delivery rows in bounded chunks from the persisted selection, recording exclusions and advancing the build cursor with conditional campaign updates. `BUILDING` campaigns cannot send. A unique campaign/household constraint makes materialisation restartable. Enter `READY` only when recipients and immutable delivery payloads are complete. Campaign progress is derived from delivery statuses, not independently incremented success counters. A selected household lacking email has an exclusion entry, not an invalid delivery with a missing recipient.

Creating a campaign does not email anyone. The browser explicitly requests small send batches; unfinished work persists for manual resume. No scheduler/worker is implied by these records.

### 4.17 `emailDeliveries`

**Scope:** Explicitly discriminated household, team, or account send records.

| Field | Type | Requirement/default |
| --- | --- | --- |
| `scope` | Enum | `HOUSEHOLD`, `TEAM`, `ACCOUNT` |
| `weddingId` | ObjectId | Required for household/team; omitted for account |
| `campaignId`, `householdId` | ObjectIds | Required for household; omitted otherwise |
| `teamInvitationId` | ObjectId | Required for team; omitted otherwise |
| `recipientUserId` | ObjectId | Required for password-reset account email; optional/omitted elsewhere |
| `kind` | Enum | Household kinds plus `TEAM_INVITATION`, `PASSWORD_RESET` |
| `recipientEmail` | String | Immutable validated delivery target; planning/system-only |
| `payloadEncrypted` | EncryptedBox | Household immutable provider payload; omitted for team/account |
| `payloadHash` | String | Hash of exact provider payload, immutable |
| `sourceVersions` | Object/null | Household: link ID/generation, household contact version, wedding content version, bounded function/version list |
| `idempotencyKey` | String | Required globally unique, immutable, max 256 |
| `status` | Enum | `PENDING`, `SENDING`, `SENT`, `FAILED`, `UNKNOWN`, `QUOTA_BLOCKED`, `CANCELLED` |
| `providerMessageId` | String/null | Set when provider acceptance is known |
| `attemptCount` | Integer | Initial 0 |
| `firstAttemptAt`, `lastAttemptAt`, `acceptedAt` | Dates/null | Operational timestamps |
| `providerDedupeUntil` | Date/null | Based on first provider attempt and verified provider retention window |
| `lease` | Object/null | Processing owner and expiry |
| `quotaReservation` | Object/null | Day/month usage document IDs, state, recipient count |
| `lastErrorCode`, `cancelReason` | Strings/null | Safe codes; no full provider payload |
| `version` | Integer | Initial 0 |

Household payloads are recoverable but encrypted because they contain recipient data and a guest link. Decryption is server-only. Snapshots are immutable after creation; retries use the identical payload/key. Regenerated links or edited source data invalidate unsent intents; intentional resends use new intents/keys.

Team/reset tokens remain hash-only in their credential collections. Their raw outgoing content is built in request memory and is not persisted as recoverable email HTML. A failed/unknown team or reset request can be replaced by explicitly issuing a new token and send intent; it is not blindly retried from a missing token payload. Accepted memberships are not undone by an invite resend.

`SENT` means accepted by Resend. `UNKNOWN` means the provider may have accepted the request. `CANCELLED` includes invitations no longer valid, deleted households, or reminders whose outstanding responses were resolved. It is not a failed email.

All scopes participate in shared email quota accounting. Account-only delivery details are never exposed through tenant listing endpoints. Include explicit `scope` and `weddingId` filters for tenant delivery queries.

### 4.18 `notifications`

**Scope:** Wedding-owned and recipient-specific.

| Field | Type | Requirement/default |
| --- | --- | --- |
| `weddingId` | ObjectId | Required |
| `recipientUserId` | ObjectId | Required current/former same-wedding planning member |
| `type` | Enum | `TASK_ASSIGNED`, `TASK_DUE_CHANGED`, `FUNCTION_CHANGED`, `FUNCTION_CANCELLED` |
| `targetType` | Enum | `TASK` or `FUNCTION` |
| `targetId` | ObjectId | Same-wedding target |
| `targetVersion` | Integer | Mutation version used for deduplication |
| `title`, `message` | Strings | Bounded plain text; no HTML or access tokens |
| `deduplicationKey` | String | Stable key for type/target/version; recipient included by unique index |
| `readAt` | Date/null | Default null |

A notification target can later be removed. Resolve it through a fresh authorised lookup and show an unavailable state. Reading notifications cannot restore a revoked membership. Store no arbitrary external navigation URL.

### 4.19 `rateLimits`

**Scope:** Global infrastructure. One simple API-wide per-IP policy across all weddings.

| Field | Type | Requirement/default |
| --- | --- | --- |
| `_id` | String | Deterministic environment/IP-HMAC/window key |
| `windowStart` | Date | UTC fixed-window start |
| `count` | Integer | Atomically incremented for every API request |
| `expiresAt` | Date | Cleanup target, initially ten minutes after window end |
| `createdAt`, `updatedAt` | Dates | Infrastructure timestamps |

No raw IP, user ID, wedding ID, per-route bucket, lease, or business-record version is necessary. Initial policy is 300 requests per 60-second UTC minute, configurable. The minute in the key determines reset; stale TTL records do not reduce a new window's allowance.

Hash IP identity with a server-secret HMAC; use a canonical IP representation and the trusted platform-supplied value. Do not allow a caller to select the identity through arbitrary headers or tenant IDs. TTL is only storage cleanup. Atomic increment/upsert handles concurrent requests; retry a first-insert duplicate-key race against the same key.

### 4.20 `providerUsage`

**Scope:** Application-wide operational accounting, shared by all weddings.

| Field | Type | Requirement/default |
| --- | --- | --- |
| `_id` | String | Deterministic key, e.g. `resend:DAY:2026-11-11`, `resend:MONTH:2026-11`, `r2:STORAGE` |
| `provider` | Enum | `RESEND`, `R2` |
| `metric` | Enum | `EMAIL_DAY`, `EMAIL_MONTH`, `MEDIA_STORAGE` |
| `periodStart`, `periodEnd` | Dates/null | UTC bounds for email; null for current storage |
| `limit` | Integer | Configured allowance in recipients or bytes |
| `reserved` | Integer | Capacity held for in-flight work |
| `committed` | Integer | Accepted recipients or known stored bytes |
| `uncertain` | Integer | Email capacity conservatively held for unknown outcomes; 0 for storage |
| `createdAt`, `updatedAt` | Dates | Operational timestamps |

Available capacity is `limit - reserved - committed - uncertain`. Counters must never become negative. Reserve against a conditional atomic update, and couple it with the owning delivery/photo state in a transaction so repeating a request cannot reserve, release, or commit twice.

A delivery's `quotaReservation.state` is `RESERVED`, `COMMITTED`, `UNCERTAIN`, or `RELEASED`. A photo uses its `usageState` and accounted-byte fields. These owning records are the reconciliation evidence; counters alone are not the source of truth for whether a send/upload happened.

Day/month email reservations are acquired together. Provider acceptance remains authoritative; local estimates cannot know unrelated dashboard sends or perfectly predict a network call crossing midnight. Stop on provider quota rejection and preserve resumable work. Do not refund an unknown send until reconciled.

Do not TTL-delete storage usage or current/unreconciled usage periods. Historical reconciled email periods can be removed by explicit retention maintenance.

## 5. Index specification

`U` means unique. `P` means partial. Ordinary ObjectId `_id` indexes are implicit. The following index names are implementation suggestions, not UI labels.

| Collection | Keys and options | Purpose |
| --- | --- | --- |
| users | `U { emailNormalized:1 }` | One login account per normalised email |
| sessions | `U { tokenHash:1 }`; `{ userId:1 }`; TTL `{ expiresAt:1 }`, `expireAfterSeconds:0` | Lookup, user invalidation maintenance, expiry |
| passwordResets | `U { tokenHash:1 }`; `U/P { userId:1 }` where `status:PENDING`; `{ userId:1, status:1 }`; TTL expiry | Serialise issuance; consume/revoke resets |
| weddings | `U { createdBy:1, creationRequestId:1 }` | Deduplicate create requests |
| weddingCreations | `U { createdBy:1, requestId:1 }`; no TTL | Permanently retain minimal creation identity after wedding removal |
| memberships | `U { weddingId:1, userId:1 }`; `{ userId:1, status:1, weddingId:1 }`; `{ weddingId:1, status:1, role:1 }` | Role lookup, wedding selector, team listing |
| teamInvitations | `U { tokenHash:1 }`; `U/P { weddingId:1, emailNormalized:1 }` where `status:PENDING` | One active invite intent; token acceptance |
| functions | `{ weddingId:1, status:1, startsAt:1, _id:1 }` | Chronological schedule |
| tasks | `{ weddingId:1, status:1, dueAt:1 }`; `{ weddingId:1, assigneeId:1, status:1, dueAt:1 }`; `{ weddingId:1, functionId:1 }` | Planner filters, assignment cleanup, function detach |
| vendors | `{ weddingId:1, category:1, status:1 }`; `U/P { weddingId:1, googlePlaceId:1 }` where place ID is a string | Filters and source duplicate prevention |
| households | `{ weddingId:1, status:1, displayNameNormalized:1, _id:1 }`; `{ weddingId:1, status:1, group:1 }` | Scoped list/sort/group |
| householdFunctions | `U { weddingId:1, householdId:1, functionId:1 }`; `{ weddingId:1, functionId:1, invited:1, response:1 }` | One response; summaries/cleanup |
| guestLinks | `U { tokenHash:1 }`; `U/P { weddingId:1, householdId:1 }` for active household links; `U/P { weddingId:1 }` for active gallery links | Token lookup and one active link per scope |
| guestSessions | `U { tokenHash:1 }`; `{ weddingId:1, guestLinkId:1 }`; TTL expiry | Capability session validation and cleanup |
| albums | `{ weddingId:1, status:1 }`; `U/P { weddingId:1 }` where active and `isDefault:true` | Gallery organisation and default uniqueness |
| photos | `U { uploadId:1 }`; `{ weddingId:1, status:1, createdAt:-1, _id:-1 }`; `{ weddingId:1, albumId:1, status:1, createdAt:-1, _id:-1 }` | Idempotent completion and gallery paging |
| photos | `{ weddingId:1, status:1, uploadExpiresAt:1 }` | Bounded orphan/pending cleanup |
| emailCampaigns | `U { weddingId:1, createdBy:1, creationRequestId:1 }`; `{ weddingId:1, createdAt:-1, _id:-1 }` | Campaign request replay and listing |
| emailDeliveries | `U { idempotencyKey:1 }`; `U/P { campaignId:1, householdId:1 }` where `scope:HOUSEHOLD` | Durable send identities |
| emailDeliveries | `{ weddingId:1, scope:1, campaignId:1, status:1, _id:1 }`; `{ status:1, providerDedupeUntil:1 }` | Tenant campaign batches and operator reconciliation |
| emailDeliveries | `{ weddingId:1, scope:1, householdId:1, kind:1, createdAt:-1 }` | Latest household invitation-email summary without a per-row browser request |
| notifications | `{ weddingId:1, recipientUserId:1, readAt:1, createdAt:-1, _id:-1 }`; `{ weddingId:1, recipientUserId:1, createdAt:-1, _id:-1 }`; `U { weddingId:1, recipientUserId:1, deduplicationKey:1 }` | Unread/all feeds and idempotent notification creation |
| rateLimits | `_id` unique; TTL `{ expiresAt:1 }`, `expireAfterSeconds:0` | One counter per IP/window, automatic cleanup |
| providerUsage | `_id` unique | Current period/storage counter lookup |

TTL indexes are single-field indexes separate from compound lookup indexes. Do not put TTL on `guestLinks`, photos, deliveries, or lifecycle records that still provide cleanup/reconciliation evidence. [TTL documentation](https://www.mongodb.com/docs/manual/core/index-ttl/)

### 5.1 Exact partial-filter examples

The following are index option examples, not application model implementations:

```javascript
// One pending invitation per wedding/email.
{ unique: true, partialFilterExpression: { status: 'PENDING' } }

// Optional Google source IDs: all manual vendors omit this field.
{ unique: true, partialFilterExpression: { googlePlaceId: { $type: 'string' } } }

// Unique (weddingId, householdId) only for active household links.
{ unique: true, partialFilterExpression: { scope: 'HOUSEHOLD', status: 'ACTIVE' } }

// Unique weddingId only for the active shared gallery link.
{ unique: true, partialFilterExpression: { scope: 'GALLERY', status: 'ACTIVE' } }

// Unique weddingId for an active default album.
{ unique: true, partialFilterExpression: { status: 'ACTIVE', isDefault: true } }

// Unique (campaignId, householdId) excludes team/account sends entirely.
{ unique: true, partialFilterExpression: { scope: 'HOUSEHOLD' } }
```

A partial index includes only matching documents. Queries intended to use it should include its qualifying condition. Never use `expiresAt > now` as a moving partial-filter definition; expiry is checked by the service. [Partial-index documentation](https://www.mongodb.com/docs/manual/core/index-partial/)

Build and verify indexes explicitly before accepting traffic. Mongoose's `unique` schema option defines an index, not a validator; handle duplicate-key errors as controlled conflicts and never rely on a pre-insert existence check for correctness. [Mongoose uniqueness guidance](https://mongoosejs.com/docs/validation.html#the-unique-option-is-not-a-validator)

## 6. Validation and integrity rules

### 6.1 Three layers

1. **Request validation:** Zod validates input shapes, explicit allowed fields, limits, enums, and identifiers. No raw Mongo filters/operators are accepted.
2. **Persistence validation:** Mongoose enforces field types and local rules. Use `runValidators:true` for query updates and full candidate-document validation for cross-field changes.
3. **Service/database invariants:** Scoped lookups, unique indexes, conditional updates, and transactions enforce relationships and concurrency rules.

Update validators run only on updated paths and do not validate every update operator, including `$inc`. Therefore counter bounds and cross-field rules require explicit conditional filters/service checks; `runValidators` alone is insufficient. [Mongoose validation](https://mongoosejs.com/docs/validation.html)

### 6.2 Required invariants

| Invariant | Enforcement |
| --- | --- |
| A resource belongs to the authorised wedding | Every tenant query includes validated `weddingId`; referenced IDs checked in that tenant |
| Role is per wedding | Membership lookup by user + wedding + active status |
| One membership per user/wedding | Unique compound index |
| One current RSVP per household/function | Unique triple; update existing eligibility record only |
| Gallery token cannot RSVP | Explicit capability-scope check before response lookup |
| At least one admin remains | Conditional root admin-count update and membership transaction |
| Admin count matches active admin memberships | Increment exactly once on admin membership activation in the acceptance transaction; serialise concurrent increments and preserve safe-integer bounds without a two-admin cap |
| Count is meaningful only for attending | Validate candidate response; force 0 otherwise |
| End time not before start | Validate combined proposed start/end values |
| Assignee/function/album is same-wedding | Service relationship checks; not Mongoose `ref` alone |
| Token expiry/revocation takes effect | Explicit current-record checks on requests; TTL only cleans up |
| No double email/quota reservation | Unique send identity plus conditional state transition and transaction |
| No double photo byte settlement | Version + usage-state transition with counters in transaction |
| No negative usage/admin counters | Conditional bounded updates; validate affected-row count |
| No mutation by arbitrary client fields | Allowlisted service DTOs; tenant IDs/counters/status internals server-owned |

### 6.3 Versions and concurrent form edits

Use one explicit `version` field, not competing `__v` and custom-version counters. Configure Mongoose accordingly. For read-edit-save flows, optimistic concurrency may be used. Query updates must explicitly filter the expected version and increment it; do not assume `findOneAndUpdate` automatically provides full optimistic concurrency.

```javascript
// Conceptual RSVP update filter; authorisation and candidate validation run first.
{
  _id: responseId,
  weddingId: authorisedWeddingId,
  householdId: authorisedHouseholdId,
  invited: true,
  version: expectedVersion
}
// Apply allowlisted response values and increment version atomically.
```

If no record matches, distinguish an unavailable resource from a stale version after an authorised lookup. Return a safe unavailable response or 409 with current permitted values. Do not create a new response when an update fails. [Mongoose optimistic concurrency](https://mongoosejs.com/docs/guide.html#optimisticConcurrency)

## 7. Important transaction and state-transition flows

Transactions are short, server-side Atlas/Mongoose operations. Use primary reads and an appropriate majority write concern. Pass the same session to all participating operations. Await operations sequentially inside a transaction; Mongoose documents parallel operations within a transaction as unsupported. External email/storage calls run outside transaction callbacks. [Mongoose transactions](https://mongoosejs.com/docs/transactions.html)

### 7.1 Create a wedding

1. Validate signed-in user and create-request ID.
2. In one transaction, insert the permanent creation record, wedding with admin count 1, active creator membership, default General album, and initial encrypted gallery-link record. Await all writes sequentially; all commit or all roll back.
3. If the creator/request unique index already exists, compare its canonical-input fingerprint and return the existing currently authorised wedding rather than create a duplicate. Missing/deleting weddings and revoked membership remain unavailable; the retained request cannot resurrect them.
4. Publish/guest access remains disabled until required settings are complete.

### 7.2 Accept/revoke team access

Acceptance verifies invitation email, status, expiry, wedding state, and current account. Consume invitation, create/reactivate membership, and conditionally update the wedding/admin count in one transaction. Admin acceptance has no two-admin limit; replay of an accepted invitation does not increment the count again.

Revocation changes membership status and clears that user's task assignments in the selected wedding. Admin-affecting changes also conditionally update root `adminCount`; all such operations write the same wedding record so concurrent final-admin decisions conflict/retry rather than create write skew. Never remove global user accounts or unrelated memberships.

Access changes apply to subsequent requests. An already-authorised in-flight request may complete; guest/planning responses must still be filtered against the current resource lifecycle where appropriate. Do not claim revocation cancels an external request already accepted by another provider.

### 7.3 Save/uninvite an RSVP

Check current wedding, household, function, capability/membership, and invitation eligibility. Validate attendance/count and update the existing record with the expected version. Repeated identical submissions do not add records or increment attendee totals twice.

Uninvite conditionally changes `invited` to false and advances version. Responses from that record immediately stop contributing to current counts. Re-invite explicitly resets attendance. Cancellation/deletion status on the function is also checked when displaying/aggregating, so a concurrent function cancellation does not retain an active headcount.

### 7.4 Regenerate a household/gallery link

In a transaction, revoke the current active link and insert its replacement with a new ID/token/generation. The partial unique index serialises concurrent regeneration. Derived sessions check the link's current state and stop working on their next request.

Mark unsent household deliveries using the old link as cancelled/stale. Do not change the frozen payload of a delivery already sent or in an unknown provider state. Previously issued image-view URLs may remain usable until expiry; no database change retroactively invalidates a signed URL already issued by R2.

### 7.5 Claim/send an email

1. In a short transaction, claim a currently eligible delivery with a lease and reserve day/month recipient capacity. Verify current member, wedding, household, link, and relevant source versions.
2. End the transaction. Send the immutable payload using its stable provider idempotency key.
3. In a second transaction, conditionally transition the claimed delivery and move its quota reservation exactly once.
4. Acceptance: move reserved to committed and set provider ID/SENT. Known non-acceptance: release reservation and record safe failure. Unknown outcome: move reserved to uncertain and require reconciliation.
5. A lease expiring in `SENDING` does not prove no email was sent. Treat it as unknown; retry/reconcile with the same key only within the verified provider deduplication period.
6. A quota-blocked/pending delivery resumes only through an organiser action. Re-evaluate period keys when claiming after UTC day/month changes.

Provider quotas are not per wedding. Shared accounting includes team/reset emails and all household campaigns. Unrelated dashboard sends and network calls near a date boundary can differ from local estimates; provider responses remain authoritative. Do not blindly release unknown capacity or promise exactly-once delivery after provider deduplication expires.

### 7.6 Reserve/settle photo storage

1. In a transaction, validate access, reserve a conservative temporary-plus-output byte allowance in wedding and global usage, and create `PENDING` photo metadata.
2. Authorise a short-lived upload only to its server-generated temporary key.
3. Completion atomically claims processing. Outside a transaction, inspect actual R2 bytes, validate/decode, and create sanitised published outputs at keys the browser cannot overwrite.
4. In a transaction, conditionally move the record to READY and replace reservation with actual accounted bytes in both counters. Count any temporary object whose deletion has not succeeded.
5. Delete temporary objects and adjust accounted bytes through an idempotent state/version update. If cleanup fails, retain keys/accounting for maintenance.
6. A repeated completion returns the existing result or a processing/retry state. It never publishes twice or releases a reservation twice.

Reservations are admission controls, not a hard provider billing cap. Reusable upload URLs, failed cleanup, and R2 request operations can consume additional resources. Retain pending metadata until all related objects are accounted for or removed.

### 7.7 Notifications with business changes

When a task assignment or relevant function change requires a notification, save the mutation and deterministic recipient notifications in the same short transaction. Unique recipient/deduplication keys prevent transaction retries from producing duplicate notifications. For edits not requiring a notification, a conditional single-document write is sufficient.

## 8. Read/query design

Every tenant query begins with verified tenant scope. Global technical queries run only in dedicated infrastructure/security services, never generic guest or organiser endpoints.

| Screen/operation | Query approach |
| --- | --- |
| Wedding selector | Active memberships by user; fetch only referenced non-deleting weddings |
| Planning dashboard | Wedding-scoped function/task queries and response aggregation; bounded upcoming lists |
| Schedule | Functions by wedding/status ordered by start and ID |
| Task planner | Wedding plus optional assignee/status/function/due filters; bounded list |
| Household list | Active households by wedding; name/group filter and bounded pagination |
| Household guest page | Validated link/session -> one household -> invited scheduled/cancelled function projections permitted by view |
| Function RSVP summary | Household-function records for wedding/function, joined to active households and scheduled function |
| Gallery | Ready GALLERY photos by wedding and optional album, ordered by `(createdAt, _id)` descending |
| Email campaign | Wedding/scope/campaign/status filtered delivery pages; derive progress with grouped counts |
| Notifications | Wedding + recipient, optional unread filter, cursor pagination |
| API limiter | One deterministic global counter lookup/update |

### 8.1 RSVP summary logic

Filter to records with `invited:true`, active households, and scheduled functions, all within the authorised wedding. Group by function and response:

- Confirmed households: count `ATTENDING` records.
- Confirmed attendees: sum `1 + accompanyingCount` for attending records.
- Declined households: count `NOT_ATTENDING`.
- Awaiting households: count `AWAITING`.

Do not infer attendance from email status or apply one function's count to another. When using `$lookup`, include the wedding relationship as well as record IDs. A generic unscoped populate/lookup is not a tenant boundary.

### 8.2 Pagination, search, and projections

Default planning page size is 25, maximum 100; photo pages default to 24. Gallery cursor includes both creation timestamp and ID for stable ordering. Use IDs/cursors as validated data, never raw query objects.

For initial household search, normalised prefix matching can use the name index. An escaped bounded substring search over one small tenant may scan its records; document this rather than claiming the index supports arbitrary contains search. No Atlas Search dependency is required initially.

Project explicit fields. Guest function projections exclude internal notes and vendor/task/budget/member data. Gallery responses contain only permitted metadata and short-lived authorised URLs, not storage credentials or a generic object-key browser. Sensitive token/ciphertext/password fields never appear in ordinary list results.

## 9. Representative stored records

These are fictional MongoDB Extended JSON examples. Field abbreviations in earlier tables are expanded here for selected core records. Token/encryption placeholders demonstrate structure and are not real credentials or schema-valid secrets to seed unchanged.

### 9.1 Wedding

```json
{
  "_id": { "$oid": "700000000000000000000001" },
  "couple": { "partnerOneName": "Aanya", "partnerTwoName": "Arjun" },
  "city": "Jaipur",
  "weddingDate": "2027-02-14",
  "timezone": "Asia/Kolkata",
  "introduction": "Join us for our wedding celebrations.",
  "coverPhotoId": null,
  "themeKey": "marigold",
  "status": "ACTIVE",
  "guestAccessEnabled": true,
  "overallBudgetPaise": 250000000,
  "currency": "INR",
  "createdBy": { "$oid": "710000000000000000000001" },
  "creationRequestId": "7b9cd7b6-47db-45ae-80d0-7ff89eb85d87",
  "creationFingerprint": "0000000000000000000000000000000000000000000000000000000000000000",
  "adminCount": 2,
  "invitationContentVersion": 1,
  "mediaUsage": { "reservedBytes": 0, "storedBytes": 0, "limitBytes": 1073741824 },
  "deletion": null,
  "version": 2,
  "schemaVersion": 1,
  "createdAt": { "$date": "2026-11-11T10:00:00Z" },
  "updatedAt": { "$date": "2026-11-11T10:20:00Z" }
}
```

The sample budget is ₹25,00,000, stored as 250,000,000 paise. It is one overall estimate, not an expense ledger. `marigold` is an illustrative theme registry key, not a final visual-design commitment. The all-zero creation fingerprint is a structural example, not the computed hash of this fixture's creation request.

### 9.2 Household

```json
{
  "_id": { "$oid": "720000000000000000000001" },
  "weddingId": { "$oid": "700000000000000000000001" },
  "displayName": "Sharma family",
  "displayNameNormalized": "sharma family",
  "primaryContactName": "Meera Sharma",
  "email": "meera@example.test",
  "emailNormalized": "meera@example.test",
  "phone": null,
  "group": "Family",
  "status": "ACTIVE",
  "contactVersion": 0,
  "createdBy": { "$oid": "710000000000000000000001" },
  "updatedBy": { "$oid": "710000000000000000000001" },
  "version": 0,
  "schemaVersion": 1,
  "createdAt": { "$date": "2026-11-11T10:30:00Z" },
  "updatedAt": { "$date": "2026-11-11T10:30:00Z" }
}
```

### 9.3 Function response

```json
{
  "_id": { "$oid": "730000000000000000000001" },
  "weddingId": { "$oid": "700000000000000000000001" },
  "householdId": { "$oid": "720000000000000000000001" },
  "functionId": { "$oid": "740000000000000000000001" },
  "invited": true,
  "response": "ATTENDING",
  "accompanyingCount": 3,
  "respondedAt": { "$date": "2026-11-11T11:00:00Z" },
  "respondedBy": {
    "kind": "GUEST_LINK",
    "guestLinkId": { "$oid": "750000000000000000000001" }
  },
  "version": 1,
  "schemaVersion": 1,
  "createdAt": { "$date": "2026-11-11T10:35:00Z" },
  "updatedAt": { "$date": "2026-11-11T11:00:00Z" }
}
```

This household contributes four confirmed attendees to this function only.

### 9.4 Rate-limit counter

```json
{
  "_id": "preview:ip-hmac-placeholder:2026-11-11T11:00Z",
  "windowStart": { "$date": "2026-11-11T11:00:00Z" },
  "count": 17,
  "expiresAt": { "$date": "2026-11-11T11:11:00Z" },
  "createdAt": { "$date": "2026-11-11T11:00:05Z" },
  "updatedAt": { "$date": "2026-11-11T11:00:20Z" }
}
```

The window ends at 11:01 UTC; the later TTL date does not extend the allowance. No wedding ID is included because the API limit is shared across paths/tenants for that client IP.

## 10. Expiry, retention, and deletion

### 10.1 Expiry and retention policy

| Record | Access validity | Physical cleanup |
| --- | --- | --- |
| Login session | Seven-day default, explicit expiry/revocation/auth-version check | TTL at expiry |
| Password reset | Thirty-minute default, pending and unconsumed | TTL at expiry |
| Team invitation | Seven-day default, current pending state and email match | Explicit expire/revoke; retain until controlled cleanup/wedding deletion |
| Household/gallery link | Active until revoked/regenerated or wedding access disabled/deleted | No TTL while operational references exist |
| Guest session | Twenty-four-hour default plus current link/wedding checks | TTL at expiry |
| Rate counter | Only its current 60-second window | TTL after cleanup grace |
| Photo/upload metadata | Status and capability govern access | No TTL before R2 cleanup/accounting completion |
| Delivery/usage records | Operational state, not a login credential | Explicit retention after reconciliation; no premature TTL |
| Membership/business records | Current tenant/resource lifecycle | Tenant-scoped explicit deletion |

No general activity archive or indefinite audit ledger is introduced. A basic maintenance policy can remove terminal credential/email operational records after a configured retention period, but unknown sends, unsettled media reservations, and unfinished deletion evidence must remain until resolved.

### 10.2 Parent deletion behaviour

| Parent action | Dependent handling |
| --- | --- |
| Revoke organiser | Revoke selected membership, clear selected-wedding task assignments; preserve user and other weddings |
| Uninvite household from function | Set invitation false/version increment; exclude response from active prompts/totals |
| Cancel function | Keep records, remove from active prompts/counts, notify planning members |
| Delete function | Mark deleting; remove household-function records; unlink tasks, vendor references, and album association; preserve independent records/photos |
| Delete household | Mark deleting; revoke household links; remove responses; cancel unsent applicable deliveries; retain reconciliation evidence as needed |
| Delete album | Move photos to active default album before removing; protect default designation |
| Remove photo | Hide immediately; delete all stored keys; release accounted bytes once; retain failed cleanup evidence |
| Delete wedding | Mark deleting and block normal access first; clean tenant records/media in restartable chunks; remove root/memberships last |

Wedding deletion must also handle team/reset email scopes correctly: remove or redact tenant-scoped household/team delivery payloads after resolving provider outcomes; do not delete account-only delivery records or other tenants' data. Global provider usage must be adjusted/reconciled, not wholesale deleted with the wedding.

For unfinished deletion, store phase/cursor on the wedding and retain deleting-admin access only to the deletion progress/resume operation. There is no background worker; the page or a controlled maintenance command explicitly advances chunks. External deletion cannot be atomically committed with MongoDB, so distinguish data made inaccessible from provider objects confirmed removed.

### 10.3 Global user deletion

Self-service account deletion is not an MVP feature. Disabling a user invalidates sessions. If operational account removal is later needed, first resolve active admin memberships and related references; never cascade-delete all weddings merely because a user account is removed.

## 11. Migrations, deployment, and operational safety

- Specify exact collection names and index definitions in version-controlled setup scripts during implementation.
- Disable production auto-index changes. Before unique-index creation, inspect and resolve duplicates; fail migration safely rather than dropping data.
- Use additive schema changes first, explicit data backfills, and `schemaVersion` where useful. Application rollback does not reverse destructive data migrations.
- Do not run `syncIndexes()` blindly in production; review any proposed drops.
- Use an Atlas development/preview database separate from production. Tests that drop collections must never use production credentials.
- Transaction integration tests require a replica-set-capable MongoDB environment, including locally.
- Reconcile `adminCount` against active admin memberships, media counters against retained object metadata, and quota counters against owning delivery/reservation records.
- Limit maintenance access to trusted operators. Tenant-scoped operations must prove their wedding ID; global operational queries remain internal.
- Establish export/restore procedures appropriate to the selected Atlas tier. These are operational backups, not a guest CSV product feature.

Do not log credential hashes, encrypted payloads, raw access URLs, provider secrets, or unnecessary personal data. Hashes of random tokens remain sensitive lookup values even though they are not plaintext credentials.

## 12. Database verification plan

These are implementation acceptance checks, not claims that a live database was tested while writing this document.

### 12.1 Schema and index checks

- Reject invalid enum/type/length values and invalid cross-field states.
- Verify missing versus null scope fields for household/gallery links and household/team/account deliveries.
- Confirm duplicate membership, response, active-link, pending-team-invitation, and idempotency-key inserts fail at the database index.
- Confirm multiple manual vendors and households can have absent emails/source IDs without unintended unique-null conflicts.
- Confirm expired pending team invitations are explicitly resolved before replacements.
- Verify TTL indexes do not act as permission checks and do not delete media cleanup evidence.

### 12.2 Tenant/access checks

- Create two weddings with overlapping user memberships and different roles.
- Attempt cross-wedding reads/updates through all resource, reference, and aggregation paths.
- Verify that a membership role in one wedding never grants the same role in another.
- Verify global account emails are absent from wedding delivery listings.
- Verify gallery links cannot read households or write RSVPs and household links cannot read another household's response.
- Revoke membership/link access and test subsequent requests and previously opened browser contexts.

### 12.3 Concurrency and recovery checks

- Race final-admin changes and concurrent admin acceptances, including when two admins already exist. Verify additional admins can join, each activation increments the count once, and replay does not increment it again.
- Race RSVP edits and invitation removal, including stale expected versions.
- Race first inserts and increments for the same IP/window counter; ensure one document and a shared allowance.
- Race campaign creation, send claims, quota reservations, and photo completion; ensure counters settle only once.
- Simulate provider acceptance followed by a database failure; preserve unknown send state and safe deduplication behaviour.
- Simulate object upload/publish/delete failures; retained metadata must permit restart without untracked objects or double quota refunds.
- Close the browser during send/deletion progress and verify explicit resume continues from persisted state.

### 12.4 Query and representative-data checks

- Populate several functions, 5–6 organisers, approximately 500 attendees distributed across households, and a second wedding for isolation checks.
- Verify the four-person RSVP example, partial responses, cancellations, and uninvites produce correct totals.
- Use `explain()` for key tenant list/filter queries and verify practical index use; do not assume arbitrary regex or every filter combination is covered.
- Test stable gallery/notification paging when records are inserted between pages.
- Check core list/filter/response performance against the PRD's normal-operation target. Measure external-provider delays separately.

## 13. Design refinements and next implementation inputs

This document refines the architecture without expanding product scope:

1. Global users and wedding-specific memberships remain distinct.
2. Invitation eligibility and RSVP share one unique household/function record.
3. Date-only wedding dates are separate from UTC function instants.
4. Delivery records explicitly distinguish household, team, and account email so quota accounting covers all sends without leaking account records into tenant queries.
5. Household payloads are encrypted for reliable retries; team/reset credential tokens remain hash-only and use new explicitly issued tokens when replacing failed requests.
6. Storage/email reservations are tied to owning records for idempotent settlement and recovery.
7. Partial indexes enforce active-link and pending-invitation uniqueness; time checks remain explicit.
8. API contracts refine creation/upload fingerprints, persisted campaign selections/exclusions, generic registration acknowledgement, and batched household invitation-status projections without adding product features.

The next implementation inputs are Mongoose schema/model definitions, named index migrations, tenant-scoped repository/service interfaces, and API contracts derived from these entities. No additional database technology or collection-per-wedding provisioning is required.

# ShaadiSorted — Product Requirements Document

**Version:** 1.5  
**Date:** 12 November 2026  
**Purpose:** Portfolio project  
**Scope:** MVP and explicitly deferred features  
**Product name:** ShaadiSorted

## 1. Product overview

ShaadiSorted is a free web application that helps a couple and their trusted family members plan an Indian wedding across multiple functions, days, and venues. It brings tasks, event details, vendors, household invitations, and RSVPs into one shared workspace. Guests use limited-access links to view wedding information, respond to invitations, share photos, and watch an externally hosted live stream without creating accounts.

The MVP supports multiple independent weddings in one deployment. Each wedding has its own planning team, functions, tasks, vendors, households, content, and guest access links. Within a wedding, both families collaborate in the same workspace with the same organiser privileges. Users can create a wedding or accept invitations to existing weddings and switch between weddings they belong to.

The intended scale for a typical wedding is two admins, approximately 5–6 family organisers, and approximately 500 attendees. These are design targets, not subscription tiers or hard limits. Two admins is the usual creator/partner setup; existing admins may invite additional admins through the same team-invitation flow, with no hard admin cap. Household records and attendee counts are separate concepts.

## 2. Problem and goals

Indian weddings can involve several functions with different dates, venues, vendors, responsibilities, and invited households. The couple and close family need to coordinate this information while handling the wedding itself.

The MVP must let a family:

1. Maintain a shared, current plan for all functions.
2. Give each planning task a clear owner, status, and due date.
3. Keep selected vendors and their event associations in one place.
4. Send household invitations and collect attendance separately for each function.
5. Offer guests a consistent, phone-friendly wedding experience without login.
6. Share photos and an existing live stream through the guest experience.
7. Manage planning access without exposing internal information to guests.

The portfolio should demonstrate connected workflows, durable data, access control, and integrations. It does not require monetisation, vendor onboarding, or a professional wedding-planner business portal.

## 3. Scope decisions

| Topic | MVP decision |
| --- | --- |
| Audience | Couples and trusted close family planning Indian weddings |
| Language | English |
| Platform | Responsive web app for desktop and mobile browsers |
| Commercial model | Free to users; no subscriptions, checkout, or commissions |
| Wedding model | Multiple independent wedding workspaces in one deployment; membership-based wedding selection |
| Planning model | One shared workspace per wedding; no separate family-side screens |
| Authentication | Email and password for admins and organisers |
| Guest access | Unique household links; no guest accounts, passwords, or OTP |
| Guest presentation | Same layout and features for everyone within a wedding; no personalised invitation copy or designs |
| Invitations | One invitation design; manually initiated email sending |
| Guest website | Multiple selectable themes; one active theme for the wedding |
| RSVP | Household attendance and accompanying count, separately for each invited function |
| Budget | One overall ballpark amount; no itemised financial tracking |
| Vendors | Manual vendor records and basic Google-based discovery |
| Reminders | Manually initiated email reminders; no scheduled reminder campaigns |
| Notifications | In-app notifications for admins and organisers |
| Photos | View and upload without approval; photos only |
| QR code | Shared gallery access at the venue; no household RSVP authority |
| Streaming | External stream link or supported embedded player |

Low-level interface choices in this document are product defaults for implementation. Technology, providers, visual branding, and the exact number of guest themes remain design/technical decisions, rather than unresolved product-scope questions.

## 4. Users and permissions

An account can belong to multiple weddings. Its Admin or Organiser role is evaluated separately for each wedding. A guest household is a record within a wedding, not an authenticated user role. Creating an account does not grant access to existing weddings; a user becomes an admin of a wedding they create or joins another wedding through an invitation.

| Capability | Admin | Organiser | Household link | Gallery QR/link |
| --- | --- | --- | --- | --- |
| View internal dashboard | Yes | Yes | No | No |
| Edit wedding details, website content, and theme | Yes | Yes | No | No |
| Manage functions, tasks, and vendors | Yes | Yes | No | No |
| View/edit overall budget | Yes | Yes | No | No |
| Manage households and function invitations | Yes | Yes | No | No |
| Send invitation/reminder emails | Yes | Yes | No | No |
| Record or update household RSVPs | All households | All households | Own household only | No |
| View guest schedule and streaming | All functions | All functions | Invited functions only | No |
| View/upload shared gallery photos | Yes | Yes | Yes | Yes |
| Remove any gallery photo | Yes | Yes | No | No |
| Manage organiser membership | Yes | No | No | No |
| Invite another admin, including a partner | Yes | No | No | No |
| Delete wedding | Yes | No | No | No |

Admins and organisers otherwise share the same planning screens. Organisers can edit wedding details because they are trusted family members. Neither guest access method exposes the guest directory, other households' responses, tasks, budgets, vendor notes, or membership controls.

## 5. Core journeys

### 5.1 Start a wedding

An account holder signs up, creates a wedding, and becomes its first admin. They enter the couple's names, city, wedding date, and optional introduction/cover photo. They invite their partner as a second admin and trusted family as organisers. Each independent wedding has its own team and data. Users with multiple memberships select which wedding to work on.

### 5.2 Build the plan

An admin or organiser creates functions, enters dates and venues, assigns tasks, records vendors, and optionally enters an overall estimated budget. Everyone on the planning team works from the same saved information.

### 5.3 Invite a household

An organiser creates a household, selects its invited functions, previews the single-design invitation, and sends an email. The email contains that household's unique link. Opening it shows the common wedding experience with only the relevant function details and that household's RSVP controls.

### 5.4 Respond as a guest

A household representative opens the link without logging in, selects attendance for each function, and enters the number of accompanying attendees. They can return using the same link to update their responses. An organiser can also record responses received by phone or in person.

### 5.5 Share wedding memories

Guests open the gallery through their household link or the venue QR code and upload photos. Photos appear without approval. Guests can watch an external stream through the relevant invited function page when a stream has been added.

## 6. Functional requirements

### FR-01 — Accounts and planning-team access

- Support account registration, email/password login, logout, and password reset.
- Allow signed-in users to create an independent wedding and become its first admin.
- Provide a wedding selector containing only weddings the current user belongs to.
- Creating an account does not grant access to existing wedding workspaces.
- Support invitations to join a specified wedding as an organiser or admin, including the partner admin. Admin invitations are not limited to a second-admin slot.
- An invitee signs in or creates an account before accepting membership. Membership invitations must be scoped to the invited email, wedding, and intended role.
- Admins can remove organisers or cancel pending organiser invitations.
- Removing membership must prevent subsequent access to that wedding's planning workspace and data without removing access to unrelated weddings.
- A wedding must retain at least one admin. Removing the final admin is blocked.
- Destructive wedding deletion requires an explicit confirmation and invalidates its guest access.

**Acceptance:** Users can create independent weddings and switch only between their own memberships. A user belonging only to Wedding A cannot retrieve or modify Wedding B's data through pages, direct requests, files, or changed record identifiers. Removing an organiser stops their subsequent access to the affected wedding.

### FR-02 — Wedding settings and guest website controls

- Store couple names, wedding date, city, introduction, and optional cover photo.
- Let admins and organisers edit these details.
- Support saving an incomplete wedding as a draft.
- Provide a preview and a control to enable or disable guest-facing access. Initial state is disabled until the team enables it.
- Show validation before enabling guest access when required content is missing.
- Store one optional, non-negative overall ballpark budget amount. MVP currency is INR.
- Provide at least two selectable guest website themes using the same content and capabilities.
- A wedding's selected theme applies consistently to all its guests.
- Keep the invitation design fixed; selecting a website theme does not introduce a separate invitation-template system.

**Acceptance:** Updating a wedding detail updates relevant saved views and the guest experience. Disabling guest access blocks household and gallery-link access without deleting saved planning data.

### FR-03 — Shared planning dashboard

- Display the wedding date and countdown when a date exists.
- Display upcoming functions, task completion progress, overdue tasks, and tasks assigned to the current member.
- Show per-function RSVP summaries and households awaiting responses.
- Display the overall estimated budget if entered, without implying actual spend, remaining funds, or payment status.
- Provide quick actions for adding a task, function, vendor, or household.
- Include useful empty states when planning has not started.
- Reserve membership-management actions for admins.

**Acceptance:** Dashboard values derive from saved records and remain consistent with the relevant detailed screens. Guests cannot access this dashboard.

### FR-04 — Task planner

- Create, view, edit, and delete tasks.
- Store title, optional description, optional single assignee, due date, priority, and status.
- Support statuses: To do, In progress, Completed.
- Support priorities: Low, Medium, High.
- Link a task to one function or mark it as wedding-wide.
- Restrict assignees to current admins and organisers in that wedding.
- Filter tasks by assignee, status, function, and due date.
- Identify overdue tasks that are not completed.
- Allow any admin or organiser to update a task, regardless of who created it.
- When a member is removed, allow removal without task restrictions. Preserve their assigned tasks and display the retained assignee as removed/inactive. Admins and Organisers can reassign through normal editing; only current members can be newly assigned. Task status, priority and deadline remain unchanged. This behaviour was approved on 29 November 2026 and replaces automatic clearing/separate reassignment-state proposals.

**Acceptance:** Assigning a task makes it appear in the assignee's task view and creates an in-app notification. Completing it updates dashboard progress and removes its overdue state.

### FR-05 — Function management

- Create custom functions; offer familiar names such as engagement, mehendi, haldi, sangeet, ceremony, and reception as optional suggestions.
- Store name, date, start/end time, venue name, address, map link, optional dress code, instructions, notes, and stream URL.
- Support several functions on the same day and functions across multiple days or venues.
- Store a wedding timezone, defaulting to Asia/Kolkata, and label displayed schedule times accordingly.
- Validate that an end date/time, if provided, does not precede the start.
- Associate tasks, vendors, and invited households with functions.
- Display a chronological schedule; this is a function-level schedule, not a minute-by-minute wedding-day timeline.
- Allow editing, cancelling, and confirmed deletion of functions.
- Cancelled functions are clearly labelled and excluded from active RSVP requests and active attendance summaries.
- Warn about linked tasks, invitations, and vendor associations before deletion. Preserve independent task/vendor records; remove the deleted function's associations and RSVP records.

**Acceptance:** A household invited only to the reception cannot view or respond to another function through a changed URL or direct request. Changes to function details appear in the relevant guest schedule; emails are not automatically resent.

### FR-06 — Vendor management

- Add vendors manually or save a discovered vendor.
- Store business name, category, contact person, optional phone, email, website/map link, internal notes, and status.
- Support statuses: Shortlisted, Contacted, Booked, Cancelled.
- Associate a vendor with one or more functions, or keep it wedding-wide.
- Search/filter saved vendors by category, status, and function.
- Edit and remove saved vendors.
- Do not include quotes, advances, outstanding balances, itemised costs, payments, or document uploads in the MVP vendor module.

**Acceptance:** One booked photographer can be associated with several functions without creating duplicate vendor records. Saved vendor notes remain private to the planning team.

### FR-07 — Basic vendor discovery

- Search Google-based business listings by selected location and vendor category/search term.
- Default location from the wedding city or selected function venue, with a manual override.
- Support categories such as venues, catering, photography, makeup, mehendi, and decoration.
- Show business name, address, map link, and other supported information returned by the selected integration.
- Treat missing phone numbers, ratings, websites, and other optional fields gracefully.
- Let a planning member save a result to the vendor list and add internal details.
- Detect an already-saved source listing to avoid accidental duplication.
- Provide loading, no-results, and service-failure states; manual vendor entry remains available.

**Acceptance:** A search uses the chosen wedding/event location rather than requiring the user's current location. A saved result becomes a normal wedding vendor record.

**Implementation dependency:** Select the appropriate Google integration and verify its current permitted display, attribution, storage, and usage requirements before implementation. The app is free to users; third-party service usage may still require a project account, quota, or operating budget.

### FR-08 — Basic household guest management

- Create, edit, search, filter, and remove household records.
- Store household/display name, primary contact name, email, optional phone, and optional group label.
- Treat the primary email as required for email invitations; a household without an email can still be managed and receive a copied link or manually recorded RSVP.
- Assign invited functions independently for each household.
- Generate a unique household access link and provide copy, revoke, and regenerate controls.
- Replacing a link invalidates the old link and preserves household records and responses.
- Show per-function invitation and response status.
- Add and edit households manually through the app; file import/export is outside the MVP.
- Do not require individual guest profiles, ages, seating assignments, meal preferences, or travel fields.

**Acceptance:** A planning member can manually add and edit a household, assign its invited functions, and manage its responses. One household appears once in the guest list while having separate invitations and RSVP responses for several functions.

### FR-09 — Digital invitation and email sending

- Provide one invitation layout populated from wedding and relevant function details.
- Include the household's unique access link without personalised greeting copy or a choice of invitation designs.
- Preview email content and recipients before sending.
- Allow admins and organisers to send to selected households or a selected group.
- Require an explicit send action; adding or editing a household does not send email.
- Permit manual resending.
- Track Not sent, Sending, Sent, or Failed, with a timestamp and useful error state.
- Define Sent as accepted by the sending service, not proof of delivery or reading. Display delivery information only if actually supported.
- Prevent accidental duplicate submission while a send is in progress.
- Keep recipient addresses private from other households.
- Include a copy-link action. Automated WhatsApp messaging and the WhatsApp share shortcut are deferred.

**Acceptance:** An organiser can send an invitation, see success or failure, and retry a failed send. A failed email does not alter the household's RSVP or invalidate its link.

### FR-10 — Per-function household RSVP

- Show each invited function with an independent response: Awaiting response, Attending, or Not attending.
- For Attending, collect a non-negative whole-number accompanying count.
- Clearly explain that the count excludes the responding household representative. Total attending for that household/function equals 1 + accompanying count.
- Allow a household representative to include all other attending household members in that accompanying count; individual names are not required.
- For Not attending, attending count is zero.
- Awaiting responses do not contribute to confirmed attendee totals.
- Permit partial completion: responding for one function does not respond for all functions.
- Allow the household to update saved responses through the same valid link.
- Let admins and organisers enter or correct responses on a household's behalf using the same rules.
- Update existing responses rather than creating duplicate RSVP entries on repeat submissions.
- Confirm saved responses visibly.
- When a household is uninvited from a function, remove its response from active summaries and guest access for that function.

**Acceptance:** If a household attends the sangeet with three accompanying people, declines the ceremony, and has not answered for the reception, it contributes 4, 0, and 0 confirmed attendees respectively. The reception remains Awaiting response.

### FR-11 — Manual reminders

- Let admins and organisers select households awaiting a response for one or more active invited functions.
- Preview and manually send a reminder email containing the household's existing link.
- Show which invited functions still need a response.
- Support a manually initiated event-update email to affected households after schedule or venue changes.
- Show send status and allow retry on failure.
- Do not send scheduled RSVP reminders, task emails, or payment reminders in the background.

**Acceptance:** Creating an invitation, passing a due date, or updating a function does not automatically email guests. An organiser's explicit send action is required.

### FR-12 — Guest wedding experience

- Provide a phone-friendly website containing couple details, welcome content, invited function schedule, venues/map links, RSVP controls, shared gallery, and relevant stream access.
- Use one selected theme for the wedding; household identity and invited functions determine data access, not visual personalisation.
- Allow a planning member to preview the guest experience for a selected household.
- Provide understandable states for an invalid/revoked link, disabled guest access, cancelled function, or unavailable stream.
- Do not expose planning navigation or other households' information.
- Do not require guest login or install prompts to complete core guest actions.

**Acceptance:** An email link opens the correct wedding, exposes only that household's invited function information, and permits only that household's RSVP updates.

### FR-13 — Shared photo gallery and venue QR

- Let planning members and guest-link holders view and upload photos.
- Generate a downloadable venue QR code that opens a separate gallery-only access link.
- Gallery-only access permits viewing and uploading photos; it cannot read household information, access RSVPs, or grant planning access.
- Treat the gallery as a shared wedding-wide space for all authorised guest/gallery links. Function albums organise photos rather than creating separate household-specific photo permissions.
- Support basic function/general albums, thumbnails, and an enlarged photo view.
- Publish successful uploads immediately; no approval queue.
- Let admins and organisers remove any photo. Guests cannot remove others' photos or manage albums.
- Support common image formats, including JPEG, PNG, and WebP. Unsupported formats receive clear guidance; video uploads are rejected.
- Enforce configurable file-size/storage limits and show upload progress, success, and failure.
- Let the planning team revoke/regenerate the gallery link; replacing it also requires an updated QR code.
- Keep a basic viewer in scope; bulk downloads, video processing, facial recognition, and advanced image editing are deferred.

**Acceptance:** A guest scans the QR code, uploads a valid photo without signing in, and sees it in the gallery. That QR session cannot submit any household RSVP. A removed photo is no longer available through guest views.

### FR-14 — External live streaming

- Let admins and organisers attach an external stream URL to a function.
- Support an embedded player for explicitly supported providers; otherwise offer a clear external viewing link.
- Show stream access only within the relevant invited function's guest view.
- Validate URLs and do not accept arbitrary embed scripts.
- Display the planned function time and a useful state when the stream is unavailable.
- Permit replacing the URL with an externally hosted recording after the function.
- Do not include broadcasting, video storage, recording, transcoding, or playback guarantees for third-party services.

**Acceptance:** An authorised guest can view a supported embed or open the external stream without a wedding-app account. The app cannot bypass any access requirements imposed by the streaming provider.

### FR-15 — In-app notifications

- Provide an unread indicator and notification list for admins and organisers.
- Notify a member when a task is assigned to them or their assigned task's due date changes.
- Notify other current planning members when a function's schedule/venue changes or it is cancelled.
- Link each notification to the relevant accessible screen and allow marking it read.
- Store notifications so they remain available after refresh and later login.
- Keep overdue-task indicators on the dashboard; no scheduled reminder engine is required.
- Do not add guest notification accounts, push notifications, a general activity history, or a full audit feed.

**Acceptance:** A recipient sees an unread notification after an applicable change, can open its target, and can clear its unread state. A notification cannot restore access to a wedding after membership removal.

## 7. Information architecture

### Planning area

1. Wedding selector and create-wedding flow; each wedding opens its dashboard after membership checks
2. Dashboard
3. Tasks
4. Functions
5. Vendors: saved records and discovery
6. Guests: manual household management, invitations, RSVPs, manual reminders
7. Guest website: content, theme, preview, guest-access controls
8. Gallery: photos, albums, gallery link, QR code
9. Notifications
10. Settings: wedding details, overall budget, membership controls according to role

### Guest area

1. Wedding welcome
2. Invited functions and venue information
3. Per-function RSVP
4. Shared photo gallery
5. Stream link/player within the relevant function

The gallery QR opens a restricted gallery view rather than the household guest home.

## 8. Product data and business rules

| Record | Purpose and relationships |
| --- | --- |
| User | Authenticated account; can belong to several weddings |
| Wedding | Independent wedding record with couple details, date, timezone, city, overall budget, theme, guest-access state |
| Membership | User + wedding + Admin/Organiser role |
| Membership invitation | Wedding, recipient email, intended role, pending/accepted/revoked state for joining its planning team |
| Function | Wedding, schedule, venue, guest instructions, cancellation state, optional stream |
| Task | Wedding, optional function, optional assignee, due date, priority, status |
| Vendor | Wedding, contact details, category, status, source reference, internal notes |
| Vendor/function association | Lets one vendor serve several functions |
| Household | Wedding, household/contact details, optional group |
| Household/function invitation | Specifies which functions a household can see and respond to |
| RSVP | One saved response per household/function invitation |
| Guest access link | Revocable household-specific or gallery-only capability |
| Email send record | Recipient household, invitation/reminder/update type, send status, timestamp |
| Photo/album | Wedding-owned gallery content, optional function album, stored image reference |
| Notification | Wedding, recipient member, relevant action/record, read state |

Key rules:

- Each wedding is an independent tenant. All wedding-owned records and media are scoped to that wedding, and access is enforced on the server.
- An authenticated account alone does not grant membership in an existing wedding. Access checks use membership and role for the requested wedding, or the wedding-scoped capability of a valid guest link.
- Household links identify households internally while the visual guest experience remains shared.
- A person possessing a valid guest link can use its permitted features. Link-only access cannot verify which family member is holding or forwarding it; revocation is the MVP control.
- The shared gallery is broader than household-specific function invitations, by design. It never reveals internal planning data or other household responses.
- Counts are stored per household/function. Totals must not multiply a household response across functions it has not answered.
- Invitations and RSVPs are different states: sending an email does not imply attendance.
- UI language is English; names and content should support Unicode characters.

## 9. Quality requirements

### Usability and accessibility

- Core planning and guest journeys work on phone, tablet, and desktop layouts.
- Forms have clear labels, useful validation, keyboard support, and visible focus states.
- Do not rely on colour alone for RSVP, task, notification, or send states.
- Support English status messages and plain-language error recovery.
- Use pagination or incremental loading for long guest lists and photo galleries.

### Access and data handling

- Enforce permissions on the server/data layer, including image access; hiding a button is insufficient.
- Use unpredictable guest-link tokens, revocation checks, and scoped upload permissions.
- Keep passwords and service credentials out of client-visible data; use appropriate password handling or a suitable authentication service.
- Apply validation and request/upload controls to public link endpoints.
- Apply a simple application-owned API rate limit per client IP using shared MongoDB counters, returning HTTP 429 when exceeded.
- Avoid exposing guest tokens to analytics or unrelated third parties. Treat copied links as access credentials.
- Ask for confirmation before deleting a wedding or substantial related records.
- Keep the wedding's guest content unavailable to unrelated users and invalid links.

### Reliability and performance

- Save planning changes, responses, photos, and notification read states durably across sessions.
- Test a representative wedding with approximately 500 total attendees and several functions. Household record volume depends on how those attendees are grouped.
- Core lists, filters, and saved RSVP submissions should normally complete within 2 seconds under the representative test dataset, excluding external-provider delays. This is a target to validate, not a measured result.
- Prevent repeated submissions from creating duplicate RSVPs, vendor saves, or email sends.
- Preserve user-entered form content after recoverable errors where practical.
- When discovery, email, uploads, or streaming fail, show a truthful status and keep unaffected planning features usable.
- Automated background sending is outside scope. Newly saved data and notifications must appear on refresh/navigation; live collaborative updates are optional.

## 10. Integration boundaries

| Integration | Required behaviour | Failure/fallback |
| --- | --- | --- |
| Email service | Account/membership emails and explicitly triggered guest invitations, reminders, and updates | Clear failure/retry; copy household link where suitable |
| Google-based listings | Basic vendor search by selected location/category | Manual vendor entry remains usable |
| Image storage | Durable uploads and permission-aware viewing | Upload error/retry; no false success |
| Streaming provider | Supported embed or external link | Open external link or show unavailable state |
| QR generation | Produce an image encoding the gallery-only URL | Copy gallery link if QR download fails |

Providers, credentials, quotas, retention policies, storage limits, deployment, and framework selection belong in technical planning. Provider terms and embed capabilities must be verified during that work. The PRD does not select a technology stack or promise zero operating cost.

## 11. Out of scope and later phases

The following are excluded from the MVP:

- Guest/household CSV or spreadsheet import/export and related import validation tools.
- Separate document storage, contracts, receipts, and vendor attachment management.
- A detailed wedding-day timeline with minute-by-minute activities, setup deadlines, and vendor arrivals.
- Itemised budgets, actual expenses, vendor quotes, advances, balances, and payment processing.
- Travel, hotels, accommodation assignments, transport, and pickups.
- General activity history or audit feed.
- Automated/scheduled guest reminder campaigns, WhatsApp integration/share shortcut, SMS, and push notifications.
- Multiple invitation designs or personalised invitation content.
- Guest accounts, OTP verification, individual guest profiles, meal preferences, and seating plans.
- Video uploads, photo approval queues, bulk media downloads, and advanced media tools.
- Native live broadcasting or recording infrastructure.
- Vendor self-registration, in-app reviews, booking, commissions, and marketplace payments.
- Professional planner portfolios spanning client projects, monetisation, and business analytics.
- Additional interface languages, native mobile apps, and full offline operation.
- AI planning assistants, complex task dependencies, and a comprehensive ceremony-template library.

Later phases may add these selectively after the core workflows are complete. Documents and the detailed wedding-day timeline are explicitly deferred, rather than omitted from the long-term concept.

## 12. Suggested implementation order

These are development increments within the agreed MVP, not separate feature commitments or delivery-date estimates.

1. **Access foundation:** Accounts, wedding creation/selection, wedding-scoped invitations and memberships, tenant isolation, role checks, and simple API rate limiting.
2. **Planning workspace:** Settings, functions, tasks, overall budget, saved vendors, and dashboard.
3. **Invitation workflow:** Manual household management, per-function invitations, unique links, RSVP, email sending, and manual reminders.
4. **Guest experience:** Website themes, preview/access controls, photo gallery, venue QR, and external streaming.
5. **Integration and completion:** Vendor discovery, in-app notifications, failure states, accessibility, representative-data checks, and portfolio walkthrough.

## 13. MVP release acceptance

The MVP is complete when the following journeys pass against persisted data, rather than only static demonstrations:

1. A signed-in user creates a wedding, becomes its first admin, and invites a partner admin and organiser.
2. An invited organiser signs in, joins only the invited wedding, and edits a function.
3. A user can switch between weddings they belong to, while requests for another wedding's records, media, or guest responses are denied.
4. A removed organiser loses access on subsequent requests, and the final admin cannot be removed.
5. The team creates several functions across multiple days, assigns tasks, and sees accurate dashboard progress.
6. A saved vendor can serve more than one function, and discovery has a usable manual-entry fallback.
7. A planning member can manually add, edit, search, filter, and remove households and assign different function invitations.
8. An organiser previews and sends an invitation email, sees its actual send status, and can retry a failure.
9. A guest opens a household link without login and cannot access another household or an uninvited function.
10. Different per-function RSVP counts save correctly, can be edited, and produce accurate totals without duplicates.
11. An organiser records a phone response and manually sends a reminder only after choosing to send it.
12. The same guest website theme applies across households while invited function visibility differs correctly.
13. A venue QR grants gallery viewing/upload access without RSVP or planning privileges.
14. A valid photo appears without approval; unsupported files fail clearly; a planning member can remove a photo.
15. A permitted guest can watch a supported stream/embed or follow the external viewing link.
16. In-app notifications persist and lead only to records the recipient may access.
17. Revoking links, disabling guest access, cancelling a function, and deleting a wedding have the specified effects.
18. Core mobile/keyboard journeys and representative-scale lists work without layout or data-loss failures.

## 14. Portfolio evaluation

Success for this project is a convincing, usable demonstration of end-to-end wedding planning, not acquisition or revenue.

Evaluate the finished app by whether a reviewer can:

- Set up a sample wedding and delegate planning work without developer assistance.
- Explain the difference between admin, organiser, household-link, and gallery-only access.
- Complete an email-to-RSVP guest journey without creating a guest account.
- See correct per-function headcounts and task progress from saved records.
- Use photos, QR access, vendor search, and external streaming with truthful integration states.
- Understand failure states and recover without losing entered information.

Use clearly labelled fictional demo weddings and test email recipients for the portfolio. This PRD specifies product behaviour; it does not authorise sending invitations to real guests during development.

## 15. Decision status

The product name is confirmed as ShaadiSorted. The MVP supports multiple independent weddings in one deployment, with household-specific invitation links, one shared gallery link/QR per wedding, and simple application-owned API rate limiting. Two admins is the usual creator/partner setup, with no hard admin cap. The [implementation plan](implementation-plan.md) records this approved decision and the remaining decisions that must be resolved before implementing their dependent behaviour. The accompanying system design document records the approved architecture direction. Visual design, sending-domain setup, Google integration billing, and operational limits can be settled during implementation without expanding the MVP.

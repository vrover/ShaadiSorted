# Household/Guests design review — 29 November 2026

Visually reviewed all 12 requested screen exports from Stitch project `17717834806444666789`. Checked against the supplied household-management prompt and PRD FR-08. Screenshot review only; no browser/computer-use testing, HTML interaction verification, remote edits or application implementation.

## Sources

| Screen | Source ID |
| --- | --- |
| Guests — Desktop — Populated | `b03e49e1ce794f069c25bb77d8fcd659` |
| Guests — Desktop — Function Filtered | `1efee84a33e342bd9f4446c4ec280be6` |
| Guests — Desktop — Empty and No Results | `6e758efbe9cc44efa7a83725779c57d1` |
| Guests — Mobile — Populated | `72e851e68ff34f12a51c9f6517510711` |
| Add Household — Mobile Full Screen | `d48433a12e834c8896bb143e001cf034` |
| Add Household — Desktop Drawer | `c589889ad15845be92bbcafc58bd141c` |
| Edit Household — Desktop Drawer | `687f267518694c2693a58fd8f74e7b64` |
| Household Details — Desktop Drawer | `cec118512ef246b6807cbe6a6b80bb68` |
| Guests — Validation, Saving, Failure and Conflict | `5db77528a2754246a59a7a2678da71e3` |
| Household Details — Mobile Full Screen | `09a73ca68ba9494f8c832e1f03100431` |
| Guests — Unsaved Changes and Delete Confirmation | `89e5fae8963c43b99d15f3afc599e422` |
| Function Details — View Households Navigation | `92c8b919fcf04f5899b3602933d7ce26` |

## Reusable direction

- Desktop household table, visible search/group/function filters, applied-filter chips and common View details/Edit actions.
- Desktop Add/Edit/Details drawers and mobile full-screen forms/details, aligned with the existing app's shared drawer routes and back navigation.
- Required household/display name and primary contact name; optional email, phone and one free-form group label with suggestions.
- Explicit per-function invitation selection, a No functions selected state, function-detail links and a contextual View households link from Function details.
- The useful core of the discard/delete confirmations, after shortening the copy.

## Corrections

1. Reuse the actual app logo, planning header/sidebar and shared action components. The exports show broken logo alt text, invented Lead Planner labels, future navigation and milestone cards. Remove these additions, duplicate plus signs and invented household reference codes.
2. Use compact sans-serif record titles and smaller row/card spacing. Reduce oversized headers and empty-state decorations. Contact text should wrap rather than truncate; all forms need a full-height scrollable drawer with room for the footer. The Add desktop screenshot shows only the first fields in a short floating panel; the Edit desktop screenshot cuts off later content. Match the existing shared drawer rather than copying these dimensions.
3. Remove CSV Import/Template, attendance/individual guest totals, RSVP percentages/statuses, sent-message counts, dietary preferences, seating, transport/room/gift planning, stock photos and WhatsApp dispatch/reminder controls. These violate the requested initial slice, and several are outside the MVP entirely. Adding a household or selecting functions must not send messages.
4. Keep the household/primary contact names required and email/phone/group/function selection optional. A blank email is valid; a nonblank invalid email produces an error. Group is a label, not a custom access role or family-side workspace. Avoid envelope-printing/official-title claims.
5. Preserve the explicit rule: zero selected functions means invited to none. No Wedding-wide option, implicit invitation to all functions or automatic inclusion of future functions. Cancelled functions need clear status, without inventing automatic merges or a Master Timeline. How cancelled-function selections are managed must follow the approved API/lifecycle contract at implementation, not a disabled checkbox in a screenshot.
6. Remove Verified phone/contact badges, Full household access claims and guest portal sync text. Selecting eligibility does not activate a guest capability. Show saved contacts and selected functions without claiming verification, sending, guest access or attendance.
7. Reconcile sample data: desktop says six households while mobile says four active and All (6); households' contact/group/function selections change across views, and the filtered list adds a Mehendi invitation to a previously uninvited household. Counts must describe actual displayed households. Use actual wedding-zone dates/weekdays instead of the inconsistent sample weekday labels.
8. Treat validation/saving/failure/conflict as states of the same form. The screenshot for that combined screen visibly shows validation only; the other states are not visually confirmed. Use existing form patterns for saving lockout, retained input, explicit uncertain-request recovery, stale-save blocking and Load latest details with a replacement warning. Remove state dashboards/toggles, concurrent-editor/network telemetry, browser-cache/zero-loss guarantees and audit-trail claims. No new persistence or merge/force-save workflow is authorised by a specimen.
9. Keep concise discard/delete dialogs. Remove RSVP/headcount/dietary edit descriptions and fictitious deletion logs. Household deletion must preserve functions/tasks/vendors, with household-owned dependency handling accurately matched to the implemented lifecycle.
10. From Function details, add only the scoped View households navigation beside View tasks/View vendors. The supplied reference invents a detailed run-sheet, guest preview lists, capacity, RSVP analytics, photos, embedded map and transport logistics; do not expand Function scope. The destination should visibly apply the selected-function filter and support clearing it.

## Recommendation and boundary

The list/filter/drawer patterns are sufficient to proceed with a corrected implementation after owner authorisation; another Stitch round is optional. Apply the corrections using the app's existing compact controls, record actions and detail/edit drawer components. Household records and function eligibility are the proposed initial slice; secure guest-link operations, RSVP and household email remain later work. Resolve applicable API/lifecycle and creation-retry policies before implementing those behaviours. This review approves no new functionality or retention policy.

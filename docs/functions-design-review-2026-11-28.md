# Functions design review — 28 November 2026

Reviewed eight screenshot exports through Stitch MCP in project `17717834806444666789`. Visual review only; no HTML behaviour, accessibility, or application workflow testing.

## Sources

- ShaadiSorted — Functions — Desktop — Empty: `a88a634e54a545fd9b9cd377ca8e4063`.
- ShaadiSorted — Functions — Desktop — Populated: `c9b156f3cb164c6eb74f7edd01a0a183`.
- ShaadiSorted — Functions — Mobile — Populated: `e4d2d8a8fbf047fd841cea36885d2065`.
- ShaadiSorted — Add Function — Desktop: `6e8c284821ec4f0480962c551dfdaf1b`.
- ShaadiSorted — Add Function — Mobile: `17ce7aed70834bf2b3427012d02258cc`.
- ShaadiSorted — Function Details / Edit — Desktop: `2e3c2b8a41394c9785b91b668c5630f9`.
- ShaadiSorted — Function States — Cancellation and Deletion Confirmations: `37d17e2764b044e3903d09675036d9a3`.
- ShaadiSorted — Function States — Validation, Save Failure and Conflict: `b6822cb9e00d449a85915a32d70d2307`.

## Implementation recommendation

Reuse the chronological date groups, status filters, compact mobile cards and grouped form (details, schedule, optional venue, additional details). Keep required custom name/start, optional end with overnight support, wedding timezone label, and distinct guest instructions/internal notes. No additional Stitch pass is needed if these corrections are approved for implementation.

- Reuse the application's working header/logo/sidebar. Stitch headers have broken logos and compressed switchers; do not import them. Only expose implemented navigation destinations.
- Use compact text-based function cards without stock photos, order IDs, locked itineraries, stage-operation sync claims or venue confirmation badges. Reduce excessive empty-state whitespace and duplicate Add actions.
- Match approved name length of 120 characters rather than the form's 80. Use consistent examples across desktop/mobile and derive correct weekday labels. Keep manual venue/map entry. Replace invented ShaadiSorted-hosted stream examples with external HTTPS examples; do not claim a configured URL proves a live/secure stream.
- Details should display only saved fields. Remove export, co-host assignments, hierarchy, percentage progress, embedded maps, auspicious-time calculations, pause/archive states and timeline/audit-log claims. Internal notes remain planning-only.
- Cancelled functions remain identifiable and available to eligible guest schedule projections, while excluded from active RSVP prompts/counts. Remove the list's claim that cancellation always hides a function from guests. Do not invent automatic task archiving or vendor contract-review status changes. Any restore operation needs to follow the reviewed API contract rather than design copy.
- Confirmation specimens contain usable core text: cancellation preserves records and stops RSVP submissions; deletion removes the function/response records while preserving independent tasks/vendors and removing associations. Ship concise dialogs, not specimen/policy pages; omit seating charts, fictional association counts and unsupported guarantees.
- Render validation/saving/failure/conflict as states of the same form. Remove category, expected-headcount, file uploads, local-cache persistence claims, automatic retry countdown, internal transport details and zero-data-loss promises. Keep current form input on failure. Conflicts block stale saves and offer explicit Load latest details; no merge/force-save controls.

This review does not implement Functions or approve dependent tasks, vendor, guest or notification workflows. Confirm the authorised functional slice and creation replay semantics before implementation.

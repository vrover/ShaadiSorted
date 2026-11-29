# Wedding dashboard design review — 28 November 2026

Reviewed all seven screenshot exports through Stitch MCP in project `17717834806444666789`. This is a visual/design review, not approval to implement the full planning milestone. HTML behaviour and interactive accessibility were not tested.

## Screens

- ShaadiSorted — Wedding Dashboard — Desktop — Populated: `52a75fb5cd844ac59c988afb69a41839`.
- ShaadiSorted — Wedding Dashboard — Mobile — Populated: `16ce40ccd04c46158d847478712f04a6`.
- ShaadiSorted — Wedding Dashboard — Mobile — Empty: `bcd5bfc3d7cf4d50bd740b9e556e0884`.
- ShaadiSorted — Wedding Dashboard — Desktop — Empty: `8c640c074ad04940969edfaaa1f8e463`.
- ShaadiSorted — Wedding Dashboard — Loading and Error States: `a6a5a295ac4e48e181b64dc6f6baeb3f`.
- ShaadiSorted — Workspace Header — Account and Wedding Switcher States: `a3dc6841b2254f9fb17939b9ca8c986d`.
- ShaadiSorted — Workspace Navigation — Mobile Drawer: `8936d13a95434da5b000aafb6dd55ef2`.

## Assessment

Keep the warm ivory/aubergine/brass palette, editorial headings, desktop sidebar, settings subgroup, upcoming-function cards, assigned-task list and per-function response sections. The set needs corrections before being used as the implementation reference.

- All headers show broken logo images; desktop alt text consumes most of the header and crushes the wedding switcher. Use the existing horizontal logo with bounded dimensions and a compact mobile fallback.
- Mobile adds Overview/Timeline/Budget/Vendors/Guests bottom navigation that conflicts with the requested drawer and introduces unsupported destinations. Retain the shared Dashboard/Functions/Tasks/Vendors/Guests/Guest website/Gallery/Settings structure. The exported drawer is visibly cut off before its links; provide a complete scrollable drawer with close control and wedding switching.
- Mobile budget adds Target ₹25L and 60% of planned allocation. Remove both; the single overall estimated budget is ₹15,00,000. Missing budget remains Not set.
- Counts and terminology differ: desktop has four functions while mobile has three; countdown is 364 days in the main view and 48 days in the sidebar, including a blank-date draft. Use one coherent example date/count dataset; omit countdown without a date. Label progress Tasks consistently, not Milestones or Execution tasks.
- RSVP bars appear to mix confirmed people with declined/pending households. Separate confirmed people from household response counts; label declined and awaiting units explicitly. Any stacked response bar must use households consistently for every segment.
- Desktop empty state is too tall and repeats Add function and wedding-details actions. Reduce empty-card height, remove promotional filler, and use one primary action per section. Remove the false autosave claim and reminder wording.
- Remove role-editing claims and invented Lead Planner/relationship profile fields. Use Admin/Organiser. Keep team invitations Admin-only. Account menus should not introduce unapproved profile settings or notification preferences.
- Loading/error screen substantially deviates: remove offline storage/cache controls, zero-data-loss guarantees, live syncing, endpoint text, disbursements, contracts, logistics maps and invented operating statuses. Retain the same dashboard layout with simple skeletons and a failed section containing a plain message and Retry; no invented totals.
- Header-state screen should use the same dashboard behind its menus, without master itineraries, concierge, venue accommodation or combined wedding attendance statistics. Show account and wedding menus separately, anchored to their triggers.

## Recommendation

Request a focused correction pass, particularly for the header, mobile drawer and loading/error states. The overall composition is reusable; no full visual redesign is needed. Implement only authorised functional slices, using saved data and exposing actions when their features exist.

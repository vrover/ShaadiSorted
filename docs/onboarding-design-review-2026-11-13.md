# Onboarding design review — 13 November 2026

**Implementation follow-up:** The owner approved using the revised compositions with the corrections below and retaining minimal wedding-creation request records indefinitely. Draft onboarding is now implemented and verified; see [project status](project-status.md). The review sections below preserve the observations and recommendations made before that approval and implementation.

## Initial review

Reviewed the current screenshots and HTML through Stitch MCP in the [existing project](https://stitch.google.com/projects/17717834806444666789). This is a design review; no Stitch screens or application behaviour were changed. The recommendations below are not approved product decisions.

## Screens found

| Screen | Stitch screen ID | Review scope |
| --- | --- | --- |
| ShaadiSorted — Your Weddings — Empty | `2913a89d5bc2436b93d458507580b683` | Desktop screenshot and HTML, including its creation modal |
| ShaadiSorted — Create Wedding | `eb366b32c4734e6abe2702ff830aae75` | Desktop screenshot and HTML, including loading/error/uncertain-outcome prototype states |
| ShaadiSorted — Your Weddings — Populated | `0724b9827481405ea90c6358e0675aab` | Desktop screenshot and HTML, including filters and its creation modal |

No separate Wedding Created confirmation or onboarding mobile screens were listed. The existing Mobile Planning Dashboard is a different feature; responsive HTML classes alone do not prove the new onboarding layouts at mobile widths.

## What works

- Editorial headings, Newsreader/Plus Jakarta Sans typography, calm cards, and the central creation form fit the broad visual direction.
- Separate partner names, optional city/date, undecided-date control, and a default India time zone fit draft creation.
- The creation screen explains that the creator becomes the first Admin and that guest access starts disabled.
- Missing-name/city/date fallbacks on the populated selector are useful.
- Loading, retained-input service failure, and uncertain-outcome designs are useful references for real application states.

## Recommended corrections

1. **Restore approved branding.** The screenshots show a broken logo image with long alt text, a second ShaadiSorted label, and a Wedding Sanctuary subtitle. Use the existing horizontal logo once. Replace the generated blush tokens (`#FFF7F9`, `#F7EBF0`, etc.) with the approved ivory tokens (`#FAF7F2`, `#FFFDF9`, `#F2EBE3`) and primary `#56354A` from [design guidelines](design-guidelines.md).

2. **Use one creation route.** Both selector screens open additional creation modals rather than the designed Create Wedding page. The empty modal requires combined couple names and accepts a free-text month/year; these conflict with optional separate names and a nullable exact calendar date. Route both Create actions to the full creation form and permit an incomplete draft. Use the same Open wedding behaviour for incomplete and named drafts; make any Continue setup destination explicit if retained.

3. **Keep identity and wedding roles separate.** Remove the global Bride & Host identity and Admin (Creator)/Organiser (Family) embellishments. Show the signed-in person's real display name, and Admin or Organiser per wedding card. Admin access is not restricted to couples. Joining guidance should say an Admin can send an invitation to the person's email, rather than requesting a general organiser invite link from a bride/groom. Additional Admins remain supported.

4. **Remove unsupported promises and unrelated additions.** The creation screen claims a 256-bit encrypted wedding repository, full revision history, and automated reminders/vendor confirmations. These are not supported onboarding capabilities; activity/history and automated reminders are excluded from MVP. Use the concrete statement: “Your wedding starts as a draft. Guest access stays off. Creating it does not send invitations.” Avoid absolute privacy claims, vendor timelines, professional-planner positioning, and placeholder concierge/security/guide links. Remove the prototype-state controls, Step 1 of 1, and technical workspace labels from production presentation.

5. **Simplify wedding cards.** Remove the contradictory Active Draft status. A newly created wedding is Draft. Keep cards to names/fallback, city, date, wedding-specific role, and Open wedding. Ceremony/household totals, last-updated/activity snippets, role filters/counts, and countdowns are unnecessary for this creation/selection slice. Fictional content is acceptable in mockups but must not become seeded application data or fabricated saved metrics.

6. **Tighten form details.** Start with empty name/city/date inputs; fictional values in mockups are not production defaults. Do not restore the hard-coded 2025 date when an undecided date is unchecked. Keep a single overall wedding date; individual functions can later have their own dates. City is optional plain text bounded by length, not a destination-provider lookup. Use region time-zone values such as `Asia/Kolkata`, not ambiguous `IST`/`EST`/`GMT` abbreviations; user-facing labels can be friendly location names.

7. **Finish the journey and mobile references.** Add the restrained Wedding Created confirmation with Draft status, name fallback, Open your wedding, and Your weddings. Add 375px versions of the empty selector, creation form, populated selector, and confirmation. Ensure long names, stacked fields, visible labels/focus, and errors fit. The error examples should be separate variants rather than a permanent state-switch toolbar. In an uncertain outcome, preserve the form and provide Your weddings navigation; the export's timed “Verified: No duplicate created” alert is only a demo and cannot establish an actual result.

## Recommendation and implementation boundary

Use the current screen compositions as a starting point after the corrections above. The most material design gaps are inconsistent creation entry points, unsupported copy/roles, and the missing confirmation/mobile views.

Review did not test a working browser prototype, keyboard behaviour, responsive rendering, database calls, or persisted creation. Screenshot and source inspection do not establish those outcomes.

The [implementation plan](implementation-plan.md#material-decisions-still-open) still requires an agreed durable creation-key/tombstone retention policy before implementing the promise that retries cannot recreate a hard-deleted wedding. This is separate from approving the visuals. Guest preview, publishing validation, and task reassignment remain later open decisions.

## Revised-set review

Fetched the updated project listing, screenshots and HTML after the owner ran the correction prompt. Stitch retained the original screens and created new copies with identical titles. Use these revised source IDs to distinguish the reviewed versions:

| Screen | Desktop ID | Mobile ID |
| --- | --- | --- |
| Your Weddings — Empty | `c1dadfbc914a44c2ae80a8561eb0432a` | `93c557b4179b44b6b3fd3c6f346df7ea` |
| Create Wedding | `bb57d278fc014611a285256221eada2b` | `a31d7e2f526943af8b43db842861f5aa` |
| Your Weddings — Populated | `5f32d7d21d044df79cc3898c76d65c73` | `9d20f08b784e437eb291ccbf71ad1bba` |
| Wedding Created | `70f93ae14dd14d0e9d6c31a44a777a32` | `ecb90b8a8fef46a18516c0c780c261bf` |

### Corrected

- All eight screenshots/HTML references are now present. Mobile exports are 780px-wide image assets; this does not prove a working layout at exactly 375 CSS pixels.
- Approved ivory/surface/recessed tokens appear in every revised export; the former blush tokens are absent. The horizontal logo renders in the main headers.
- Global Bride & Host and Creator/Family role suffixes are removed. Cards have Admin/Organiser and Draft badges with city/date/name fallbacks; old metrics/activity/filter controls are removed.
- New selector references identify the dedicated creation destination and no longer include alternative creation modals.
- Names, city and date start empty. Regional time-zone values and the function-time explanation are corrected; the hard-coded 2025 date restoration is removed.
- Draft/guest-off/no-invitation copy and uncertain-outcome guidance are present. The old encryption/history/reminder/vendor-confirmation claims are removed.
- Desktop/mobile confirmation screens show the names, Draft, guest-access-off explanation and the two main destinations.

### Remaining corrections before production behaviour

1. **Allow the completely empty draft on mobile as well as desktop.** Mobile source explicitly rejects submission if both names and city are blank, despite Optional labels. Its validation message requires one partner name or city. Remove that condition. Date validation should require a valid calendar date only when supplied; the desktop error's word “upcoming” adds an unapproved future-date restriction. Neither leaving date blank nor the undecided checkbox may make names/city required.

2. **Remove demo controls and use real completion states.** The desktop Simulate Statuses and mobile State Simulation Suite remain visibly included. Keep their useful layouts as separate design variants. Prototype scripts still generate success after timers, and the mobile text implies redirecting directly to the dashboard while desktop resets the submit button. Real completion must come from the creation result and lead to the designed confirmation, whose Open your wedding button opens the dashboard. Keep entered data and the existing honest uncertain-outcome guidance on ambiguous results.

3. **Remove newly invented capabilities and status claims.** Mobile creation adds Guest Tiers, VIP coordination and itinerary language; desktop confirmation adds seating and wardrobe cues. These are outside this slice and the stated MVP boundaries. Mobile confirmation's Private preview active/Hidden and Wedding profile initialized/Ready rows are unnecessary operational assertions; staff preview is still an open later decision. Retain the agreed confirmation content. Replace “visible only to you until you invite guests” with the guest-access-off statement, since planning-team membership is independent of guest access.

4. **Keep presentation consistent and bounded.** Use the shared horizontal-logo/account header consistently. The mobile populated screen adds a separate Account Settings destination and a different sample identity; no new account-settings feature is authorised here. Remove the invented support email/Need assistance link. Use current-year footer copy. Plain tonal wedding-card placeholders fit this slice without requiring cover uploads or stock-photo selections; one generated desktop thumbnail even contains another UI screenshot. Stock hero imagery and soft colour glows also depart from the existing restrained visual guidelines.

5. **Preserve the main improvements.** Keep the simpler card metadata, genuine missing-data fallbacks, blank form defaults, region time zones, clear Draft state, dedicated create form, confirmation and mobile stacking. Examples must remain mockup content, not seeded saved records.

Recommendation: proceed with the revised compositions as the visual reference after owner agreement to these corrections; they can be applied during implementation without another full design-generation cycle. The creation-key retention decision remains a separate prerequisite. No application implementation or remote Stitch edits were performed during this review. Link/content checks apply; no application tests/build or live prototype interaction were run.

## Implementation follow-up

After the review, the owner approved the corrected compositions and the [permanent creation-record policy](implementation-plan.md#authorised-onboarding-and-retained-creation-keys-13-november-2026). The application now uses the shared warm-ivory branding, optional blank draft form, dedicated creation route, real confirmation and membership-scoped wedding cards. Prototype controls, unsupported capability claims, sample records and stock photos were omitted. Regional time zones and valid past dates are supported.

Creation is atomic and uses retained, creator-scoped request keys. The browser preserves the original input/key after an uncertain response and retries only on explicit action. Isolated Atlas tests cover rollback, concurrent retries, access checks and replay after deletion. Desktop/mobile browser verification covered the full journey and a deliberately dropped successful response; a date-toggle issue found during QA was fixed and saved-date persistence rechecked. See the [verification record](project-status.md#verification-record) for actual checks and remaining scope. No remote Stitch edits were needed.

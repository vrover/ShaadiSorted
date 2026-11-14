# Wedding settings design review — 13 November 2026

Reviewed seven screenshots and their HTML exports through Stitch MCP in the [ShaadiSorted project](https://stitch.google.com/projects/17717834806444666789), against the owner's settings prompt, [visual guidelines](design-guidelines.md), PRD FR-02 and the settings API contract. This review does not authorise or implement settings development.

## Sources

| Screen | Stitch screen ID |
| --- | --- |
| Wedding Settings — Desktop | `6d01c4b8c2d14fd28a6d6618e638b842` |
| Wedding Settings — Mobile | `9a2fc9d1ef3d44c296704655ec5f90a8` |
| Validation Errors | `a10dc0f08064439f9804acc4a7d0ef14` |
| Saving | `b18772ada3584e11879585f9ad1e62ec` |
| Save Success | `ac8b14fd4b464ec9bd0ab3ae71fcb9c6` |
| Service Failure | `613505b01a7a46969c1b8dd2ed2165d8` |
| Conflicting Edits | `c65d3a11f5bf4ba7a68d34e0dc1c1342` |

Desktop assets are 2560px wide and the mobile asset is 780px wide. These export dimensions do not establish rendering at 1440/375 CSS pixels. Only the base mobile screen was found; the five state variants are desktop references.

## Assessment

The base desktop/mobile compositions are suitable references: restrained editorial headings, horizontal logo, a focused form, logical grouping, separate partner names, city/date/region timezone, introduction, one overall INR estimate, explicit save/cancel and a draft/guest-off/no-invitation notice. The desktop Optional labels are particularly useful.

The five state variants substantially change the page and product. Rebuild those as the same base form with only the relevant state treatment changed. Their current extra fields, marketing claims and technical panels are not requirements.

## Corrections

1. **Keep one stable form in every state.** Preserve the four sections and all fields, including time zone, introduction and Date undecided. Several variants omit these, rename the page or substitute celebration headlines and expected guest counts. A saving/error/success state should not change the editable data model or navigation.

2. **Restore the optional draft rules.** The validation variant marks names, date and budget required, adds a letters/spaces/hyphens-only name rule and requires a positive budget. None is approved. Blank fields remain valid, the budget is optional and non-negative (zero allowed), valid past dates are accepted, and names should use the existing bounded free-text rules. Use actual limit/calendar/negative-budget examples. Keep the 4,000-character introduction limit, without invented printing-compatibility reasons. INR is fixed; remove currency/FX controls.

3. **Remove invented capabilities.** Remove committed allocations, budget headroom/category calculations, vendor contracts/taxes, venue management/locks, tiers, guest counts/imports, invitation dispatch schedules, concierge contacts, public custom handles, stock destination photos, live collaborator panels and extra Owner/Co-Owner/Lead Bride/Planner roles. The one overall estimate and current user's identity are sufficient. Both wedding Admins and Organisers may edit details.

4. **Make state copy truthful.** Remove autosave, local-browser-storage guarantees, multiplayer sync, cloud ledger, field-lock and timed-success claims. Save only on explicit submission; show success only after the real result. Use a short saving indicator, retained-input error and concise success acknowledgement. Service failure should not show fake endpoints/traces or label a 503 as a gateway timeout. Avoid promising that an ambiguous save definitely made no changes. No automatic retries are authorised.

5. **Simplify conflicting edits.** Keep the useful conflict explanation, retained current input, paused save and explicit Load latest details action. Clearly warn that loading replaces unsaved edits. Remove invented editor identities/times, live status, per-field adoption and side-by-side merge tools. The HTML currently replaces fields with hard-coded examples; this is a prototype, not a persisted conflict workflow.

6. **Align the base presentation.** Reuse the application's existing account header on mobile; its export instead has duplicate back navigation and an account menu whose identity is a couple name unrelated to the form. Restore Optional labels on mobile. Remove Concierge Support from the desktop footer. Replace generated background `#FCF9F4` and primary `#3E1F33` with the approved `#FAF7F2` and `#56354A`; retain explicit visible focus styles. Mobile source removes outlines and often changes only the background on focus. Drop static GMT/EST suffixes from regional timezone labels, since those regions observe daylight-saving changes.

The base draft-only introduction note is acceptable in this slice; any later active-wedding settings UI must reflect actual guest-access state rather than claiming content is always unpublished. Example names, amounts and dates remain design content, never seeded records.

## Recommendation and verification boundary

Use the base desktop/mobile compositions with these corrections. Another full design cycle is unnecessary for those layouts. If revising Stitch's state references, clone the base page and vary only banners, errors, disabled controls and action labels; do not generate unrelated settings pages.

All seven screenshots and HTML exports were inspected. Source inspection found timer-based save success in the base desktop and service-failure prototypes, plus hard-coded conflict replacement. These do not prove any API or database outcome. No live browser interaction, responsive/keyboard execution, application implementation, remote Stitch edits or database mutations occurred. Documentation link/content checks apply; application tests/build were not rerun for this review.

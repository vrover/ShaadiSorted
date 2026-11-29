# Vendors design review — 29 November 2026

Visually reviewed all ten screenshot exports through Stitch MCP from project `17717834806444666789`, against PRD FR-06 and the agreed manual-vendor design prompt. This is a design review only: no browser/computer-use testing, HTML interaction verification, remote edits or application implementation.

## Sources

| Screen | Source ID |
| --- | --- |
| Desktop populated | `340852538b754885a79c6ba98a506d6e` |
| Desktop filtered | `c179831505db443bb45b705c5ccb52cf` |
| Desktop empty/no results | `aea83d1aca3d4d0e91613717701ca8ed` |
| Mobile populated | `6c9120d54a6940099f914c693a0d711a` |
| Add desktop drawer | `6763236cb2004b7c9833e2ac5503a628` |
| Edit desktop drawer | `41cf1a2110674a14934c7bb7270c989f` |
| Add mobile full screen | `c61623ef304a42b7a55cae31edc39603` |
| Details desktop/mobile specimen | `a57934af692e490ca1454c0eef33af95` |
| Validation/saving/failure/conflict | `f87c38ff2a1446dcb023f66bbaec4887` |
| Unsaved/delete confirmation | `10dad0ff5c804fd58ac361dca4183965` |

## Keep

- Warm ivory/aubergine/brass direction, desktop table, visible desktop search/category/status/function controls, removable filter chips, compact mobile cards, and right-side desktop/full-screen mobile forms.
- Core business/category/contact/link/status/function-association/private-note sections. Phone/email can both be absent. Add defaults to Shortlisted; selected functions can be multiple.
- Clear detail/edit actions, explicit missing contact values and planning-team privacy. Core discard/delete confirmations are useful after shortening their copy.

## Corrections before implementation

- Use the application's actual logo/header/sidebar. Desktop screenshots show a broken logo/alt text and mobile uses tiny screenshot-like branding. Remove Lead Planner labels and concierge cards; expose only implemented navigation.
- Reduce oversized serif vendor titles and row/card heights to the compact interface typography already used in Tasks/Functions. Six rows should not require an excessively tall page. Remove duplicate plus signs, repeated Clear actions and large privacy/empty-state filler.
- Keep mobile filters directly discoverable, with no clipped status strip or oversized cards. The screenshot hides category/function controls under a disclosure. Preserve explicit category/status/function choices and readable contact information at narrow widths; avoid low-contrast placeholder/status text.
- Use exactly Shortlisted, Contacted, Booked, Cancelled everywhere. The Edit drawer substitutes Shortlist/Inquiry and omits some approved states; the state specimen introduces Deposit Received. Category examples must remain consistent, without converting all vendors into catering-specific forms.
- Wedding-wide means no explicit function associations, not automatic assignment to every current/future function. Make Wedding-wide and selected functions mutually exclusive. Vendor cancellation must not imply associated functions are cancelled; do not strike function names solely because vendor status is Cancelled.
- Rebuild the detail screen around saved business/category/status, contact/link fields, associated functions and private notes. Remove invented vendor IDs, descriptions as separate fields, menu curation, staffing, kitchen sync/production-sheet claims, tasting approvals, service-role metadata, moodboards/photos and follow-up/activity controls. Ordinary text in private notes does not authorise structured workflows for those concepts. Do not include viewport/specimen toggles in product UI.
- Remove contracts/invoices/GST matching requirements, quotes/rates, deposits, balances/payment schedules, guest allocations and financial-ledger references. They contradict FR-06 and the original prompt.
- Validation/saving/failure/conflict are states of the normal form, not a technical protocol dashboard. Remove local-cache/100%-preservation claims, mutex/HTTP/ETag explanations, invented editor/timestamp/field comparisons and Merge & Save. Preserve input, block stale saves and provide explicit Load latest details with a replacement warning. Uncertain creates need the approved API/retry policy; checking the list visually is not duplicate prevention.
- Keep delete copy to the actual vendor record/contact/notes removal and clearing its function associations; functions and tasks remain. Do not imply a vendor-to-task relationship, run-sheets, contract records or budget allocations. Discard confirmation does not need invented modification times or pending-field counts.
- Treat counts as actual scoped values. Avoid duplicate status tabs plus status dropdown unless they share one clear state, and do not ship static totals, page counts or sort controls unsupported by the implemented API. The populated screenshot's claimed alphabetical ordering does not match its rows.
- Desktop form screenshots clip later sections beneath the fixed footer. Ensure all associations/notes are reachable, footer space is reserved, controls have labels and keyboard support, and the dialog traps/restores focus. Screenshot review does not verify these interactions.

## Recommendation

The table/filter/drawer compositions are sufficient design references; another Stitch generation is optional. Adapt and simplify the details/state specimens using the existing application patterns and the corrections above. These corrections preserve the agreed manual-vendor scope; they do not authorise implementation or Google discovery. Creation-retry retention and other service choices must be resolved against the relevant specifications before implementing dependent behaviour.

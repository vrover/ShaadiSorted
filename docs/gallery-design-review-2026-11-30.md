# Gallery design and setup review — 30 November 2026

The owner narrowed the first gallery slice to signed-in wedding-team photo management and uploads, with local verification before an eventual commit/push and deployment. Guest sharing, gallery QR, guest sessions/uploads and RSVP remain deferred. The owner also requires no additional Cloudflare cost. That constraint needs resolution before enabling R2 traffic; it is not approval to accept metered overage risk.

## Stitch sources

Visually reviewed all four currently available gallery screenshots in project `17717834806444666789`, retrieved through Stitch MCP:

| Screen | Source ID |
| --- | --- |
| Planning Gallery — Desktop | `4e3a5e03a6e3479eb4c67e1d1bf3fc85` |
| Photo Viewer | `29bd4bb06c9b4c459eebc650af87beeb` |
| Upload Photos Drawer | `c19cbcfd381b40beafd596d811a9f40b` |
| Gallery Empty and Unavailable States | `ec7a612e3c9440d1a5826b987976028a` |

These are desktop references. No separate mobile or Manage Albums screens were present in this set. Screenshot assessment does not verify interactions or generated HTML behaviour. No remote Stitch changes were made.

## Reuse and corrections

- Reuse the album-filtered thumbnail grid, Load more pattern, enlarged viewer and right-side upload drawer with individual file progress/results. Keep the current app's actual logo, compact header/navigation, responsive spacing and accessible overlay behaviour.
- Remove pending-review counts: successful validation publishes photos automatically, with no approval queue.
- Remove live-sync, guest feeds, personal QR invitations, album audience restrictions, archive/backup guarantees, artificial staff roles and guest-website navigation for this team-only slice.
- Keep album selection visible and optional function associations organisational only. Do not invent photographer/guest/tag search, capture-date sorting or camera metadata that the data model does not support.
- The viewer screenshot has overlapping toolbar content and a mostly cropped image. Implement a straightforward image-first overlay with Close/Previous/Next and planning-only move/delete actions. Omit mode-switch, camera details, download and filmstrip/timeline extras from the first slice.
- Retain JPEG/PNG/WebP, 5 MiB/32-megapixel guidance and truthful file-level validation/network/recovery states. Remove ingestion-desk wording and any suggestion processing continues after the browser closes.
- Treat the combined empty/error screen as a design specimen, not a product dashboard. Render only the actual applicable state. Remove invented 25 GB tiers, 100 GB upgrades, RAW/video storage breakdowns, duplicate detection, archive downloads and engineering-desk controls.
- Adapt mobile forms/grid/viewer to existing application patterns. Additional Stitch screens are optional for this bounded slice; current references do not prove mobile behaviour.

## Cloudflare cost constraint

Read Cloudflare's current [R2 pricing](https://developers.cloudflare.com/r2/pricing/) and [spending controls](https://developers.cloudflare.com/billing/manage/spend-management/) on 30 November 2026. Standard R2 includes 10 GB-month storage, one million Class A operations and ten million Class B operations monthly; overages are billable. The documented blocking spending limits cover Workers and Durable Objects, not R2. Budget alerts notify rather than stop usage. Separate development and production buckets share account allowances; a Workers limit does not cap R2.

The owner-authorised Cloudflare dashboard inspection found no buckets, 0 B stored and $0 billable usage. No buckets, tokens, CORS settings, subscriptions or provider data were changed. Browser use was limited to Cloudflare configuration inspection, not application testing. No images were uploaded and no emails sent.

Conservative app admission quotas, bounded processing, small images, retry controls, private buckets and restricted credentials can reduce usage, but do not establish a provider-enforced zero-dollar ceiling. Signed URLs can be reused until expiry and other account usage/provider operations also matter. Asked the owner whether to keep live R2 disabled while preparing implementation, or explicitly accept residual billing risk for limited usage. The answer is pending; do not infer acceptance from activation of R2 or the request to configure it.

## Deployment preparation after the cost decision

**Subsequent setup:** the owner directed making the R2 changes after the cost explanation. Separate private Standard buckets and exact-origin CORS are now created and verified as recorded in [R2 setup](r2-setup.md). The earlier inspection/pending paragraphs describe the review checkpoint. Credentials await action-time confirmation; no app quota, budget alert or gallery traffic is enabled, and no hard zero-cost guarantee is implied.

Use separate private Standard development/production buckets and bucket-scoped credentials. Development CORS permits exactly `http://127.0.0.1:3000` and `http://localhost:3000`; production permits exactly `https://shaadi-sorted.vercel.app`. Never commit credentials: local values belong in ignored `.env.local`, deployed values in server-side Vercel environment settings. Public r2.dev/custom-domain access is unnecessary for the private-media design. Keep feature activation explicit, and verify local workflows before source delivery. No gallery application code, provider SDK, index migration, tests, commit, push or deployment was performed during this review.

# ShaadiSorted design guidelines

## Approved direction

The public homepage follows the warm editorial direction of the [ShaadiSorted Stitch project](https://stitch.google.com/projects/17717834806444666789), screen **ShaadiSorted — Homepage** (`327f77e7c7484de5818121c8d16f866a`). On 12 November 2026, the project owner selected **warm ivory** instead of the generated blush canvas and approved correcting the design's feature examples to match the PRD.

This is presentation guidance. The [PRD](shaadisorted-prd.md) governs product behaviour, and the [implementation plan](implementation-plan.md) governs milestone scope. The public homepage does not authorise implementing the features it introduces.

## Palette

| Role | Value | Use |
| --- | --- | --- |
| Canvas | `#FAF7F2` | Warm ivory page background |
| Surface | `#FFFDF9` | Light cards and panels |
| Recessed surface | `#F2EBE3` | Illustration surrounds and section accents |
| Primary | `#56354A` | Aubergine actions, headings, and focus outlines |
| Primary hover | `#44263A` | Hover/active action state |
| Main text | `#2B2529` | Body text |
| Secondary text | `#6B6065` | Supporting copy |
| Brass | `#AA8554` | Decorative details, markers, and monogram outlines |
| Dark brass | `#78582C` | Readable accent labels and small icons |
| Hairline | `#E6DDD4` | Dividers and quiet panel borders |

Use dark brass for small text; the decorative brass is too light for normal text on ivory. Keep visible keyboard focus. Do not use colour alone to convey state.

## Typography and composition

- Use **ShaadiSorted Horizontal Navbar Logo**, screen `77f71a0b5f234b50a91f14e87942ee39` in the same Stitch project, for shared navigation/account headers and the footer. The original 420×96 SVG is preserved in `public/brand/shaadisorted-horizontal-logo.svg`. Its React SVG component retains the original artwork, wordmark, and tagline, maps typography to the bundled Newsreader/Plus Jakarta Sans fonts, and gives gradients/shadows unique IDs per instance. It renders at 240px desktop width and 176px mobile width, with the compact emblem below 352px.
- The original **ShaadiSorted Brand Logo**, screen `e918c6aa648340deb837c28a24638388`, remains preserved in `public/brand/shaadisorted-logo.svg`. Its cropped emblem remains in homepage accents, account artwork, narrow-screen branding, and browser icons. The logo gradients are a branding exception to the flat page palette.
- Use **Newsreader** for editorial headings and the logo wordmark, with italic emphasis used sparingly in headings.
- Use **Plus Jakarta Sans** for body copy, navigation, and controls.
- Fonts are locally hosted using `next/font/local`; the WOFF2 assets and their SIL Open Font Licenses live in `src/app/fonts`. Rendering and builds do not require Google Fonts requests.
- Centre content within a maximum 81rem container including its gutters. Use generous section spacing, thin dividers, moderate rounding, and subtle tinted shadows.
- Use warm tonal layers and small line icons rather than stock wedding photography, ornate decoration, or gradients.
- Pair the headline with an explanatory planner illustration on desktop. Stack sections on mobile; provide a compact navigation menu and wrap long copy without horizontal scrolling.
- Preserve readable content and all navigation at narrow widths and enlarged text. Respect reduced-motion preferences.

## Loading presentation

Use quiet warm-ivory shimmer shapes that follow the destination route's layout: dashboard cards, desktop table rows/mobile cards, Gallery tiles, form fields, team/notification rows and wedding-selector cards. Keep the shared navigation visible during ordinary transitions. Avoid prominent Opening/Please wait headlines, invented record values or interactive placeholder controls. Use a single visually hidden loading announcement and `aria-busy`; decorative shapes are hidden from assistive technology. Disable shimmer for reduced-motion preferences. Drawer fallbacks should preserve the destination drawer width and use a short functional header. Image errors and unavailable-storage explanations remain readable; they are not loading placeholders.

Each intercepted feature layout owns one persistent drawer frame across loading, details and editing. Leaf loading states replace only the drawer body; they must not create another dialog. The shared parallel-slot loading fallback is empty so normal sidebar navigation cannot open a drawer. Preserve scrollbar space and restore focus without scrolling the underlying page.

Because Next.js may retain a parallel layout, its drawer also checks the current destination pathname against the supported same-feature Add/Details/Edit/Upload shapes. Ordinary list, dashboard, settings, team and notification URLs render no drawer, even while a retained slot is loading. This is presentation gating only; every protected service still authorises access independently.

## Homepage content and interactions

- Introduce the shared plan, explain the create/invite/plan journey, then show functions, tasks, vendors, the overall INR estimate, and household/guest access.
- Explain one shared workspace with wedding-specific Admin and Organiser roles. Both families collaborate in that space.
- Describe household invitations and per-function responses accurately. Household links and the gallery-only link/QR have different authority.
- Omit payment/deposit logs, itemised finances, travel/hotels, dietary fields, separate family-side workspaces, custom family roles, live activity feeds, and real-time sync claims.
- Illustrations are explicitly labelled and do not show invented saved dashboard totals, guest responses, delivery successes, or operational provider status.
- Keep development availability visible near the primary action. Start-planning opens registration; sign-in opens login. Wedding creation and planning tools remain upcoming.
- Use actual section anchors and native keyboard-operable disclosure controls for mobile navigation and FAQs. Do not add placeholder legal/contact links or a signed-in avatar.
- Keep the page server-rendered. This presentation milestone introduces no APIs, browser persistence, authentication, provider integrations, or Server Actions.

## Implemented homepage boundary

The original Stitch export supplies visual direction, not executable application logic. The homepage is implemented as React presentation components and CSS Modules in the existing Next.js application. Shared font/palette tokens also style account and planning pages. The account slice adds real service boundaries; live verification is recorded in [project status](project-status.md).

## Account screens

The Stitch screen **ShaadiSorted — Authentication & Sign In** (`962e369e4f07418f82a19cc62479fe9a`, same project) supplies the two-column brand-story/form composition. Stack it on mobile, reuse the original brand assets, label every field, preserve input on failure, and show clear validation/unavailable states.

Follow the approved custom email/password contract: 12–128-character passwords preserved exactly, seven-day initial session default, generic registration acknowledgement, and a separate sign-in step. Omit the export's unsupported Google sign-in, 30-day remember-device option, email-receipt claim, and end-to-end-encryption claim. The implemented password-reset forms use the same styling; unavailable email is reported honestly and reset success requires separate sign-in.

## Wedding onboarding

The owner approved the revised [Stitch onboarding compositions and implementation corrections](onboarding-design-review-2026-11-13.md#revised-set-review) on 13 November 2026. Use a shared signed-in header, ivory surfaces and editorial headings, a focused creation form, genuine empty/populated selectors, and restrained confirmation. Desktop partner fields sit side by side; mobile fields/cards stack. Reuse the bundled logo/fonts and accessible common controls. Use tonal cards without stock photos, cover-upload requirements, invented totals, role filters or activity snippets.

The implemented journey is `/weddings` → `/weddings/new` → `/weddings/<id>/created` → dashboard. Names/city/date are optional, including a completely blank draft. Date-only validation permits valid historical dates; time zones are regional and default to India. Creation is explicit and is not autosave, publishing, email sending or guest access. Pending submissions disable controls; errors retain input. After an uncertain outcome, lock the original input/request key, offer Your weddings navigation and an explicit retry using that same request. Confirmation uses saved names or Your wedding, Draft, guest access off and Open your wedding / Your weddings. No demo simulation panels or timed success states are shipped. Settings editing, team invitations and planning tools remain later work.

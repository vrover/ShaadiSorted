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

- Use the **ShaadiSorted Brand Logo** from the same Stitch project, screen `e918c6aa648340deb837c28a24638388`. Its original SVG is preserved in `public/brand/shaadisorted-logo.svg`. The compact emblem uses the original central SVG group and gradients with a cropped viewBox, without redrawing its paths. Navigation and the footer pair it with a Newsreader wordmark matching the source's aubergine **Shaadi** and brass **Sorted** treatment. Homepage brand accents and browser icons use the same emblem. The logo's original gradients are a branding exception to the flat page palette.
- Use **Newsreader** for editorial headings and the logo wordmark, with italic emphasis used sparingly in headings.
- Use **Plus Jakarta Sans** for body copy, navigation, and controls.
- Fonts are locally hosted using `next/font/local`; the WOFF2 assets and their SIL Open Font Licenses live in `src/app/fonts`. Rendering and builds do not require Google Fonts requests.
- Centre content within a maximum 81rem container including its gutters. Use generous section spacing, thin dividers, moderate rounding, and subtle tinted shadows.
- Use warm tonal layers and small line icons rather than stock wedding photography, ornate decoration, or gradients.
- Pair the headline with an explanatory planner illustration on desktop. Stack sections on mobile; provide a compact navigation menu and wrap long copy without horizontal scrolling.
- Preserve readable content and all navigation at narrow widths and enlarged text. Respect reduced-motion preferences.

## Homepage content and interactions

- Introduce the shared plan, explain the create/invite/plan journey, then show functions, tasks, vendors, the overall INR estimate, and household/guest access.
- Explain one shared workspace with wedding-specific Admin and Organiser roles. Both families collaborate in that space.
- Describe household invitations and per-function responses accurately. Household links and the gallery-only link/QR have different authority.
- Omit payment/deposit logs, itemised finances, travel/hotels, dietary fields, separate family-side workspaces, custom family roles, live activity feeds, and real-time sync claims.
- Illustrations are explicitly labelled and do not show invented saved dashboard totals, guest responses, delivery successes, or operational provider status.
- Keep development availability visible near the primary action. Start-planning/sign-in links currently open the existing account shell; they do not create an account or wedding.
- Use actual section anchors and native keyboard-operable disclosure controls for mobile navigation and FAQs. Do not add placeholder legal/contact links or a signed-in avatar.
- Keep the page server-rendered. This presentation milestone introduces no APIs, browser persistence, authentication, provider integrations, or Server Actions.

## Implemented homepage boundary

The original Stitch export supplies visual direction, not executable application logic. The homepage is implemented as React presentation components and CSS Modules in the existing Next.js application. Shared font/palette tokens also style the existing public account/planning shells; those remain unpopulated and unauthorised presentation pages.

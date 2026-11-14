# Password reset and validation follow-up — 13 November 2026

The owner authorised fixing duplicate email-validation messages and implementing password reset. This adds recovery forms, public reset endpoints through the existing shared API pipeline, short-lived single-use credentials, atomic password/session invalidation, and the Resend account-email adapter with shared quota accounting. Wedding creation, team invitations, household campaigns, infrastructure setup and real sending are outside this change.

## Implementation

- Empty/whitespace email produces one required-field message across registration, login and recovery. Malformed nonempty email produces one format message.
- `/forgot-password` submits an email to the new common-wrapper POST endpoint. Uniform configuration/quota preflight occurs before account lookup; eligible/unknown addresses otherwise get the same 202 acknowledgement. Optional test-recipient mode is enforced server-side and labelled in the form without exposing the configured address.
- Email links use `/reset-password#token=…`. The browser reads and removes the fragment; no raw token is sent in a page request URL, exposed through an API response, logged, or stored as recoverable email text. A GET only renders the form. Reloading the cleaned address requires reopening the email link or requesting a new one.
- Tokens last 30 minutes; replacement revokes older pending links. A partial unique pending-user index and transaction retry handle concurrent issuance. Reset consumption, password hash update and auth-version increment are transactional. All old sessions become invalid; success clears the browser cookie and requires separate sign-in.
- The fixed Resend adapter awaits one bounded send outside transactions and uses an idempotency key. Account delivery rows and global UTC day/month reservations record accepted, rejected and unknown outcomes. Unknown/crashed sends keep capacity held for manual reconciliation. No automatic retries, background work, recoverable reset payloads or fake delivery success are introduced.

## Verification actually run

| Check | Result |
| --- | --- |
| `npm.cmd test` | 10 passed, 0 skipped |
| `npm.cmd run test:integration` | 15 passed, 0 skipped on the separate configured test database; no real provider calls |
| Reset persistence/security | Hash-only storage, generic acknowledgement, GET non-consumption, replacement, malformed/expired/consumed/revoked/stale-version/disabled-account rejection |
| Transactions/concurrency | One winner from concurrent consumption, rollback if account update fails, original sessions invalid, exact password whitespace preserved, no automatic login, concurrent issuance leaves one pending token |
| Email/quotas | Injected accepted/rejected/unknown sends, idempotent settlement, test-recipient restriction, day/month atomic admission, monthly failure rolls back daily reservation, uniform quota-unavailable preflight |
| `npm.cmd run typecheck`, `npm.cmd run lint` | Passed |
| Production build | Final build passed; `/forgot-password` and `/reset-password` are dynamic routes |
| Production HTTP smoke | Temporary loopback server on port 3001: both pages returned 200 with `Cache-Control: private, no-store`, `Referrer-Policy: no-referrer`, and noindex/nofollow metadata; temporary production server stopped afterward. Development responses use `no-store` |
| `npm.cmd run db:setup` and `--apply` | Reviewed plan and development apply passed; reset/email/usage structures created or verified, existing indexes preserved |
| Chrome blank email regression | Login, registration and recovery each show one required-email message |
| Chrome recovery | Login recovery link, malformed email, disabled pending button, unavailable email banner and retained email verified at the configured `127.0.0.1:3000` origin |
| Chrome reset form | Missing link offers replacement; synthetic fragment initialises the form and disappears from URL; empty password/confirmation show errors. No real credential was changed through the browser |

The first browser attempt found the development server stopped; it was restarted on loopback. The prior localhost/127.0.0.1 origin mismatch is unchanged: use the configured `http://127.0.0.1:3000`, or intentionally change `APP_ORIGIN` and restart before using a different origin.

Screenshots: `artifacts/password-reset-20261113/email-unavailable.png`, `missing-reset-link.png`, and `reset-form-validation.png`. A later registration screenshot attempt timed out; that assertion is based on the observed Chrome accessibility state, not a saved screenshot. No responsive-device matrix was rerun.

## Delivery boundary

Resend credentials/sender are absent locally, so the real app truthfully reports reset email unavailable. Configure the three email settings and optional test recipient as described in the [README](../README.md#password-reset-email) before intentionally enabling sending. Credentials do not prove sender verification, provider health or delivery. No real email, domain/provider provisioning, commit, push or deployment was performed. Injected integration fixtures were cleaned in the separate test database. The user-approved earlier manual-test fixture cleanup also passed with exact development database/ID/email/name guards: one account and two sessions removed, zero matching records remaining. The temporary cleanup script was removed.

# Manual authentication checks — 13 November 2026

Tested through the connected Google Chrome extension, using rendered forms, links, keyboard submission, page reloads, and direct browser navigation. These were browser checks, not a rerun of the automated test suite. A dedicated synthetic account was used in `shaadisorted_dev`; no email was sent.

## Findings

- **Local hostname configuration blocks the requested URL.** Both valid registration and sign-in submissions at `http://localhost:3000` show “Please submit this form from ShaadiSorted.” The configured `APP_ORIGIN` is `http://127.0.0.1:3000`. The exact-origin protection is working as implemented, but the requested hostname cannot complete authentication. Remaining checks used the configured address. No configuration or application code was changed. To use localhost, the owner can change `APP_ORIGIN` to that exact origin and restart the development server; otherwise use the configured address.
- **Minor validation copy issue.** Empty/whitespace email submission renders both “Enter your email address.” and “Enter a valid email address.” together. Name and password errors are clear. Field-level `aria-invalid` states were checked on the registration error case.

## Browser results

| Check | Observed result |
| --- | --- |
| Empty login | Required email and minimum-password errors; stays on login |
| Malformed login email | Valid-email error |
| 11-character login password | Minimum 12-character error |
| Empty registration | Name, email, and password errors |
| Whitespace-only registration name | Required-name error |
| Whitespace/invalid registration email | Required/valid-email errors as applicable |
| 11-character registration password | Minimum 12-character error |
| One-character name | No name validation error when another field prevents submission |
| 120-character name | Accepted through duplicate-registration acknowledgement |
| Attempt to type a 121st name character | Input retained 120 characters |
| Valid 254-character email | No email validation error when an invalid password prevents submission |
| Input maximum attributes | Name 120, email 254, password 128; attempted extra typing in capped fields. Sensitive DOM values are redacted by browser tooling, so only the name's resulting length was directly read |
| 12-character password | Accepted through duplicate-registration acknowledgement |
| 128-character password | Filled to the cap, attempted one additional character, then accepted through duplicate-registration acknowledgement |
| Show/hide password | Input type switches between text/password on both forms; login inputs retained in the observed toggle check |
| Unknown email with valid-length password | Generic “Email or password is incorrect.” |
| Wrong password for existing account | Same generic credential error; entered fields retained |
| Pending submission | Disabled “Please wait…” button observed |
| Registration | Generic acknowledgement and link to separate sign-in |
| No automatic registration login | Direct `/weddings` navigation still redirects to `/login` |
| Email normalisation | Mixed-case registration matched uppercase login with surrounding spaces |
| Exact password whitespace | Removing leading/trailing spaces failed; exact original password succeeded |
| Successful login | Navigates to genuine empty wedding selector; trimmed original name displayed |
| Duplicate registration | Same acknowledgement with changed name/password; replacement password failed; original name/password remained usable |
| Keyboard Enter | Submits login for both failed and successful credential checks |
| Session persistence | Authenticated selector survives reload and is accessible in a newly opened second tab |
| Session read in browser | `/api/auth/session` shows authenticated state with explicit user fields and expiry; no raw session token |
| Wedding access without membership | Direct well-formed synthetic wedding dashboard address shows generic not-found content, with no wedding information |
| Sign-out | Returns to login |
| Cross-tab sign-out | Reloading the other tab's dashboard redirects to login; session probe changes to `authenticated:false`, `user:null`, `expiresAt:null` |
| Registration/sign-in navigation | Form switch links and acknowledgement's continue-to-sign-in link work |

## Boundaries

Password reset and team invitations are not implemented; the UI states that they are coming next. No reset/change-password, invitation, email-delivery, or wedding-creation success is claimed.

These manual checks do not prove session expiration, disabled-account/auth-version revocation, cookie flags, shared-rate-limit exhaustion/outage behavior, concurrency, or access isolation between two existing weddings. No clock/database-state manipulation, rate-limit flooding, infrastructure failure injection, or production testing was performed. Previously recorded automated results remain separate evidence. No responsive-device matrix was rerun.

Screenshots are saved in `artifacts/auth-manual-20261113/`: `localhost-origin-error.png`, `registration-validation.png`, `registration-acknowledgement.png`, `signed-in-selector.png`, and `login-invalid-credentials.png`.

## Cleanup and verification

The browser was signed out and the session probe confirmed anonymous state. At the end of the original testing task, scoped database cleanup had timed out and automatic approval review rejected a network-enabled retry pending explicit deletion authorisation. No further attempt was made in that turn.

In the subsequent password-reset task on 13 November 2026, the user's approval was applied to the exact guarded fixture: **one manual-test account and two sessions removed**, with zero matching accounts/sessions remaining. The temporary cleanup scripts were removed. The duplicate-email issue is now fixed; see the [password-reset follow-up](password-reset-verification-2026-11-13.md). The table above remains the original observations before that change.

Application code and configuration were not changed; typecheck, lint, build, and automated tests were not rerun for this documentation/testing task. Documentation links and screenshot file existence were checked; `git diff --check` passed.

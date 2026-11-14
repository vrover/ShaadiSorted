# Manual onboarding follow-up — 13 November 2026

Tested the six requested post-login flow groups through connected Google Chrome. Read project status and the existing onboarding implementation first. Used the existing production build and guarded `tests/fixtures/onboarding-preview.ts` harness at `http://127.0.0.1:3002`, backed by the separate configured test database. The build timestamp was newer than the creation form source. Email was disabled; no real accounts, guests, or app-database weddings were used.

## Result

Five flow groups passed. Optional-field/date checks partially passed and exposed one functional defect plus one minor validation-copy defect. No application fixes were made during this testing task.

| Requested group | Result | Observed evidence |
| --- | --- | --- |
| 1. Completely blank draft | Pass | Blank fields accepted; confirmation showed **Your wedding**, **Draft**, and guest-access-off/no-invitations notice. Protected dashboard showed undecided city/date, default Asia/Kolkata and Admin context without invented totals. Selector had exactly **one** wedding card. The harness intentionally dropped this first committed response; explicit recovery was exercised before confirmation. Mobile blank creation later reached confirmation without an injected failure. |
| 2. Wedding with details | Pass | Aanya QA & Arjun QA, Jaipur, 2027-02-14 and Europe/London matched the confirmation/dashboard. Refresh retained details. Selector showed exactly **two** saved cards. |
| 3. Optional fields/dates | Partial pass; defects below | One-name draft **Mira QA** accepted the past leap date **2000-02-29**. Date **2028-06-12** disappeared/disabled when **Not decided yet** was checked and returned unchanged when unchecked. Saving with it checked showed **Date undecided** on dashboard/selector. A complete out-of-contract date was rejected without clearing names/city, but its error was duplicated. A partially entered native date was silently saved as absent. |
| 4. Submission/recovery | Pass | Rapid double-click on Create wedding disabled the button/fieldset during saving and added one card only: count advanced from **two to three**. The preview deliberately dropped the first successful 201 response after commit; the form retained/locked inputs and exposed **Check this request again**. Explicit same-request recovery produced the saved blank draft; the selector showed one card, with no automatic retry or duplicate. The selector was checked before subsequent new creations. |
| 5. Access between accounts | Pass | Copied the first account's named dashboard URL. After sign-out it redirected to login. A separately registered/signed-in second account saw a generic not-found page for that URL, without either partner name or Jaipur. Its selector had **zero** wedding cards. |
| 6. Mobile/keyboard | Pass | Repeated blank and valid named creation at **375 × 812**. Header, fields, error wrapping, confirmations and cards fit without horizontal overflow; document scroll width was **360px** including the desktop scrollbar allowance within the 375px viewport. Names wrapped within the cards/confirmation. Tab and Shift+Tab traversed names, city, native date segments, checkbox, timezone, submit and back link. Focus rings were visible; Enter submitted both the blank and valid named mobile cases. Saved mobile details matched **Mumbai**, **2028-12-01**, **Asia/Dubai**. Viewport override was reset afterward. |

The first account ultimately had eight cards: desktop blank, detailed, one-name/past-date, date-undecided, mobile blank, browser year-normalisation case, incomplete-date defect reproduction, and valid mobile named wedding. These additional diagnostic cases were intentional; the rapid-click/recovery checks did not create duplicates.

## Findings

### P2 — Incomplete native date silently becomes an undecided date

Reproduction in Chrome at 375px:

1. Open creation and enter a name/city.
2. Enter a valid date, then clear just its day segment with Backspace. The native field visibly retains month/year, e.g. **dd-02-2027**. Keep **Not decided yet** unchecked.
3. The input reports `value: ""`, `validity.badInput: true`, and `validity.valid: false`, including after moving focus away.
4. Select **Create wedding**.

**Expected:** Show a useful date error and retain the other entries.

**Actual:** Creation succeeds. For the **Incomplete Date QA** / **Pune** fixture, the protected dashboard showed **Date undecided**.

The [creation handler](../src/modules/weddings/ui/create-wedding-form.tsx) converts `dateInput.current?.value || null` before checking native validity, while the form uses `noValidate`. A partially entered date and a genuinely blank optional field therefore become the same `null` input. Check native `badInput`/validity before normalising an empty date; preserve valid blank drafts and the explicit undecided choice.

Evidence: [incomplete date before submit](../artifacts/onboarding-manual-20261113/incomplete-date-before-submit.png), [unexpected successful confirmation](../artifacts/onboarding-manual-20261113/incomplete-date-unexpected-confirmation.png). The subsequent saved **Date undecided** value was verified through the Chrome accessibility state. The saved screenshot captured the preceding confirmation during page transition, so it is not presented as dashboard/date evidence.

### P3 — Invalid calendar-date message is repeated

Enter **10000-01-01** and submit. Names/city remain intact and the form correctly rejects the value, but shows **Enter a valid calendar date. Enter a valid calendar date.** This reproduced at desktop and mobile widths. The [date schema](../src/modules/weddings/schemas.ts) adds the same message from both its format check and refinement. Gate the calendar refinement on successful format validation, or present one message per failed field.

Evidence: [mobile date error](../artifacts/onboarding-manual-20261113/mobile-date-error.png).

An initial year-zero diagnostic was **not** used as proof of the incomplete-date bug: Chrome normalised that year to **0001** on blur, and the saved dashboard showed **0001-03-28**. The incomplete-day case above is the separately verified defect.

## Other evidence and limits

- [One-card desktop selector](../artifacts/onboarding-manual-20261113/desktop-one-card.png)
- [375px selector/header](../artifacts/onboarding-manual-20261113/mobile-selector.png)
- [Visible keyboard focus](../artifacts/onboarding-manual-20261113/mobile-keyboard-focus.png)
- [Mobile blank confirmation](../artifacts/onboarding-manual-20261113/mobile-blank-confirmation.png)
- [Mobile named confirmation](../artifacts/onboarding-manual-20261113/mobile-named-confirmation.png)
- [Cross-account denial](../artifacts/onboarding-manual-20261113/cross-account-denied.png)

Chrome control briefly timed out and then recovered through the same connected browser. Full-page screenshot capture timed out once; viewport screenshots were used. No site safety barriers were bypassed. This was a manual QA task, not a rerun of the automated unit/integration suites, typecheck, lint or build. Database state/access after expiry, additional browsers, and widths other than the requested 375px/default desktop viewport were not re-tested.

## Cleanup

Signed out in Chrome and reset the viewport override. Existing guarded cleanup removed both uniquely identified synthetic accounts and their sessions, plus the first account's **eight** test weddings and associated bootstrap/creation records; the second account had no weddings. Normal application deletion/retention behavior was not changed. Temporary preview processes were stopped, with no listeners remaining on ports 3001/3002. The normal development app was left untouched. No application code/configuration, provider setup, real email, commit, push, or deployment changes were made.

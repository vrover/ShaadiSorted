# Planning form overlays — manual checks

Prepared 29 November 2026. These checks cover Tasks, Functions and Vendors. No automated browser/computer-use testing has been performed. Use the configured local APP_ORIGIN (`http://127.0.0.1:3000`).

1. Open a list with a filter applied. Click Add. On desktop, expect a right-side drawer over the existing list (Functions is wider); on mobile, expect a full-screen overlay. The URL should end in `/new`. Tab/Shift+Tab should stay within the dialog, and the background should not scroll or accept clicks.
2. Close an untouched form using Close, Escape, the backdrop on desktop, or browser Back. Expect the previous list and filters. Browser Forward should reopen the form. Open Edit from a row and from a detail page; closing should return to the originating screen.
3. Change a field, then try Close, Escape, the form's Back link, browser Back and browser refresh. Expect a discard/leave warning. Cancel the warning and verify the field remains. Confirm discard and expect navigation to complete. Function-name suggestion buttons must also trigger the unsaved-change warning.
4. Create a task/function with valid values. Expect the overlay to close, the previous screen to refresh, and exactly one saved record. Edit an existing record and save; verify the originating list/detail reflects the changes. The original APIs, creation retry keys and versions are unchanged.
5. With browser network throttling enabled, submit and try to close while Saving. Closing should be blocked until the request settles. Do not deliberately submit an additional create request during an uncertain result; use Check this request again. Validation/API errors should keep the overlay and input visible.
6. Edit the same record in two tabs. Save in A, then save stale edits in B. B should retain its input and offer Load latest details. Loading the latest replaces the form with saved values; the overlay remains usable. Normal completion/reopening/cancellation/deletion still uses the existing detail/list controls.
7. Copy an Add/Edit URL and open it directly in a new tab, or refresh an open overlay after discarding any edits. Expect a standalone form in the planning shell, not an empty page/404. Saving a standalone form should continue to its detail page. Its Back link and unsaved-change warning should work.
8. Navigate to another planning destination after closing a drawer. Expect no stale overlay. Check narrow widths, long values, keyboard focus, and the long Function form's scroll/sticky Close control.

Existing access restrictions still apply to direct and intercepted pages. Use only development accounts/weddings intended for testing; no email is sent by these forms.

## Consistent list actions and detail drawers

On each of Functions, Tasks and Vendors, verify the Actions column shows the same View details and Edit links. View details, the record title, and contextual function labels should open the relevant details in a right-side drawer on desktop/full-screen overlay on mobile. Task completion/reopening/deletion is available inside Task details; the list now has only the same two primary actions as the other lists.

From a filtered list, open details, choose Edit, save a change and check the updated details. Back/Close/Escape should step back through the previous drawer/view; after returning to the list, its filters should remain. The drawer’s in-content Back control follows the same history. Unsaved edits still require confirmation. Open detail and edit URLs directly in a new tab or refresh them: expect standalone pages. Confirm destructive-action dialogs still work within the detail drawers, and navigating to another list does not leave a stale overlay.

# Tasks — owner manual verification

Prepared 29 November 2026. Use the local development app at the configured APP_ORIGIN (currently `http://127.0.0.1:3000`). No automated browser/computer-use testing was performed. Use accounts and weddings you intend for development testing. Assignment/removed-member checks need an Admin and an Organiser in the same wedding; a second isolated wedding/account is useful for access checks. Task operations do not send email.

Also run the [planning-form overlay checks](planning-form-manual-test-flows.md) for the Add/Edit drawer and standalone URL behaviour.

## 1. Create and persist

Open Tasks from the wedding sidebar. With no tasks, expect the empty state. Create a task with only a title. Expect Wedding-wide, Unassigned, Medium, To do and No deadline. Refresh; the values remain. Try a blank title and a title longer than 200 characters; invalid values must not save. Double-click Create task on a valid form; expect one task.

Create another task with description, function, current assignee, due date/time and High priority. Reopen it and verify every value. Times must use the wedding timezone, not the device timezone. A past deadline is allowed and displays Overdue when incomplete. Clearing the deadline should show No deadline after saving. No daylight-saving settings should appear. New repeated local times use the first occurrence automatically; unchanged saved deadlines remain unchanged on unrelated edits. Nonexistent local times still show a validation error.

## 2. Filter and navigate

On desktop, expect a compact table with Task/function, Assignee, Priority, Due date, Status and Actions. All filter fields should be visible without opening a disclosure. Apply a combination and check the applied-filter chips; remove one chip and verify the other filters remain. My tasks should preserve the other applied filters, and Clear all should reset them. On a narrow screen, expect the same tasks as labelled cards with visible filters and usable row actions. Long titles and removed-assignee labels should wrap.

Create a small mix of priorities, statuses, functions, assignees and deadlines. Use My tasks, individual assignee/Unassigned, status, priority, function/Wedding-wide, due range and Overdue only. Combine filters, then Clear filters. A completed or future-due task must not appear under Overdue only. No-match state must offer a way back to all tasks. For a backwards due range, expect a filter error rather than misleading results. More tasks/Load more choices appear only when a page has more records; you do not need to create many records just for this check.

## 3. Complete and reopen

Mark an overdue task completed. Expect Completed, no Overdue indication and increased dashboard completion count. Description, function, priority, assignee and deadline must stay unchanged. Reopen it: status becomes To do, completion count decreases and Overdue returns if the original deadline is still past. Use View details from the list to access completion/reopening controls in the details drawer.

## 4. Assignments and notifications

Assign a task to the Organiser. Sign in separately as that Organiser, refresh and verify My tasks and an unread notification. Open the notification: it must lead to the task. Mark it read and refresh; read state persists. Change the assigned task's deadline as the Admin: expect a deadline-change notification. Editing description alone should not create an assignment/deadline notification. Existing function notifications must still open functions. Deleting a notification's target must not make its link grant access to a missing task.

## 5. Remove a teammate — approved behaviour

As Admin, remove the Organiser who has an assigned task. Removal must succeed without requiring task cleanup. As Admin, open Tasks: task remains assigned to that name with Removed from team. Status, priority, deadline and description stay unchanged. Edit only the description; the retained removed assignee should stay. Reassign to a current member, or choose Unassigned; the removed label disappears. The removed person must not be offered for new assignments. Their old signed-in browser must lose wedding/task access on its next request.

## 6. Conflicting saves

Open the same task's edit page in two tabs. Save a change in tab A. Change a different field in tab B and save. Expect a conflict and retained unsaved input in tab B; no silent overwrite. Choose Load latest details: it replaces unsaved edits with the saved version. Edit again and save successfully. A stale completion/delete action similarly must not overwrite a newer version; refresh before retrying.

## 7. Network failure and safe retry

Fill a new task form. Take the browser offline using its developer tools, then submit. Expect retained, locked input and Check this request again. Restore connectivity and click that button. Expect one task, with the original values. The focused automated suite separately verifies replay after a successful creation and rejection of reused keys with different data. Do not reload the form during this manual retry check; reloading ends its in-memory attempt.

## 8. Delete and access isolation

Open Delete task and cancel: task remains. Open it again and confirm: task disappears from list/dashboard and its old URL is unavailable. Other tasks, functions and wedding details remain. A user outside the wedding must not be able to open its task list or a copied task URL; switching weddings must show only that wedding's tasks. Signing out must prevent direct task access.

## 9. Small-screen check

At roughly 375px, verify the navigation menu, filters, form, task cards and confirmation dialog fit without horizontal scrolling. Long titles/names/descriptions should wrap. Check that inputs and buttons are reachable by keyboard and the deletion dialog closes with Escape when idle.

## Contextual function navigation

Open Engagement in Functions and choose View vendors or View tasks. The matching page should open with `functionId` in the URL, the function selected in the visible filter and an applied-filter chip. Verify only records explicitly linked to Engagement appear; Wedding-wide records are excluded. Add another filter, remove just that chip, and confirm Engagement stays selected; Clear filters should show all records. Open an Edit drawer and close it with Close/Escape: the filtered list should remain. Click a function label on a list row/card or detail page to return to the corresponding Function details. Check a vendor with multiple functions: each label should navigate independently. Browser Back should return to the preceding filtered route.

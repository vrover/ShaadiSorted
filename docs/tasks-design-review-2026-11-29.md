# Tasks design review — 29 November 2026

Reviewed four screenshot exports through Stitch MCP from project `17717834806444666789`. This is a visual review only; no interactive accessibility, HTML behaviour or application testing.

## Sources

- ShaadiSorted — Tasks — Desktop — Populated and Filters: `33a3b8c047774ba19767ebf862ef9fe7`.
- ShaadiSorted — Tasks — Desktop — Empty: `3b8e572e021e415a9111d33eaa99c048`.
- ShaadiSorted — Tasks — Mobile — Populated: `5d55eae4912b4121af11cad0d93e9957`.
- ShaadiSorted — Add Task — Desktop: `1e5c305de4df417f88ffad2935626fc9`.

## Findings

- Keep the warm-ivory palette, desktop table/mobile cards, filter controls, current-member assignee selection and compact core form fields. Form defaults align with the PRD: Wedding-wide, Unassigned, Medium and To do; deadline is optional and uses the wedding timezone.
- Use the application's working logo, header and sidebar. Remove broken logo placeholders, Planner Pro branding, Lead Planner role labels, concierge, Export, notification settings, reminder tips and decorative photos. High-priority tasks do not require an assignee or coordinator approval.
- Desktop task titles are oversized and the title column is too narrow; six rows become an extremely tall page. Use interface-sized task titles, a wider title column, short secondary lines and compact row padding. Shorten the empty state and remove repeated Add actions and promotional filler. Mobile cards can also be tighter.
- Filters and counts contradict the rows: My tasks/Me and Active filters show another member, an unassigned task and a completed task; desktop says six shown while My tasks says four. Mobile summaries use a different subset. Each screen needs a coherent filter dataset and totals with clear scopes. Overdue-only excludes completed and future tasks; keep per-task completion distinct from bulk selection and omit a select-all checkbox without a bulk workflow.
- Remove Claim as a separate workflow; normal assignment can assign the current member. Keep only the specified three statuses and priorities. Show Unassigned and Wedding-wide explicitly, plus no-deadline tasks.
- The create form's extra event snapshot, confirmed guest total, recent-assignee counts and photo are unnecessary and partly invented. Retain the core fields and the concise in-app notification explanation. Use correct timezone labels and actual task values rather than fixed reference-date controls.
- Only four of ten requested designs were found. Mobile add, edit, validation/saving/failure/conflict, completion/deletion, proposed reassignment variant and dashboard task-summary reference are absent. These can be composed from the existing form, Functions state patterns and reviewed dashboard rather than requiring another Stitch generation round.

## Before implementation

Reassignment semantics remain an open decision: the proposed independent Needs reassignment indicator after member removal is not approved merely by this review or the original design prompt. Obtain owner approval before dependent task/removal behaviour. This review does not authorise implementation or resolve task-creation replay retention.

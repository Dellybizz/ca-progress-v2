# Resources collection reference

The owner-approved Resources Preview (release baseline 4b697a4201c9bdc04fba2efa5c4400989fedc350) defines the collection pattern; do not redesign it to conform to a different page. Retain full-width filter controls, fixed question/answer/action columns, compact rows, fixed 72×96 cover slots, 240px expanded filter rail, 36px fine-pointer controls, 320px shared adaptive card minimum, 12px card padding, 8px cover gap and 16px grid gap. Coarse pointer actions consume the existing 44px touch target. Colours, typography, sizing and motion continue to resolve through existing tokens. Resource-specific media geometry and academic metadata are not universal card defaults.

The actual shared components CollectionViewSwitch and CollectionPagination retain this approved styling and support future collection migration. Existing MenuSelect, Menu, Tabs, Card, DataList, AdaptiveGrid, PDF cover and dnd-kit remain owners. Reordering uses swap semantics and a non-drag move menu. Extra answers use the shared accessible floating menu. Browser session UI state is scoped by academic context, contains no file bytes or authority, and is not permanent bookmarking or synchronization. Explicit incoming catalogue filters take precedence over stored state.

The default /resources route renders this component while preserving existing My Files/community redirects, weightage and advanced query routes. More resources opens video, weightage and classic/advanced destinations. /resources-preview remains a compatible reference entry point. Existing PDF permission and catalogue APIs remain unchanged. No database migration.

Acceptance: run collection-state tests, existing Resources and Storybook tests, normal release gates, then check the deployed default route, viewer-close state restoration, saved item ordering, touch/keyboard menus, mobile geometry and thumbnail rendering. The physical-device and performance checks are not established by source tests.



## Shared filter-choice rule (approved for future filter cards)

The Resources and Progress preview filter cards consume the same `FilterChoice` component in `components/ui/collection-controls.tsx`. It preserves the approved academic tile appearance and Cards/List segmented appearance and central colour, radius, sizing and motion tokens. Unlike a binary view switch, filter choices are native single-select radios with accessible names, checked state, arrow-key navigation and focus indication. Do not implement independent page-local filter buttons or change the actual filter values.

- Standard filters with up to four choices (including the neutral option) use segments. Level, Group and Subject use individually bordered tile radios through eight choices: three-column Level and Group, two-column Subject with full-width All subjects. Academic tile groups omit headings, icons and expandable disclosures, but retain their accessible names. Level labels are Fnd, Inter and Final. Menu and other labelled controls retain their headings. Resources retains its existing Material type and Attempt menus. Resources sequence is Level, Group, Subject, Material type, Attempt; no All levels; initialize from the user level and keep both groups available even when inventory is empty. Foundation has no group selector.
- Larger sets retain the existing `MenuSelect`, with its accessible menu and complete labels. The decision is centralized in `lib/design/filter-choice.ts`.
- Compact visual labels are allowed, while full names remain accessible. Combined CA groups use “Both” for a genuine both-group scope.
- Preserve dependency resets and session state, keep one mounted control tree at each width, do not render duplicate removable filter chips; preserve Reset filters, stretch the expanded side-by-side card to a four-pixel workspace-bottom gap even with few or no options, align the collapsed icon centre with the adjacent control row, and allow the filter card body to scroll when options exceed its height, and respect 44px coarse-pointer targets.

Adopt this rule when connecting each new page to the central bank; no automatic migration of unreviewed routes.



- Both rails use the central `FilterRailToggle` button in its ghost (expanded) and secondary (collapsed) states. The collapsed rail is a transparent, unclipped wrapper; the button alone owns the complete rounded outline. Keep page-specific vertical alignment separate from the shared control geometry. For conditionally applicable filters, keep the shared `FilterReveal` mounted in normal flow, make hidden content inert immediately, and animate the dependent space with the same motion-move and standard easing as the selected plate. Do not instantly remove an order control and leave the completion selector jumping while the subject highlight moves.

- The approved Progress design is the default at /progress, keeping production data and offline snapshot support. Both Progress and Resources share `useFilterRailDesktop` and `filterRailOpen`: the server and hydration snapshot is collapsed; on desktop (900px and up) the rail expands on the first client viewport update using the existing central grid and opacity transitions. Smaller viewports default collapsed, and explicit choices are scoped independently to desktop and smaller viewports. Preserve resource session restoration.

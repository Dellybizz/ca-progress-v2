# Design 2.04 — Desktop, tablet and mobile layout adaptation

## Authority and upstream implementation
- Tailwind CSS 4.1.18: native mobile-first variants and named container queries, using the 2.01 token registry.
- Shadcn UI (MIT), pinned revision `7d685c2bd1f478c9227ccf762c5724d98d15bbcd`, [FieldGroup and responsive Field orientation](https://github.com/shadcn-ui/ui/blob/7d685c2bd1f478c9227ccf762c5724d98d15bbcd/apps/v4/registry/new-york-v4/ui/field.tsx). The named container and vertical-to-horizontal variant are directly adapted to CA Progress classes and appearance preferences. Notice: `public/licenses/shadcn-layout-MIT.txt`. Do not add another styling engine.
- Preserve the application shell/navigation (2.02), panel engine (2.03), shared DataTable (2.01) and existing document geometry.

## Single content layout contract
Use `AdaptiveGrid` in `components/ui/layout.tsx` for repeated cards and metrics. It is native CSS Grid auto-fit with a zero-overflow min/max track; `--layout-metric-min` and `--layout-card-min` in the central tokens select its minimum comfortable width. Cards wrap when the **actual available container** is narrow, even on desktop. The count is driven by real space and item count, not device names.

Use `ResponsiveFieldGroup` and `ResponsiveField` for grouped label/control rows that need to change orientation. The container role `layout-row` in the central registry governs the switch. One mounted control keeps its input value, focus identity and accessibility semantics; no JS viewport remount, duplicate controls or custom resize listeners. Appearance settings use these same primitives. A new component should use mobile-first stacking, `ca:tablet` / `ca:desktop` only for shell-level decisions, and named container variants for local composition.

Common CardHeader wraps actions instead of clipping them, shared PageHeader, cards, tabs and form controls allow their content to shrink. The real Settings page uses the adaptive card grid. Existing metric/card layout class names remain compatibility aliases of this same grid: Phase6 Study/Planner/Analytics metrics, Progress and Analytics summary, Forecast stats, Operations metrics and detail cards. Their redundant viewport grid tracks have been removed. The existing mobile navigation, content gutters and responsive features continue to use centrally governed 2.01 thresholds. Specialized dense exam, document canvas, media and editorial layouts retain their reviewed format-specific geometry and scroll regions.

## Device rules
- Phone: one readable card when narrow; compact metrics can use multiple tracks when they fit; labels and controls stack; all actions remain reachable.
- Tablet: use available width after the tablet rail; cards reflow and fields become horizontal when the individual group has space.
- Desktop: retain the desktop shell and resizable panels; use independent content-width layouts rather than assuming the outer viewport is available.
- Never hide required actions, change authorization, reorder reading/tab order, create separate mobile state, introduce arbitrary breakpoints, or apply blanket zoom. Preserve document scrolling within its own workspace.

## Verification
The Storybook Adaptive content story checks actual computed layout, width boundaries, no horizontal overflow in the fixture, reachable action and input state across repeated width changes. The existing design-system test page adds the same live controls. Tests verify that legacy grid tracks are no longer redefined and the native Tailwind compiler emits the new container variant. `npm run design:sync` and `npm run design:check` remain required. The release runs the full existing suite; browser stories exercise desktop, tablet, phone and boundary viewports. Real Safari/Firefox and every privileged route need further device-specific visual acceptance; no claim of exhaustive cross-device parity.

## Academic collection adaptive filter and hierarchy
At the registered desktop threshold and above, Resources and Progress use
the existing FilterRailToggle and animated adjacent rail. Below desktop
width, use CollectionFilterSheet beside the search field. The central
Radix-backed BottomSheet owns focus, Escape, backdrop dismissal, scroll
containment and reduced-motion transitions; it never pushes the results
viewport down or reserves a rail column. Filter values live in the page
and apply immediately, retaining selections when reopened. Done closes the
sheet, not the filter state. Use visible academic field headings and native
Select pickers inside the compact sheet, with the same underlying filters
and accessible radio labels. No competing UI library is introduced.

On compact Progress layouts, the child list (not individual rows) owns a
bounded, inset hierarchy border; every heading, hub link and milestone
group is inside that inset. The connector must never cross a control or
continue into the next chapter. All milestone actions remain direct,
touch-sized and wrap when available width requires it. The desktop
hierarchy and rail are unchanged. Mobile document-scroll compatibility
must preserve bounded academic workspaces and the shell safe-area gutters.

Verification: exercise the actual production workspace on phone, tablet,
desktop and the registered boundaries. Open the modal, select filters,
close by Done/Escape, check focus return, preserved selection and unchanged
results geometry. Check child milestone bounds and connector separation.
Physical-device testing remains an additional acceptance step.

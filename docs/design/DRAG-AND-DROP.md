# Design 4.04 — Drag-and-drop interactions

Use the actual dnd-kit core 6.3.1 and sortable 10.0.0 (MIT; notice in `public/licenses/dnd-kit-MIT.txt`) for first-party React sortable collections. The shared adapter is `components/ui/sortable.tsx`. Review of upstream `@dnd-kit/core@6.3.1` pointerWithin confirmed that it rejects pointers outside all registered droppable rectangles. Pointer/touch drops use pointerWithin; keyboard sensors use closestCenter and sortableKeyboardCoordinates. Do not treat an outside release as a valid drop.

Mouse dragging activates after movement; touch dragging activates after a short hold on the dedicated handle; keyboard Space/arrow/Space reorders and Escape cancels. Preserve native control activation, visible focus, screen-reader announcements, and a separate single-pointer/non-drag move action (e.g. Move up/down). Use the existing token-driven Button and canonical icon. The current sample and old React Notes navigator use swap semantics, not arbitrary insertion. Notes commits only valid sibling moves through its existing undoable document transaction.

File-manager transfers are not sortable lists: preserve native DataTransfer for external uploads and cross-destination moves, scoped permission checks, marquee selection, touch long press, cut/paste and the Move destination picker. The separate Svelte Notes 2 editor, document-object transformations, and viewer geometry keep their specialist interaction owners. Do not install another engine for those surfaces without a reviewed migration preserving their behaviour. This audit does not certify every independent renderer.

Verification: shared Storybook keyboard, mouse, cancellation and non-drag controls; repository regression suite; normal Cloudflare release and smoke. Actual physical touch-device validation remains a separate manual check.

The live Today study organiser uses the shared sortable row while reorganising flexible tasks. Fixed-time, completed and active tasks cannot be drag targets or sources; the existing draft, undo and explicit Save order API remain authoritative. Arrow actions use the same swap validation.

The first full Today story exercised the real dark-theme organiser and identified a pre-existing low contrast primary action; the organiser now consumes `--color-brand-contrast` rather than hard-coded white.

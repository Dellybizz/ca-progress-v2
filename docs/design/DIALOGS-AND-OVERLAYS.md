# Design 3.04 — Dialogs, drawers and overlays

In React, use the shared Modal, Drawer or BottomSheet for modal surfaces.
They adapt the Shadcn Radix dialog and sheet composition at
`7d685c2bd1f478c9227ccf762c5724d98d15bbcd` and pin Radix Dialog 1.1.15.
Radix manages focus containment, outside interaction and Escape. The
adapter restores the external opener, closes on client navigation,
and coordinates shared document scroll locking with fullscreen surfaces.
Use the central component stylesheet for placement, animation and appearance.

The native PDF and photo preview dialogs retain their top-layer presentation,
mounted viewer and close animation, and use the central scroll lock.
The independent Svelte Notes runtime retains its existing dialog adapter and
shared branded buttons. Bits UI was reviewed for the Svelte runtime and this
release does not introduce that dependency.

Use Controls on the design-system test page to exercise a dialog,
drawer and filter sheet. The Shadcn and Radix MIT notices ship with the app.

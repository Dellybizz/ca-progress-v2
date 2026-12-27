# Design 4.02 — Mouse, keyboard and touch

React Aria's useHover source uses a short window after touch to ignore
compatibility mouse events. The shared CA Progress pointer policy adapts
that approach. Actual touch presses and keyboard activations stay native.
Mouse or pen hover can reveal tooltips. After touch, a synthetic mouse
enter cannot open a tooltip or pin-open the navigation dock.

Keyboard focus remains supported. Tooltip focus logic follows the Bits UI
pattern of avoiding pointer-triggered focus opening, using native
focus-visible and the shared input history. Native buttons and links keep
their standard press semantics. The Svelte Notes runtime is independent
and does not load a React interaction runtime.

Reference source: React Spectrum `5b5b089cd856dbf76a2b893fb75a588fb381838c` (useHover) and Bits UI `f49051a6262b7a7f5a4a735b9194ad7ffc35a0b5` (Tooltip).

Touching a previously mouse-hovered tooltip dismisses it immediately. A touch drag may start only on eligible, manageable files; a mixed selection that contains an ineligible file does not start a transfer. An interaction blocked while dragging is cancelled instead of committed. Native external file drops, scroll, pinch and file-transfer permission checks stay in the workspace engine.

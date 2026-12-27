# Design 4.01 — Core interactions

Use the shared ActionGroup for compact groups of actions with one Tab stop.
Radix Roving Focus 1.1.11, already used transitively by the tabs package,
handles arrow movement, wrapping, direction and disabled items. Buttons
keep their native Enter, Space and pointer behavior. Focus movement does not
commit an action or change a preference. This is the same focus model
documented by Bits UI for composite controls. The independent Svelte
runtime keeps its existing interaction code.

The shared component is used in Appearance and the My Study Files view
switcher. Existing tabs and dialogs continue using their Radix primitives.

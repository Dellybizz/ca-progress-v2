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

## Shared floating-layer behavior

Radix is the React interaction engine. Dialogs/drawers use Radix Dialog, tabs use Radix Tabs, buttons use Radix Slot and native button semantics. Floating popovers, action menus and tooltips now use the exact Radix DismissableLayer 1.1.11 already resolved in the lockfile, made explicit as a dependency. Floating UI remains the positioning engine (3.06); it does not own dismissal or focus. The existing menu adapter keeps its arrow navigation, Home/End, typeahead and disabled-item semantics.

## Interaction rules

- Only the top Radix layer handles Escape. Close a nested menu before its parent modal. Restore the opener on Escape and menu selection; never steal focus from a different target clicked or focused outside.
- Trigger clicks toggle an open floating panel without dismiss-and-reopen races. Focus moving outside dismisses nonmodal surfaces; Shift+Tab from menu items returns to the opener. Modal focus containment, route closure and scroll locking remain in the shared overlay.
- Tooltip is descriptive, not a dialog or menu. Escape dismisses the hint without taking focus; pointer or focus outside do not independently run a competing dismissal handler.
- Use native semantics for controls, the shared overlays/menu/tooltip for interaction, and the existing token-driven classes. Feature components must not add parallel document-level Escape or outside-click handlers for these surfaces.
- The Notes editor is separately compiled from Svelte. Bits UI's dismissible-layer and escape-layer patterns were reviewed: scoped lifecycle, topmost Escape ownership and outside interaction. Do not import React Radix into that renderer or install a second Svelte interaction library in the Next app. Its editor-specific interaction layer stays unchanged; migration of independent viewer/editor interaction and legacy feature-specific context menus requires separate regression coverage. 

## Verification

The live design test page already exercises the production components in Controls. The updated Storybook tests additionally cover open/close by the same trigger, Escape focus restoration, outside focus preservation and nested menu/modal Escape ordering. The existing light-desktop and dark-mobile gate remains required before production deployment. No schema or stored student data changes.

The floating navigation disclosure uses the same Radix layer for outside interaction and Escape. Its hover and pinning logic remains feature-specific; it no longer owns document-level dismissal listeners.

FileActionMenu and the Progress filter listbox now also use Radix outside interaction and topmost Escape. FileActionMenu retains geometry-related wheel, touch-scroll and resize closure and its shortcut semantics. Progress retains active-descendant keyboard navigation on its combobox.

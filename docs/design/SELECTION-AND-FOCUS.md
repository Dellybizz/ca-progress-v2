# Design 4.03 — Selection, focus and keyboard navigation

Reference review: React Aria's useSelectableCollection and ListKeyboardDelegate at `5b5b089cd856dbf76a2b893fb75a588fb381838c` (Apache-2.0) separate focus delegation, explicit selection, range extension and collection shortcuts. Bits UI's roving-focus-group at `f49051a6262b7a7f5a4a735b9194ad7ffc35a0b5` (MIT) scopes candidates, excludes disabled items and chooses a fallback tab stop when a focused item disappears. The existing Radix action groups and tabs already implement their native composite focus model and remain unchanged.

CA Progress adapts those behavior contracts using its existing file-selection algorithm (moved without changing the public workspace export), a framework-neutral focus-index/tab-stop helper, and native button semantics. No new dependency or copied upstream source is needed.

- Focus is independent of selection; only explicit activation, range gestures or select-all change selection. Use one primary Tab stop in a selectable collection and arrow navigation between candidates. Secondary file actions remain independently tabbable.
- Home/End go to the first/last candidate; arrow movement clamps at collection boundaries and respects RTL. File-manager vertical and page movements retain their grid geometry.
- Shift+navigation extends/contracts the anchored range, preserving separate additive choices. Filtered, removed and disabled keys are excluded. Ctrl/Command+A is scoped to the collection; Escape clears selection where appropriate. Never intercept editable controls, handled nested events or portal events.
- In My Study Files, selection is still scoped to query/page and all permissions, file opening, clipboard and drag logic remain in its existing owner. Tab navigation does not activate a file. Independent renderer/editor shortcuts remain unchanged.
- The shared SelectionGroup uses native pressed buttons, one primary tab stop, explicit selected-state feedback and skips disabled candidates. The Collections tab in the design system test page exercises its production implementation with synthetic data.

Verification: pure selection regression tests, existing file-manager selection tests, and Storybook keyboard tests for tab entry/exit, disabled skipping, arrow movement, Space, range extension and contraction, select-all, Escape, Home and End. No schema changes.

The folder tiles also use the central tab-stop helper with a location-scoped focused key, independently of selection. Folder menus remain independently keyboard reachable.

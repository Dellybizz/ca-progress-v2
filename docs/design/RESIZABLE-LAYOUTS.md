# Design 2.03 — Sidebars, panels and resizing

Use the shared resizable group, panel and separator in
`components/ui/resizable.tsx` for approved split layouts. The wrapper adapts
Shadcn's base resizable component from revision
`7d685c2bd1f478c9227ccf762c5724d98d15bbcd` and pins its React engine
`react-resizable-panels` to 4.28.1. Use the engine's pointer, keyboard,
size constraints and persistence APIs. The shipped notices are under
`public/licenses`. Paneforge is the Svelte counterpart and its runtime is
outside this React application.

Operations implements the Shadcn header/content/footer layout from 2.02.
Resize the sidebar at its separator with the pointer or arrow keys.
Double-click the separator to restore the default. The width preference is
local to the browser, and the existing mobile navigation replaces the desktop
sidebar at the central desktop breakpoint. The narrow layout uses the same
mounted route content.

The compact media rails are tool groups. The Practice answer viewer has its
own disclosure and mobile overlay behavior. Keep these existing modes and
permissions when a future feature introduces an adjustable split.

# Design 3.05 — Tabs, dropdowns, search and filters

Use the existing Shadcn/Radix-backed Tabs for mounted panels and optional
controlled selection. Dropdown actions follow the Shadcn menu keyboard
pattern, including arrow-key opening, focus movement, single-character
selection, and Escape. The app retains its existing menu adapter.

Destination search matches each query word across the name and description.
The academic search endpoint retains its own logic and permissions. The
design test page uses the same matching helper and demonstrates a filter
sheet with draft values, Apply, and cancellation.

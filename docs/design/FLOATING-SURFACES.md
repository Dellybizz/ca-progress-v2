# Design 3.06 — Floating surfaces

Use Floating UI through `lib/design/floating.ts` for anchored nonmodal
surfaces. The app reuses the exact DOM engine already present in the lockfile.
Element and point references share offset, flipping, shifting, sizing and
lifecycle cleanup. File and React Notes context menus retain their existing
actions, permissions and editor selection behavior. The tooltip is a shared
noninteractive description with keyboard focus, pointer hover and Escape.

Radix remains responsible for modal focus and dismissal. Viewer-specific
tool commands and the independent Svelte Notes editor keep their own
renderer contracts. The MIT notice is shipped under `public/licenses`.

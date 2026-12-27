# Design 2.05 — Scroll and fullscreen

The shared UI uses native scroll containers and CSS overscroll behavior.
Supporting mobile browsers use the CSS boundary. The existing touch handler
is a fallback for browsers without CSS support.

Acquire document scroll locks through `lib/design/scroll-lock.ts`.
Dialog, drawer, sheet and expanded-view locks can overlap. Closing one
surface leaves the remaining lock in place. Escape is handled by the top
lock owner. Stable scrollbar gutters reduce movement on classic scrollbars.

Use the existing viewer fullscreen hook for full-screen-capable renderer
surfaces. It follows native fullscreen change events and falls back to
the same in-page surface when native fullscreen is unavailable or denied.
Viewer-specific controls and route-specific workspace presentation retain
their current eligibility. The live test page exposes a sample scroll area
and fullscreen toggle under Layouts.

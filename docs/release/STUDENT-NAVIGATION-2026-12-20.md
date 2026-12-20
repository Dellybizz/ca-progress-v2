# Student navigation continuity — 2026-12-20

- Fixed the root CSS zoom discontinuity between Notes and other pages by using native scale consistently. The desktop header uses explicit 92px geometry and compact 64px dock height; mobile retains its responsive safe-area height. Community uses a stable scrollbar gutter.
- Added a moving active-tab background and a short content-only opacity animation; honors reduced-motion settings and does not transform Notes or remount the shared header.
- Existing prefetched Next.js links remain the standard navigation mechanism. The academic profile shortcut is now a prefetched Link, and My Files gets a route-level fallback. The loading bar is debounced and bounded; dynamic content can still need a fetch, and standalone/explicit fullscreen remains intentional.
- Database impact: none. No global stale-time override or private page caching; existing auth and strict test rules remain unchanged.
- Acceptance: source regression tests cover the contracts; full CI, deployed SHA and interactive browser checks are separate requirements. See REL-NAV-001.

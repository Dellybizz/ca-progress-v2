# Interactive public homepage V2 — preview

Route: /home-preview. The canonical /, authenticated dashboard routing, billing, Google OAuth, robots and sitemap remain unchanged. Preview inherits noindex and the proxy denies indexing. No private data or network calls are used by the sample demos.

## Decisions
- Reuse shared Button, Tabs, Progress, Input, Icon, BrandLogo and central tokens. Intrinsic layout reflows without device-specific duplicated markup. All demo state is component-local.
- Product visual storytelling through usable simulations instead of feature cards. No copied proprietary interface, external artwork, additional dependency, or public asset.
- Planner, Progress, Practice, timed test, sample resource search/preview, editable notes and a numeric ledger, course selector, file list/grid and preview, connected ecosystem, real billing and sign-in links.
- Sample academic prompts are original and clearly marked; no official material or live analytics claims. Test timer is a presentation-only timer, not a server-authoritative examination. Notes use a text area, not the full canvas renderer. Files preview synthetic text rather than accessing student files.
- Unfinished future concepts: live universal viewer, lecture/video demo, device-specific mockup and appearance control integration. No claim these are implemented; only advertise verified real features before canonical replacement.
- Production acceptance: full website suite, Storybook responsive gates, keyboard and phone/tablet fit; final owner review of preview prior to replacing canonical root.

## Student-tools revision

The preview removes the course-sales explorer. The public route reads only the published academic catalogue and verified official resource metadata, using existing server services and a narrow DTO. The tracker uses the same parent/child counting rule as production progress. All completions, handwritten notes, sample files and Pomodoro activity stay in client memory, and analytics reflect those demo actions. No account data is read or changed. The production root remains unchanged and the preview remains noindex. The interactive Storybook story uses explicitly isolated test fixtures.

## Scroll-led workspace tour

Bound all hero tabs to the same native-scroll panel. Reuse the actual ResourcesPreview with an explicit isolated demo mode, real published material metadata projected to non-resolving document identifiers, local study-list state, no PDF cover loading or viewer navigation, and no full-page scroll lock. Tour scenes use one-time IntersectionObserver entries, central motion tokens and both reduced-motion preferences. Automatic demo completion, notebook format insertion, file-folder navigation and a ten-second focus session are isolated from accounts and stop overriding controls after manual interaction. Analytics shows only demo activity. Other student tools use safe local presentation adapters; the real Notes editor, private file storage and student mutation services are not mounted on a public route. No database migrations. The root homepage and SEO settings remain unchanged.

### Asset validation
The public timer ring is a dynamic elapsed-time data diagram: its stroke offset is computed from real demo timer progress; the book/action glyph remains the central Icon component. The icon checker records exactly one non-icon SVG exception for this file, consistent with the production Study timer's existing progress visualisation exception. No icon catalogue, branding or public asset bytes changed.

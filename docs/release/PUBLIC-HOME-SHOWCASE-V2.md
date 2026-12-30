# Interactive public homepage V2 — preview

Route: /home-preview. The canonical /, authenticated dashboard routing, billing, Google OAuth, robots and sitemap remain unchanged. Preview inherits noindex and the proxy denies indexing. No private data or network calls are used by the sample demos.

## Decisions
- Reuse shared Button, Tabs, Progress, Input, Icon, BrandLogo and central tokens. Intrinsic layout reflows without device-specific duplicated markup. All demo state is component-local.
- Product visual storytelling through usable simulations instead of feature cards. No copied proprietary interface, external artwork, additional dependency, or public asset.
- Planner, Progress, Practice, timed test, sample resource search/preview, editable notes and a numeric ledger, course selector, file list/grid and preview, connected ecosystem, real billing and sign-in links.
- Sample academic prompts are original and clearly marked; no official material or live analytics claims. Test timer is a presentation-only timer, not a server-authoritative examination. Notes use a text area, not the full canvas renderer. Files preview synthetic text rather than accessing student files.
- Unfinished future concepts: live universal viewer, lecture/video demo, device-specific mockup and appearance control integration. No claim these are implemented; only advertise verified real features before canonical replacement.
- Production acceptance: full website suite, Storybook responsive gates, keyboard and phone/tablet fit; final owner review of preview prior to replacing canonical root.

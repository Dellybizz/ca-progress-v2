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

## Production-component tour — 30 December 2026

The preview now consumes the production ProgressTracker, PlannerClient, PracticeOverview, TestCentre, ResourcesPreview, NotesV2Workspace, FileManager, StudyTimer and extracted AnalyticsWorkspace rather than simplified visual lookalikes. The Progress and Analytics use the same analytics calculator. Published academic data includes subject slug, group code and chapter section key. Demo progress saves and planner/focus updates stay local, use guest context and never invoke account mutations. FileManager's existing preview mode receives sample metadata and no private access/preview URLs. Notes runs the existing Svelte build with a separately named demo database and preference keys, disabled cloud backup and bridge, and sandboxed embedded navigation. Demo notebooks may persist locally under the demo namespace; they do not load the normal notebook database. Practice overview and Test Centre navigational destinations open production routes; the tour does not create real practice/test sessions. Resource document controls navigate to /resources without providing a document viewer URL.

The scroll timeline follows MDN CSS view progress timelines (https://developer.mozilla.org/en-US/docs/Web/CSS/Guides/Scroll-driven_animations/Timelines) and ScrollTrigger's scroll-scrub pattern (https://gsap.com/docs/v3/Plugins/ScrollTrigger/). Existing central motion preferences, native scrolling, CSS view timelines and one passive animation-frame geometry loop provide the transition and current-section indicator without adding a library or locking scroll. The root site and all indexing/billing/auth configuration remain unchanged. Verify live after canonical release; final acceptance remains the owner's review.

## Production build recovery

The production Next.js webpack build reproduced the CSS minifier failure on the preview stylesheet. The tour uses a single animation-frame scroll observer to update section position, with token-based CSS transforms and complementary active-section highlighting. Native scrolling and both motion preferences are supported. The public Resources tour links directly to the real library from document cards. Destination coverage includes all nine workspace links.

## Progressive visitor tour

Each feature opens its own workspace. Section shells render immediately and load their interactive content near the viewport. The public Resources response contains published metadata and opaque demo identifiers, with document actions requiring confirmation. Progress and Analytics render simplified running examples. Save progress uses the existing sign-in flow to open the student's own progress page. Practice and Tests reuse the original tour's illustrative questions.

The Notes scene opens a dedicated tour surface using the production Notes document, format, canvas and ink engine. The short sample is transient. Pen, eraser and undo are available after choosing to write. Six seconds of inactivity restores the sample working and restarts the loop. The viewer does not consume page scrolling while idle, and forwards wheel movement to the parent while active. The account editor and data remain isolated.


### Browser interaction recovery

Use framework-independent React lazy imports inside each near-viewport Scene and a local Suspense boundary, retaining split chunks while allowing Storybook to exercise exactly the same client UI. The resource interaction waits for the actual loaded control, and the modal exit checks wait for the shared Radix exit/focus lifecycle to complete before checking restored accessibility. The build and Storybook gates remain mandatory; no unrelated release gate is relaxed.

The first browser rerun passed the tour on desktop and tablet, while mobile exposed delayed section activation during anchor jumps. Explicit feature links now activate their destination immediately in addition to the intersection observer; direct URL fragments activate the same destination. This preserves lazy mounting for sections the visitor has not visited, without depending on the observer timing when navigation is explicit.

## Connected scroll journey

The preview uses the site's pinned Motion engine to connect the opening workspace, Progress, Planner, Resources, sample PDF, Notes, Practice, Tests, My Files, Focus and Analytics. The desktop work area stays in the same column while scenes progress. Mobile keeps normal vertical scrolling. Both reduced-motion controls disable decorative movement. Techniques from Scrollama and Codrops inform the sticky layout and surface formation. Their source, assets and runtimes are not included.

The real guest dashboard is reused at both ends. The existing question samples can be answered in Practice or under a three-minute test clock. The real PDF viewer opens a purpose-built, read-only example with three pages and reacts to forward and reverse scroll. A visitor can take over the PDF controls or try the deliberately isolated Notes workspace. Actual workspace links and search indexing are preserved. The preview remains noindex; the public homepage is not changed by this package.

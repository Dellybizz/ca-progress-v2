# Central animation timings and easing · 5.01

The canonical CSS registry in app/styles/tokens.css owns duration, delay and easing. It generates the public token mirror and the Tailwind transition defaults. The web shell and mobile app load the same registry. The Notes Svelte button adapter resolves its required aliases from that registry.

| Tokens | Use |
| ---- | ---- |
| motion-micro, motion-fast, motion-feedback, motion-base | Button, focus, hover and compact feedback |
| motion-enter, motion-move, motion-surface, motion-expand | Dialogs, navigation, drawers, sidebar and viewer chrome |
| motion-measure, motion-reveal-delay, motion-emphasis | Progress changes, delayed loading affordances and longer entrances |
| motion-spinner, motion-shimmer, motion-float, motion-ambient | Existing visual cycles |
| ease-standard, ease-enter, ease-exit, ease-balanced, ease-emphasized | Central aliases for the pinned Open Props curves |
| ease-linear | Native CSS linear timing for steady motion |

The system accessibility setting and CA Progress preference remove decorative delays and collapse durations while allowing CSS completion events. Use instant for deliberately immediate state changes. Keep scroll, input response and pointer movement native. Animation timelines, geometry, loading contracts and feature-specific keyframes remain with their consumers. Engine-owned gesture physics, protected document content, network timeouts and save deadlines serve different purposes from visual timing.

Use npm run design:check to verify the token contract. Storybook checks real buttons and the Tailwind bridge at each standard viewport, with and without reduced motion. The guard prevents raw durations and easing in first-party CSS and rejects stock timing utilities that would bypass the central scale.

[Upstream easing source at the approved Open Props revision](https://github.com/argyleink/open-props/blob/f39ab7c377a0e047f930982e3611bbc95254a260/src/props.easing.css)

## Hover, press and selection · 5.02

The pinned Motion 12.42.2 gesture engine supplies hover and press state to shared buttons, tabs, menu-select triggers and viewer toolbar controls. The adapter also uses CA Progress's 4.02 compatibility-pointer policy. It does not dispatch clicks or change selection. Radix, native controls and the 4.03 selection engine remain responsible for state, focus and activation.

The shared stylesheet uses the central timing and easing for color, inset press outlines and selection indicators. Button press feedback does not affect dimensions or transform the target. Shared tabs fade their indicator when their actual ARIA selection changes. Use the data-selection-indicator slot on outline icons that fill when a shared button is pressed, such as resource bookmarks. Use native CSS feedback for plain links and buttons, passive cards, native form controls and the independently built Notes button. The Notes build consumes the same button rules. Document content and engine-owned editor/viewer interactions follow their existing contracts.

Both appearance and OS reduced-motion preferences keep state cues visible while making changes effectively instant. Do not add page-local Motion whileHover and whileTap effects. Exercise the shared component with keyboard, mouse, touch cancellation and reduced motion in Storybook.

[Motion source and MIT licence](https://github.com/motiondivision/motion) · [Project licence copy](motion-LICENSE.txt)

## Menu, modal and drawer transitions · 5.03

Shared modal, side drawer and bottom sheet use distinct CSS entry and exit keyframes with Radix Presence. Backdrop and panel use the same exit duration, and Radix keeps focus and the scroll boundary until the visual layers leave. The drawer enters from its logical edge and the sheet enters from the bottom.

Shared menus, the navigation dock and My Files context menus use Motion AnimatePresence with token-driven CSS transitions. Dismissal releases the Radix layer and interactive content immediately. Motion retains an inert presentation until its CSS exit settles, using the browser animation completion rather than a separate timer. Reopening reverses the transition. Floating UI supplies the computed side for directional motion. Resources and Progress pickers inherit the menu transition through their shared filter choice component. The Notes selection tools share the entrance and still dismiss immediately. Tooltip and specialist renderer lifecycles are independent.

The 5.01 registry supplies duration and easing to both paths. Site and system reduced motion shorten transitions while preserving cleanup. Storybook exercises dismissal order, focus restoration, canceled exits, and reduced motion across the production controls.

[Motion AnimatePresence documentation](https://motion.dev/docs/react-animate-presence)


## Live animation review
The no-index student route /animation-test exercises production controls, the approved Resources rail (including adjacent content movement), modal, side drawer, filter sheet, menu, tooltip, hover/press/selection, tab changes, disclosure, progress, loading, feedback and drag/swipe examples. The appearance controls expose real browser motion preferences; all sample interactions are local. Keep the page connected to the existing components as motion phases are added; do not duplicate the production animation engine or timing values.

## Layout and component transitions · 5.04

The pinned Motion projection engine handles layout changes through the shared LayoutMotionGroup, LayoutIndicator, LayoutItem, and LayoutScrollRegion. The adapter converts the CSS duration to seconds and reads the existing standard easing. Motion's layout features load on demand. Both system and site reduced motion disable projection while keeping committed content and selection cues available.

Shared tabs, the card/list switch, and segmented and academic filters move a decorative selection indicator between options. The underlying native controls and focus model remain in place. Each group has its own Motion layout ID namespace. Resources cards use position-only projection for retained items when the committed result IDs change. The results scroller participates in projection measurements. Scrolling, search updates with identical result IDs, and responsive resize do not request a new reflow animation.

Pointer and keyboard sorting retain dnd-kit transforms. Resizing, continuous rail width changes, native disclosure geometry, and specialist viewer motion retain their current owners. Avoid projecting a whole live pane or scaling its text during a layout transition. Use position-only mode for stable record IDs and preserve one interactive DOM tree.

The Animation test page exercises actual card reordering. Browser tests verify keyboard focus, DOM identity, motion without stretching card content, and reduced motion. The design architecture check rejects page-local Motion layout IDs and measurement configuration.

[Motion layout animations](https://motion.dev/docs/react-layout-animations)

## Page navigation transitions · 5.05

The shared PageNavigationLink keeps Next Link prefetching, history, scroll options, and modified-click behavior. A same-area revisit through the primary navigation can use the native View Transition API. Capture is restricted to the routed workspace. The header, bottom navigation, and global controls stay live. Route keys become eligible after a commit in the current tab and the record is bounded.

Next owns the route update and commit. A short snapshot deadline releases slow or interrupted captures. The transition also releases on Back, redirects, loading states, a fullscreen workspace, or a change to reduced motion. Editors, document viewers, authentication, modal overlays, and large snapshots stay outside native capture.

Ordinary committed routes use the lightweight Motion opacity effect on a clipped, noninteractive layer. This covers cold links, programmatic routes, browser history, and browsers without native transitions. Editors and viewers avoid page effects. Resources, Planner and Progress (including their preview and child routes) use immediate navigation on entry and exit in both native and fallback paths. The primary navigation selection plate also snaps to the next destination without sliding or fading whenever either route uses immediate navigation. These three route-level loading placeholders stay static, retaining their geometry and accessible loading status; other loading and task progress retain their local motion. Declare the root smooth-scroll configuration via Next's data-scroll-behavior attribute so router-managed scroll resets and history restoration do not animate, while deliberate local scrolling retains its policy. Keep manual filter and local selection transitions; do not layer a workspace fade over them. Search text, ordinary filters, and fragment changes preserve their existing interactions. Both animation paths use the 5.01 tokens and honor the site and device reduced-motion preferences.

[Native View Transition API](https://developer.mozilla.org/en-US/docs/Web/API/Document/startViewTransition) · [Motion animation](https://motion.dev/docs/animate)

### Dependent filter layout
Use `FilterReveal` in the central collection controls for conditionally applicable filter rows. It animates the actual grid track from zero to intrinsic height with `motion-move` and `ease-standard`, the same timing as the selection indicator. Subsequent controls flow with the transition instead of jumping to the new position. Keep the same DOM identity and native radio semantics; the hidden row is inert and excluded from the accessibility tree from the instant the committed filter changes. Respect both motion preferences and verify intermediate geometry, not just the final state.

## Loading and progress animations — 5.06

The canonical tokens and generated public mirror contain the Open Props spin and blink keyframes with CA Progress timings. Use the loading animation aliases for spinners, quiet status indicators, skeletons and indeterminate progress. The shared skeleton sweeps a decorative overlay. Existing route skeletons can use the background sweep with their own placeholder geometry. Both site and system reduced-motion preferences leave static loading indicators, and the same CSS works before hydration.

Use Progress with its label and ProgressTrack when a feature supplies its own framing. Pass the actual value and maximum or pass null when the amount of work is unknown. Known zero and unknown progress are distinct for visuals and assistive technology. Determinate fills use the central width transition, and their accessible value updates immediately. Native progress controls that already render task values, native media controls, the study timer ring and third-party renderers keep their own semantics and presentation. Only application-owned loading chrome uses these animations.

The CSS guard rejects direct use of spinner and shimmer duration tokens outside the registry. Storybook exercises an unknown operation, known zero, a measurable update, both motion preferences and a quiet loading fallback.

[Pinned Open Props animations source](https://github.com/argyleink/open-props/blob/f39ab7c377a0e047f930982e3611bbc95254a260/src/props.animations.css) · [Project licence copy](OPEN-PROPS-LICENSE.txt)

## Reduced motion and constrained devices — 5.07

The appearance bootstrap resolves motion before website hydration. The bundled native shell starts the same controller before mounting. A site setting or OS reduced-motion preference takes priority. Lightweight mode applies when the browser reports Save-Data, 2 GiB or less of device memory, or two or fewer logical processors. Missing or unusable hints leave standard motion available. Hardware hints stay in memory on the device. The controller updates when supported preferences change and does not run a benchmark or poll the device.

Both nonstandard modes avoid page snapshots, optional Motion projection and animated application scroll. Lightweight mode retains short control and overlay feedback, static skeletons and unknown-progress indicators, and small spinners. It pauses ambient loops and removes decorative backdrop blur. Reduced motion also stops spinner movement and shortens CSS exit durations enough to preserve completion events. Drawing, drag input, keyboard navigation, focus, and file contents retain their existing behavior. Independent renderers continue to own document, media and drawing behavior.

Use the shared motion hook and scroll behavior helper for JS effects. Use the canonical CSS aliases for timings, motion and visual effects. The Animation Test page can preview lightweight mode for the current document, with accessibility preferences still taking priority.

[MotionConfig reduced-motion policy](https://motion.dev/docs/react-motion-config) · [CSS reduced motion](https://developer.mozilla.org/en-US/docs/Web/CSS/@media/prefers-reduced-motion)

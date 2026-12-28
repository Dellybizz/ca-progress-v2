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

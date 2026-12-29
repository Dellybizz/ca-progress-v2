# Rendering and component optimisation 6.01

Use React and Next.js render boundaries before adding a rendering library. Measure the work caused by a specific interaction. Keep derived data separate from transient UI state. Memoize a component only when its props can carry stable identities and it has measurable repeated work. Compare render work with React Profiler or a deterministic browser fixture. Keep timing results separate from real production navigation latency.

## Adopted paths

- Progress builds subjects and sections in catalogue order with one section lookup per visible chapter. Filtering is memoized by actual criteria. The summary still follows saved progress and academic filters. Stable leaf records skip renders when another milestone changes. Saving still disables the same controls and uses the existing batch path.
- Resources keeps result-page slicing, filter options and bookmark lookup tied to their inputs. Scroll handlers record position in memory. The session snapshot uses the same key and persists the offset on a route exit, page hide or ordinary state change. This avoids synchronous session storage work during scroll.
- The shared shell uses one viewport measurement per animation frame for resize, orientation and visual viewport scroll events. Unchanged rounded geometry and keyboard state do not write the root again. The display-mode listener is independent of viewport movement.
- The student shell starts independent attempt and guest checks together. Profile and avatar lookups still wait for account verification.

A synthetic 94-chapter, six-subject fixture produced identical grouping with 94 section lookups instead of 3,136. On the development host, the median for 1,000 iterations was 8.76 ms versus 132.36 ms. These results measure grouping only. The release tests verify order and lookup count. The Storybook browser stories exercise real milestone updates across 123 rows and session scroll persistence. Keep fingerprinted assets, authorization, document contents, native input and login behavior in their existing owners. Repeated leaf objects derived from data must be replaced when those data change.

[React Profiler](https://react.dev/reference/react/Profiler) · [React memo](https://react.dev/reference/react/memo) · [Next.js Server and Client Components](https://nextjs.org/docs/app/getting-started/server-and-client-components)

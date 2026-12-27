# Design System 2.01 — Responsive breakpoints and container queries

## One source

The existing Tailwind CSS 4.1.18 compiler (MIT) remains the responsive engine. See [Tailwind responsive design](https://tailwindcss.com/docs/responsive-design) for mobile-first, max/range and container variants. No new CSS framework, observer-based layout engine or default Tailwind palette is installed.

Edit `app/styles/tokens.css` and run `npm run design:sync`. The generated Tailwind theme, public stylesheet mirror and typed runtime query helpers all follow the same registry. CI rejects stale queries or generated files.

| Viewport | Default |
|---|---:|
| Small phone | 360px |
| Phone comfort | 375px |
| Phone | 390px |
| Large phone | 430px |
| Content comfort | 700px |
| Tablet | 720px |
| Desktop | 900px |
| Wide | 1200px |
| Expanded | 1500px |

Use unprefixed mobile-first styling and named variants for the overall layout:
```tsx
<div className="ca:grid ca:grid-cols-1 ca:tablet:grid-cols-2 ca:desktop:grid-cols-3" />
```

Use the native Tailwind max variants (e.g. `ca:max-tablet:hidden`) or stacked ranges (e.g. `ca:tablet:max-desktop:grid`), not arbitrary breakpoints. New variants compile to native media queries, with no JavaScript for layout.

## Containers

The component's usable width is a different constraint from viewport size. Use `ca:@container/data-view` and `ca:@data-table/data-view:block` for the named 700px data-table threshold. The shared DataTable changes from cards to a table at that available width, even on a desktop screen with a narrow side panel. The existing progress component's 520 / 620 / 680px container thresholds remain independent named roles. Use named containers when nesting components; avoid a container on every wrapper, since containment affects intrinsic sizing.

## Existing query migration

All 93 inventoried first-party app/component/native/spreadsheet stylesheets are checked. Existing raw CSS width rules retain their exact values and order, but carry a generated-value annotation before the rule, for example:

```css
/* cp-responsive: viewport:tablet-prev */@media (max-width:719px) { /* existing feature */ }
/* cp-responsive: container:progress-medium */@container (max-width:620px) { /* existing feature */ }
```

The annotation is the binding, not the numeric literal. `design:sync` resolves its value from the central registry and updates the numeric CSS condition. This allows standalone first-party styles to remain real browser CSS without runtime preprocessors. Derived `-prev` and `-next` roles preserve the old inclusive integer cutoffs (e.g. 719 or 899), rather than silently shifting older layout geometry. New Tailwind variants use native fractional-width ranges. Historical fit widths are centrally catalogued and grandfathered by file/count; do not introduce new fit exceptions. Height, print, orientation, touch, and motion queries retain their own semantics. Vendor bundles remain upstream-owned.

For JS behavioral branching only, import `viewportAtLeast`, `viewportAtMost` or `viewportBelow` from `lib/design/responsive.ts`. Components should use CSS for layouts and ResizeObserver only for genuine measured geometry.

## Verification

- `npm run design:sync` regenerates the bindings, Tailwind bridge, JS and public mirror.
- `npm run design:check` verifies all first-party width queries, no new legacy fit uses, and the previous design contracts.
- `node --test tests/design-responsive-2.01.test.mjs` exercises registry mutation, compiler output and runtime bindings.
- Storybook uses the central phone and boundary widths. Its native Vitest browser gate checks the responsive story at the exact tablet, desktop and wide boundaries and one pixel below each, in addition to the normal full component suite. The story demonstrates the real DataTable at independently resized widths.

The initial migration preserves existing per-feature layouts rather than flattening all special cases into three viewport sizes. It introduces a single responsive contract for all current and future work.

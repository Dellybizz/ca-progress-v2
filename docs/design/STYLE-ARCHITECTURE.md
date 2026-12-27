# Design System 1.02 — global styling architecture

Binding implementation contract, subordinate only to the central `DESIGN.md` and token registry. Adopted from [Tailwind CSS v4.1.18](https://github.com/tailwindlabs/tailwindcss/tree/6db2a6d637ed12489f9fd5a64ca394d934eb14f4) (MIT); dependency versions are locked. The full upstream compiler and PostCSS adapter run during build, not in the browser.

## Ownership and cascade

1. `app/styles/tokens.css`: all common design values and theme/density roles (Open Props foundation from 1.01).
2. `scripts/design/utility-framework.mjs`: derives the CSS-first utility theme from those tokens; emits `app/styles/framework.css`. No duplicated palette, stock Tailwind defaults, foreign reset or runtime CSS CDN. The layer order is theme, base, components, utilities; the site keeps its existing base.
3. `app/globals.css`: one root entrypoint; reviewed global import order preserves canonical shell priority. Existing unlayered compatibility styles retain precedence over the new layered utilities until deliberately migrated. This avoids accidental visual changes in current pages and viewers.
4. `app/styles/components.css`: shared primitive styling; existing class APIs remain valid. Card body and status/empty actions now compile through the same utility engine. Existing local modules remain scoped feature composition, not competing design systems.
5. `config/design/style-entrypoints.json`: reviewed global file inventory and exact root import order. A new global file or import requires deliberate central architecture review. New CSS modules need not be added to the global inventory.

## New work

Use shared components when they exist. Use explicitly named utilities for local layout, visuals and responsive variants:

```tsx
<section className="ca:grid ca:gap-3 ca:p-4 ca:bg-ui-surface ca:text-ui-text ca:rounded-ui-md ca:tablet:grid-cols-2">
  ...
</section>
```

- `ca:p-4` uses the shared semantic spacing role; it inherits density changes. `ca:p-s16` uses a shared physical size role. `ca:min-h-touch` uses the site's touch target.
- Colours are named UI roles, not a library palette. `ca:dark:...` follows the root's selected theme; normally semantic colours already adapt automatically.
- `ca:tablet:...`, `ca:desktop:...` and `ca:wide:...` use named viewport tokens generated from the registry at build time.
- Use scoped CSS modules for structural/complex selectors; reference central CSS variables or `@reference` the root when applying a named utility. Avoid arbitrary utilities, interpolated utility class names, !important modifiers, inline static UI styling, duplicate root variables and extra global resets. Measured geometry and document contents are independent.
- Use `npm run design:sync` and `npm run design:check`. The tests exercise actual CSS compilation, token mapping, responsive and theme variants, source discovery, and lack of a stock palette.

## Compatibility and acceptance

The repair of 1.01 audited all first-party app/component styles and the spreadsheet viewer, including styles not imported directly by the root. Duplicate root declarations in superseded dashboard drafts were removed, redundant local UI aliases eliminated, and the deliberately light Notes paper scope is now owned by the token registry. The grandfathered literal ledger covers the complete audited stylesheet inventory, not an incomplete subset. Existing inline styles, vendor-rendered frames and separate native bundled application are not entirely normalized by 1.02; their feature adapters remain migration work. No database or permission changes. No claim of production acceptance until full hosted checks and live visual inspection pass.

From 2.01, all width roles, native container variants and synchronized compatibility queries follow the [responsive contract](RESPONSIVE.md).

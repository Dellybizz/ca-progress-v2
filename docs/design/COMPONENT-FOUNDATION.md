# 3.01 — UI component foundation
## Sources and ownership
- [shadcn UI registry](https://github.com/shadcn-ui/ui/tree/7d685c2bd1f478c9227ccf762c5724d98d15bbcd/apps/v4/registry/new-york-v4/ui), MIT: Button, Badge, Card, Input, Native Select, Skeleton, Progress and Tabs structure.
- [shadcn-svelte registry](https://github.com/huntabyte/shadcn-svelte/tree/bca34ee5996de4a66df8be376961b09a1d95cdb2/docs/src/lib/registry/ui), MIT: Svelte button component/ref/props/slot model.
- Direct runtime packages: CVA 0.7.1 for variants, Radix Slot 1.2.4 for composition, Radix Tabs 1.1.13 for focus and keyboard navigation. No second theme or preflight. Licenses are retained here and distributed with the Notes build for its adapted components.

## Authoring contract
- Import production components from `components/ui/`. Use `buttonVariants` and `badgeVariants` only where a component cannot be used. Maintain `data-slot`, `data-variant`, and `data-size` contracts; these are stable implementation hooks, not permission gates.
- Existing semantic variants and CSS selectors retain their API. Button defaults to the native button type, preserving existing forms; when composing links with `asChild`, supply a single semantic child. Do not use links for form submit actions.
- Input and native Select retain native browser behavior and labels, unique IDs (use explicit `id` when another control references a field), additive accessible descriptions and error states. Native select is intentional for accessibility/mobile platform controls.
- Tabs use Radix's roving focus and keyboard navigation; inactive panels remain mounted and hidden to protect drafts and state.
- Notes is a Svelte 5 app built separately from pinned Brainotes. Its confirmation and rename buttons consume the same bundled CVA function and token-driven CSS generated at build time; its local theme remains the color source for the independent editor. No new second dependency registry or editor engine.
- Keep feature-specific geometry and specialist rendering in their existing owners. Dialogs, overlays, menus, data tables and specialized viewer/editor controls are not replaced speculatively by this foundation package. Later assigned component packages extend this shared foundation.
- Add production Storybook stories and regression tests for changes; never create screenshot-only replicas. Existing route-specific legacy controls are migrated as their assigned packages require, not claimed to be fully converted by 3.01.

## Validation
- Test component behavior, source provenance, package lock, Svelte integration, light/dark and mobile/desktop Storybook variants.
- Keep existing application APIs and UI geometry compatible. Verify release and production in the normal coordinated release workflow.

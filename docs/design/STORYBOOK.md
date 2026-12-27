# 1.06 — Component development and previews

## Canonical environment
Use upstream [Storybook](https://github.com/storybookjs/storybook), pinned at 11.1.0 with its official Next.js/Vite framework, Docs, Accessibility and Vitest addons. The compatible Vitest/Playwright dependencies are pinned in the lockfile. Do not reimplement the explorer, controls, accessibility scanner or test runner. Upstream packages retain their license notices.

The preview imports `app/globals.css`, production components, the central icon catalog and the same appearance controller/contract as the application. Theme, accent, density and reduced-motion controls alter the actual production CSS attributes; the preview has its own storage key. Story-only layout utilities are generated from a Tailwind reference to the same production framework, without scanning story directories in production. The native viewport toolbar supports small phone, phone, tablet and desktop. It is a development environment, not a student-facing feature or a separate design system.

## Run locally

```sh
npm ci
npm run storybook
npm run build-storybook
npx playwright install chromium
npm run test:storybook
```

Open http://127.0.0.1:6006. Inspect Docs and Controls, switch appearance and viewport, and use the Accessibility and Interactions panels. Static output is `storybook-static/`, ignored by Git and outside production's public directory. Only the fingerprinted shared assets are served, not the full production public tree.

## Required for future contributions

- Add or update CSF stories for every shared production component and its relevant variants (default, loading, disabled, error, empty, long content, etc.). Use real component imports and their public APIs, never preview-only copies or CSS overrides.
- Put stories in `stories/` or colocate them under `components/` or `app/`. Reuse shared design primitives, icons and semantic tokens.
- Use synthetic fixtures; mock network and navigation when necessary. No private student data, credentials, real mutations or production service dependencies.
- Add native play functions for important interactions: keyboard, focus, selection, input, dismissal and other behaviors appropriate to the component.
- Run the governance test, static build and browser suite before integration. The browser suite runs Chromium at 1440px light and 390px dark/compact/reduced motion; accessibility findings fail the suite. Toolbar inspection at other sizes and accents remains necessary for changes that affect them.
- CI builds the preview and runs the same browser tests on the supported Ubuntu 24.04 runner. The production release workflow calls this gate before its existing deploy job, preserving that job’s runner and credentials. The generated preview is available as a repository workflow artifact, not an exposed production route.

## Initial coverage and fixes

The initial catalog covers all 19 shared UI modules and central BrandLogo. The 51 stories include buttons, inputs, select, tabs, cards, badges, status and empty states, progress, skeletons, toasts, avatars, icons, overlays, popovers, tables and lists, chart frames, page headers and adaptive primitives. Initial browser testing revealed insufficient contrast in the light faint-text token and dark destructive button text. These were corrected in the canonical token/component owner, not in Storybook overrides.

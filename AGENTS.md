# CA Progress permanent development guidance

Work through four approved phases in order: backend architecture and system rules, interactive Practice, strict Tests, and the complete PDF Resource Library. Begin with the read-only audit. Read the approved project documentation before each package. Implement only the assigned package, report the result, correct outstanding problems, and stop at the package boundary. Wait for an assignment before starting an unrelated package, not during authorized work. The original Phase 1 packages are owner-approved and the backend is deployed. Continue at the assigned package boundary.

Preserve existing functionality and compatibility. Reuse the approved stack and avoid unnecessary dependencies. Keep secrets private. For in-scope CA Progress website work, use the established GitHub release branch and Cloudflare production workflow without requesting repeated approval. Diagnose and fix in-scope release failures, retry, and verify the live build before reporting success. Respect explicit hold instructions and required platform approvals. Do not run destructive database operations. Record architectural decisions, reasons and unresolved issues.

Use one central question repository. Preserve original documents, numbering, marks, numerical values, attempts and occurrences. Version changes and retain historical answers. Distinguish exact repeats from variants, and PYQ frequency from RTP and MTP. Check applicability for a specific exam attempt. Never fabricate academic information or publish unverified material. Record reproduction and adaptation permission.

Practice and Tests use the same academic repository. Practice may reveal answers and hints. Strict Tests withhold both and use server deadlines, frozen papers and locked submitted or expired responses. Keep student data private and deduplicate analytics.

Use the approved PDF cover, corner watermark and light background watermark. Preserve academic structure, spacing, margins and pagination, including full exam instructions. Avoid excessive blank space. Include a functional View Original PDF link and required attribution. Render and compare every page with the original before approval. Confirm publication rights.

Every package closes with completed work, changed files, database impact, actual test results, existing behaviour verified, independent decisions, blockers, remaining work and an explicit acceptance verdict. Update the decision log, changelog and phase status. Stop at the package boundary.

## Permanent content and release references

Read the [content creation rules](docs/academic-content/CONTENT-CREATION-RULES.md), [PDF names](docs/academic-content/PDF-NAMING-CONVENTIONS.md), [upload contract](docs/academic-content/UPLOAD-CONTRACT.md) and [answer management rules](docs/academic-content/ANSWER-MANAGEMENT-RULES.md) before preparing or uploading academic material. Preserve separate question and answer artifacts, verified source identity, rights and version history. Treat original ICAI PDFs as references for prepared academic content. Production OCR of originals is optional for this workflow. Preserve OCR used by other features.

Use the [website-wide pre-release checklist](docs/release/PRE-RELEASE-CHECKLIST.md). Append new outstanding requirements there with permanent IDs and record verification evidence without marking deferred checks as passed. Continue ordinary security regression testing and correct discovered vulnerabilities. Maintain the [academic decisions](docs/phase-01-backend/DECISION-LOG.md) and [phase status](docs/phase-01-backend/PHASE-STATUS.md).

Read the [permanent Phase 2 UI and development instructions](docs/phase-02-practice/PERMANENT-UI-INSTRUCTIONS.md) before each of the eight Practice packages.

## Permanent public asset system

Read [the asset system contract](docs/design/ASSET-SYSTEM.md) before adding or replacing logos, icons, fonts, illustrations, marketing artwork or other shared public visuals. Use semantic IDs in `config/assets/catalog.json` via `assetUrl` / `AssetImage`, approved placement policies via `BrandLogo`, and the canonical typed `Icon` component. Do not introduce duplicate logo paths, external asset hotlinks, or one-off icon libraries. Do not place any private files in public assets or cache them. Run `npm run assets:sync` for changed source files, commit the generated fingerprinted copies, and require `npm run assets:check` plus full CI. Existing academic PDFs and student file storage are not part of this catalogue.


## Permanent global Design System 1.01 and future phases

- `DESIGN.md` is binding for all page and feature work, regardless of author, tool or model. `app/styles/tokens.css` is the single source of truth for visual tokens; use its semantic roles and shared size scale, not separate page-level defaults.
- Do not redefine reserved tokens outside the registry, add unmanaged static UI colours, spacing, borders, sizing or shadows, or bypass the system with inline UI styling. Dynamic measured geometry and user document contents are exceptions, not independent visual themes.
- New independently rendered first-party surfaces must load the generated `/design/tokens.css` mirror and consume its roles; propagate the selected theme and accent. Do not edit the mirror directly.
- Run `npm run design:sync` for registry edits, `npm run design:check` and the normal tests before merging. Do not edit `config/design/legacy-css-literals.json` to bypass the check. A deliberate reviewed exception must document why a shared token cannot express it.
- Extend the same central contract for later categories (motion, icons, placement, components) as those phases are approved. Do not introduce competing design systems or new conflicting documentation.


## Permanent global styling architecture — Design System 1.02

- Real Tailwind CSS v4 is the website-wide build-time utility compiler. Use the `ca:` prefix and the theme bridge generated from the central token registry. Never import the Tailwind default theme or Preflight, another utility framework, or a page-specific Tailwind configuration.
- Use existing shared primitives first, then static named utilities (examples: `ca:bg-ui-surface ca:text-ui-text ca:p-4 ca:rounded-ui-md`); use scoped CSS modules for complex feature composition and existing dynamic geometry. Keep UI colour, spacing, sizing, border and shadow values token-driven.
- Existing global selectors remain in the reviewed compatibility cascade. Do not introduce a new global stylesheet/import or unscoped override without deliberately updating `config/design/style-entrypoints.json` and explaining ownership. No arbitrary-value, important-flag or dynamically constructed Tailwind classes.
- `npm run design:sync` regenerates both mirrors; `npm run design:check` validates tokens, the generated Tailwind bridge and the architecture. Normal tests compile the real root stylesheet. See `docs/design/STYLE-ARCHITECTURE.md` for the contract. This is mandatory for every author.


## Permanent autonomous execution and approval protocol (owner authorized)

Assignment of a package authorizes the entire in-scope implementation, integration, testing, debugging, optimization, and authorized release. Do not repeatedly ask for routine decisions, permissions, confirmations, or next-step approvals; make reasonable technical decisions independently, choose compatible approaches, keep the owner informed with concise progress updates, and continue without waiting for replies. The owner's silence does not require pausing. Respect explicit instructions to pause, stop, or change direction.

In scope, research repositories, create and modify development branches, install suitable dependencies, implement and refactor, remove verified obsolete implementations, extend the shared architecture, run tests and benchmarks, diagnose and correct failures, commit, integrate and deploy through the established coordinated release process, verify the actual production website, and correct regressions. When encountering a failure, identify its root cause, investigate alternatives, correct it, retest, and continue. Do not stop at a commit, partial test, or initiated deployment.

For concurrent authors, work on separate package branches, check current refs and ongoing packages, coordinate shared-file ownership, integrate in dependency order, update against the latest approved foundation, and use guarded non-destructive ref updates. Do not overwrite another developer's work, revert unrelated commits, force-push shared branches, or bypass release gates. Keep working on independent tasks when a genuine dependency prevents integration. Only one coordinated production release may integrate at a time.

Interrupt the owner only for unavailable credentials or required platform approvals, irreversible loss of important data or out-of-scope actions, genuinely unresolved product decisions that cannot reasonably be inferred, external blockers preventing meaningful progress, or material financial, legal, privacy or security consequences that require authorization. Exhaust reasonable authorized alternatives first. Do not misconstrue this protocol as overriding platform security, consent, or approval requirements.

Stop at the assigned package boundary, not an intermediate milestone. Report actual completion, integration and deployment evidence and all remaining limitations or blockers. Never invent verification. Do not start unrelated packages without assignment.

## Permanent icon and branding system — Design System 1.04

- `config/assets/icon-catalog.json` is the authoritative semantic icon registry and size/stroke policy; `components/ui/icon.tsx` renders it. Use named size roles for new work. Do not import alternate icon libraries, duplicate glyph paths or create page-specific icon sets.
- Use `BrandLogo`, `AssetImage`, `assetUrl` and the approved centralized geometry, palette and placements for branding. Preserve the CA Progress academic glyphs and approved brand identity. Viewer adapters resolve through the same registry; preserve established viewer geometry and permissions.
- Independently rendered first-party pages use generated icon markers where React is not available. Run `npm run assets:sync` and `npm run assets:check`. Read [the icon system contract](docs/design/ICON-SYSTEM.md) before extending the registry. This policy is binding across all future features and all authors.

## Permanent reference-first unification protocol

This protocol applies to the current website-wide unification and production-readiness initiative, beginning with Phase 1 packages 1.01, 1.02, 1.03, 1.04 and onward, and to its subsequent phases. Reopen a historical viewer, editor, backend system, or development package only when a specific assigned unification requirement requires changing it.

Treat owner-supplied open-source repositories and libraries as implementation foundations. Inspect actual pinned source, licensing and compatibility before designing. Directly reuse proven upstream engines, components, interactions, algorithms and optimizations wherever practical. When supplied references complement one another, choose the strongest compatible implementation per capability and give each capability one owner. Preserve notices and attribution; avoid duplicate engines and unnecessary dependencies.

Customize only where needed for CA Progress branding, shared tokens and components, accessibility, responsive behavior, permissions, data contracts and performance, or for functionality the reference does not supply. Preserve approved behavior and user-authored file contents and formatting. Shared standards belong in the existing central architecture, with reusable adapters, configuration and automated enforcement. Remove obsolete implementations only after migration and regression testing.

Retrospectively review every completed and ongoing unification package from 1.01 onward in dependency order. Compare requirements and actual upstream source to the implementation, correct unnecessary rebuilds, omissions and duplicates, and verify site-wide adoption. Record source revision, reuse, replacements, justified exceptions, and actual test, deployment and live verification evidence. Follow the permanent autonomous and parallel-development rules. Keep unrelated historical projects outside the audit and preserve their records.


## Permanent component preview and development contract — Design System 1.06

Use the actual Storybook setup in `.storybook/` as the single development preview for first-party shared components. New or changed shared UI must have stories importing the real production implementation, covering applicable interaction and state variants, and passing the light-desktop and dark-mobile browser/accessibility tests. Do not create preview-only replicas, theme overrides, or alternate styling systems. Keep stories synthetic and free of credentials, private data and live mutations. Run `npm run build-storybook` and `npm run test:storybook` before integration. Follow [the Storybook development contract](docs/design/STORYBOOK.md). This applies to all future authors, AI or human.

## Permanent responsive architecture — Design System 2.01

`app/styles/tokens.css` owns semantic viewport and container widths. Prefer native Tailwind `ca:tablet:`, `ca:desktop:`, `ca:wide:`, their max/range variants, and named `ca:@container/<name>` / `ca:@data-table/<name>:` variants. Viewport rules govern the overall shell; component layouts use available container width. Existing raw queries have reviewed named `cp-responsive` annotations and are synchronized from the same registry, including independently served first-party styles. Do not add raw unregistered width breakpoints, independent JS width queries or new legacy fit exceptions. Use the generated `lib/design/responsive.ts` for behavioral checks. Run `npm run design:sync`, `npm run design:check` and the Storybook browser gate. Follow [the responsive contract](docs/design/RESPONSIVE.md).

## Permanent adaptive content layout — Design 2.04

Use the canonical adaptive grid and responsive field components described in [ADAPTIVE-LAYOUTS.md](docs/design/ADAPTIVE-LAYOUTS.md). Select shell breakpoints only for navigation and page composition; local layout follows actual available content width. Keep one mounted interactive tree and preserve all authorized outcomes at each width. Do not add competing legacy grid thresholds, route-level UI zoom, or hidden mobile actions. Continue using existing viewer and editor geometry contracts. Validate on mobile, tablet, desktop and container boundaries in Storybook before release.

## Permanent UI component foundation — Design System 3.01

Use the production shared primitives in `components/ui/` and the upstream shadcn-derived contracts in `lib/design/component-contract.ts` and `component-variants.ts`. Prefer the actual upstream accessible engine (Radix, native controls and CVA) over rebuilding interactions. Compose through named slots, use canonical semantic variants and maintain the site-owned token stylesheet. Do not install a second shadcn registry theme, Tailwind configuration or route-local duplicate primitives. The separately built Svelte Notes editor receives its framework adapter from `scripts/notes/ui/` and the same bundled variant definitions and canonical component CSS; keep framework-specific interaction adapters distinct and token/style ownership common. See [COMPONENT-FOUNDATION.md](docs/design/COMPONENT-FOUNDATION.md). New and changed behavior must pass the shared Storybook and package-specific regression gates.

## Permanent collection system — 3.03

Use the [central collection contract](docs/design/COLLECTIONS.md) for cards, lists, tables and grids across future and maintained application UI. Use the canonical shared primitives and token-governed responsive CSS; do not create parallel desktop/mobile trees or independent collection themes. Preserve genuine specialist document, canvas and matrix geometry.


## Permanent core interaction behaviour — Design System 4.01

Use Radix-backed shared UI for layered dismissal, focus restoration, tab navigation and native control semantics. Floating UI owns geometry only. Follow [CORE-INTERACTION.md](docs/design/CORE-INTERACTIONS.md); do not add competing document-level escape or outside-pointer handlers to shared controls. Preserve independent editor/viewer renderer boundaries and verify real nested interactions in Storybook.


## Permanent feedback states — Design System 3.08

Use the [shared feedback-state contract](docs/design/LOADING-EMPTY-ERROR-STATES.md) for loading, skeleton, empty, error, offline, stale and permission states. Preserve content geometry and drafts; use accessible status and meaningful recovery rather than fake data or parallel placeholder themes. Storybook verifies the production components and transitions.


## Permanent selection and keyboard navigation — Design System 4.03

Use the [shared selection and focus contract](docs/design/SELECTION-AND-FOCUS.md). Keep focus distinct from selection, preserve native activation, scope shortcuts and never intercept editable or already-handled nested events. Use the central selection engine for selectable collections and preserve specialist renderer geometry and permissions.


## Permanent pointer and drag interaction architecture — Design System 4.02 / 4.04

Use the shared [pointer policy](docs/design/POINTER-INTERACTIONS.md) for hover and focus modality. Touch must not trigger compatibility mouse hover; keyboard and native button activation remain available. Apply the [drag-and-drop contract](docs/design/DRAG-AND-DROP.md): use shared dnd-kit sortables for React collection reordering, exclude invalid targets, cancel outside releases, and retain a non-drag alternative. File transfer and independent renderer gesture engines are intentional boundaries, not duplicate sortable implementations. Require Storybook interaction coverage and normal production verification.

## Permanent swipe and gesture interactions — Design System 4.05

Use the [shared swipe contract](docs/design/SWIPE-AND-GESTURES.md) for horizontal snapping collections. Preserve native vertical scroll and browser pinch zoom, provide labeled non-gesture controls, and respect both reduced-motion preferences. Keep document, player and editor gestures scoped to their existing renderer. Exercise production interaction paths in Storybook.

## Permanent accessibility and screen reader support — Design System 4.06

Follow [the accessibility contract](docs/design/ACCESSIBILITY.md). AppShell owns the main landmark on student and admin routes. Use native names, state and focus behavior through the shared components. Exercise transient states with axe-core and verify keyboard and screen reader behavior separately. Keep isolated viewers and editors responsible for their own document accessibility.

## Permanent animation timings and easing — Design System 5.01

Use the [motion contract](docs/design/MOTION.md). Keep visual durations, delays and easing in the central Open Props-based CSS registry. Native CSS, Tailwind defaults, shared controls and renderer adapters consume the same tokens. Preserve the system and site reduced-motion preferences. The token checker rejects local timings, including raw fallbacks and motion utilities that bypass the scale.

## Permanent hover, press and selection motion - Design System 5.02

Use the [shared motion contract](docs/design/MOTION.md#hover-press-and-selection--502) and production shared controls. Use the Motion gesture adapter for shared React hover and press feedback and central CSS for visual state, including the Notes button adapter. Preserve native activation, ARIA state, focus, stable target geometry and both reduced-motion preferences. Do not add page-local Motion hover or tap effects.

## Permanent menu, modal and drawer transitions - Design System 5.03

Use the [overlay motion contract](docs/design/MOTION.md#menu-modal-and-drawer-transitions--503). Shared overlays use Radix and token-based CSS keyframes. Shared floating menus use Motion presence and the same CSS registry, with sole dismissal ownership in Radix and placement from Floating UI. Exit presentation must release interactive content immediately or retain modal focus and scroll containment until completion, as appropriate for the surface. New overlays should inherit the shared primitives and verify both motion preferences in Storybook.

## Permanent layout and component transitions - Design System 5.04

Use the shared [layout motion primitives](docs/design/MOTION.md#layout-and-component-transitions--504). Read the existing motion tokens, keep focus and DOM identity stable, and animate a committed layout change only when the feature owns it. Isolate shared selection indicators, measure scrolling containers where applicable, preserve reduced motion, and leave existing drag/resize engines responsible for their gestures.

## Permanent page navigation transitions - Design System 5.05

Use the [page navigation contract](docs/design/MOTION.md#page-navigation-transitions--505). Shared navigation uses PageNavigationLink and the one root commit observer. Keep Next responsible for routing, scroll, and history. Bound native snapshot time, animate only the routed surface, and keep reduced motion and independent editors/viewers respected. Avoid page-level click interception, forced route remounts, and per-route animation clocks.

## Permanent loading and progress motion - Design System 5.06

Use the [loading motion contract](docs/design/MOTION.md#loading-and-progress-animations--506).
Use the shared loading aliases and progress primitives. Pass null for unknown completion and preserve
the actual value when work is measurable. Keep loading cues visible with reduced motion. Preserve
placement, accessible status and feature-specific loading and completion rules.

## Permanent reduced motion and device adaptation - Design System 5.07

Follow the [motion adaptation contract](docs/design/MOTION.md#reduced-motion-and-constrained-devices--507).
Use the central effective mode for optional JS animations and scroll, and the existing CSS defaults
for native styles. Preserve site and OS accessibility precedence, essential feedback, direct gestures,
focus, accessibility semantics and file contents. Keep hardware hints local and test both limited modes.

## Permanent rendering and component optimisation - Design System 6.01

Follow the [rendering contract](docs/design/RENDERING.md). Preserve server/client and account
boundaries. Use framework-native profiling, stable records and scoped memoization on measured
paths. Keep synchronous browser storage and redundant DOM writes outside scroll and resize loops.
Verify actual updates and restored state in a browser.

## Permanent large list virtualisation - Design System 6.02

Follow the [virtual list contract](docs/design/VIRTUAL-LISTS.md). Use the shared TanStack adapter
for eligible large flat lists. Preserve stable record keys, measured layout, focus, and access
to all entries. Keep pagination, data ownership, and specialist interactions independent.

## Permanent client data fetching and caching - Design System 6.03

Follow the [client query contract](docs/design/DATA-FETCHING.md). Use the shared TanStack Query
provider for eligible public JSON reads. Keep private records request-scoped or explicitly bound
to the authenticated identity. Keep offline sync, file bytes and server authorization in their
current owners.

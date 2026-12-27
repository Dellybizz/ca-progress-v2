# 3.03 — Central collection primitives

This contract is binding for new and maintained CA Progress application UI. Use these shared components instead of starting new card, list, table or grid component families.

## Upstream basis (MIT)

- [Shadcn UI registry — pinned source](https://github.com/shadcn-ui/ui/tree/7d685c2bd1f478c9227ccf762c5724d98d15bbcd/apps/v4/registry/new-york-v4/ui): Card, Table and Item slots and Item CVA variants.
- [Mantine — pinned source](https://github.com/mantinedev/mantine/tree/25622f303f15f04abc2a9a26f1fcb9dcd6e622ec/packages/%40mantine/core/src/components): Card.Section, native List, Table, Table.ScrollContainer, SimpleGrid intrinsic tracks.
- Both are MIT; keep respective upstream notices in public/licenses. The actual existing CVA package is used. Do not install another full component framework or competing theme.

## Shared APIs

| Collection | Canonical implementation | Rules |
| --- | --- | --- |
| Card | components/ui/card.tsx | Card, CardHeader, CardTitle, CardDescription, CardAction, CardContent (CardBody alias), CardFooter, CardSection. Use a semantic heading and group title/description in CardHeader for compact actions. |
| List | components/ui/data-view.tsx | DataList / DataListItem with optional ordered list or structured media, content, title, description and actions. Item variants default, outline, muted; density default or compact. |
| Table | components/ui/data-view.tsx | DataTable for ordinary records, Table slots for grouped and domain-specific matrices. Native caption, header/body/footer, header scope, stable keys, no duplicate desktop and mobile controls. |
| Grid | components/ui/layout.tsx | AdaptiveGrid with cards/metrics, flow fit/fill, density and optional equal rows. Uses intrinsic tracks and shared tokens, never device-specific copies. |

All visual defaults live in app/styles/components.css and resolve app/styles/tokens.css. In adaptive tables, the named data-table container role switches presentation only. Keep actual headers accessible and use label on each individual TableCell for adaptive layouts; never create a second mobile row tree. For true matrices, use layout="scroll" with a named keyboard-focusable scroll region, optional width, compactness, striping, sticky header and hover. Low-level slots preserve row headers, colspan, colgroup and cell content; do not insert wrappers around unlabeled cells. Use scrollClassName only for justified specialist geometry, not to invent generic table themes.

## Scope and adoption

Shared primitives immediately update every existing consumer. Migrated ordinary billing/user tables and dense billing/plans/subscription, analytics, pricing, academic catalogue/weightage, curated-resource management and question-review matrices, practice insights, study-buddy comparison, exam-result score and PYQ intelligence matrices, and Notes benchmark tables. Domain-specific table styles (sticky academic columns, heatmaps, pricing comparison, document-specific formatting) remain for their actual domain meaning. A spreadsheet canvas, notebook document table and chart editing matrix, question/exam-authored markup, printable/exported academic markup, and third-party rendering engine are not application data collections; do not replace their rendering contracts with this UI component. Existing custom feature layouts are not automatically equivalent to collections; migrate where semantically appropriate, without a destructive blanket rewrite.

New or changed collection UI requires Storybook preview and relevant browser/accessibility checks: narrow and wide container, light/dark theme, actual row count, labels, input preservation, horizontal scroll keyboard access and empty state. Do not introduce new desktop/mobile duplicate trees. A repository-wide source regression gate rejects new raw application tables; only the explicitly reviewed document/engine/export exceptions are accepted. Design governance, type checks, source regression checks and the release pipeline remain mandatory.

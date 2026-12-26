# Academic backend phase status

| Package | Status | Evidence |
|---|---|---|
| Original Phase 1 packages | Owner-approved and backend deployed | Owner confirmation in R1. [Academic backend release and verification](https://github.com/Dellybizz/ca-progress-v2/actions/runs/46820877216). |
| R1 · Permanent content rules | Documentation complete | [Content rules](../academic-content/CONTENT-CREATION-RULES.md), [filenames](../academic-content/PDF-NAMING-CONVENTIONS.md), [upload contract](../academic-content/UPLOAD-CONTRACT.md), [answers](../academic-content/ANSWER-MANAGEMENT-RULES.md), and [release checklist](../release/PRE-RELEASE-CHECKLIST.md). |
| Final public-release security audit | Deferred and outstanding | See the checklist for dependencies and evidence required before acceptance. |

R1 scope is documentation only. No new database, ingestion, content, UI or production changes.

## R2 follow-up · Rewritten PDF ingestion

Implementation and targeted local verification complete. Production deployment awaits owner authorization. See [prepared ingestion](../academic-content/PREPARED-PDF-INGESTION.md). No database migration is needed. Hosted and authenticated end-to-end release verification remains outstanding.

## R3 follow-up · Answer repository and coverage

Implemented behind migration 0117 and verified locally with synthetic PDF, SQLite and focused academic regression fixtures. See the [prepared answer workflow](../academic-content/PREPARED-ANSWER-WORKFLOW.md). Hosted and authenticated release verification remains outstanding. No deployment in this package.

## R4 follow-up: Integrated backend verification

The synthetic prepared-PDF lifecycle and targeted regressions passed. The full suite did not complete cleanly, and Windows denied writes in the Worker build. Deployment and Phase 2 readiness remain pending. See the [revised Phase 1 completion report](REVISED-PHASE-1-COMPLETION-REPORT.md) for the evidence, corrections, hosted release gates and real-material verification still due.

## Structured question rendering

The direct question contract supports rich runs, merged table cells, accounting rules, equations, footnotes and embedded raster figures. The structured renderer is used in staff review, Practice, Tests and solutions. No database migration or Resource PDF dependency is needed.

## Resource spreadsheet viewer follow-up

Read-only spreadsheet features and verified legacy XLS admission implemented without a migration. Focused tests and real file inspections passed; production and authenticated cross-format acceptance remain separate release gates. See [spreadsheet feature matrix](../resources/SPREADSHEET-VIEWER-FEATURE-MATRIX.md).

## Spreadsheet viewer Batch 3
Implemented additive read-only presentation and analysis features within universal viewer; no schema change. 18 focused tests pass. Hosted release and authenticated cross-format/large-workbook visual interaction acceptance remain distinct gates. See the spreadsheet feature matrix.

Hosted release [51249475153](https://github.com/Dellybizz/ca-progress-v2/actions/runs/51249475153) succeeded, including smoke and live build verification. Authenticated XLSX fixture opened; range D2:D4 showed count 3, sum 2152, average 717.333, formula bar retained =B2*C2; freeze controls accepted one row/column; owner print preview showed A1:F5 with correct total; two-dimensional summary produced TRUE/FALSE/blank columns and expected quantities. Original revision remained unchanged. Other cross-format, complex drawings, conditional-format visuals, actual print export, large-workbook latency and mobile acceptance remain pending.

## Spreadsheet viewer Batch 4
Drawing-aware bounded sheet geometry, expanded cached chart and shape rendering, additional formatting and merged print projection implemented. 58 targeted tests passed; real 15-sheet workbook fixture metadata verified. No database impact. Hosted CI and live visual/performance acceptance pending.

First Batch 4 hosted release 51260426736 succeeded; ten charts, two shapes, image, merged print and both large-sheet search boundaries verified using the authenticated production workbook. Native tab synchronization correction is pending its rerun after resolving a test-only lint warning.

Final Batch 4 follow-up release 51262002490 succeeded. 1,805 hosted tests passed, two skipped, zero failures; production smoke passed. Verified native direct tab change updates objects panel and continued updates while open. Accepted for tested desktop XLSX read-only capabilities; remaining cross-format/mobile, precise print, chart fidelity and timing gates stay open.

## Spreadsheet viewer Batch 5
Viewport-compensated zoom, Excel table metadata and fallback styling, validation inspection, and cached inline sparklines implemented. 62 focused regressions pass; actual private XLSX metadata extraction verified. No database impact. Hosted workflow and authenticated visual verification pending; exact office fidelity and large-file performance remain open.

Batch 5 first hosted release 51270299782 passed; live table/input/sparkline metadata panel verified. Inline sparkline and reduced-zoom native grid width issues discovered and addressed; follow-up hosted and visual verification remain pending.

Commercial-viewer desktop regression sweep on authenticated fixture: 15/15 worksheet views opened; sampled values, formula inspection, formatting, visibility, conditional styling, pivot totals, comments, print orientations, large-sheet filtering/sorting/reset/search and fullscreen checked. Improved table-scope sorting, print stage, accessible controls and session isolation. 66 focused tests pass. Follow-up release and interaction verification pending; no database impact.

Follow-up 51272140071 succeeded and was live-verified for inline sparklines and physical grid width at 50% and 150% zoom. Corrected native tab wrapper selector; final commercial regression follow-up pending.

Temporary summary source range and count behavior fixed after authenticated mixed-content summary produced extraneous groups; 67 focused regressions pass. Hosted/live table-scope and summary verification pending.

Final commercial regression release 51274042367 succeeded: 1,813 passed, 0 failed, 2 skipped. Production smoke and representative desktop XLSX interaction checks passed including bottom tabs, three sparklines, isolated table filter/reset, exact scoped cross-tab totals, both print orientations and six/four chart panel switching. Remaining acceptance limitations recorded in the feature matrix.

Batch 6: page-based print preview and supported drawing placement, independent chart value axes, and owner-local workbook loading/scroll diagnostics implemented. 72 targeted local tests passed. No database impact. Hosted release and authenticated print/chart/benchmark acceptance pending. Commercial parity not accepted.

Batch 6 follow-up: actual fixture metadata verified 3 portrait / 2 landscape planned pages; numeric axis XML order correction added. 73 local tests pass. Live acceptance still pending.


Live acceptance observed 2026-12-26 after successful Batch 6 workflows 51307879117 and 51308482216. Authenticated regression XLSX (15 sheets, 95,980 preview cells, 353 KiB): A4 portrait 3 pages (793.69 × 1122.52 CSS px), landscape 2 pages (1122.52 × 793.69 CSS px), fit-to-one-page landscape 1 page. Drawings and notes print preview included both shapes and a raster, all loaded; Charts A generated loaded chart rasters on intersecting pages. Owner-only diagnostics: worker parse/adaptation 1002 ms, initial grid 487 ms; tall sheet 20 scroll-to-two-frame samples median 401 ms, p95 2037 ms, worst 2066 ms; wide sheet median 1527 ms, p95 2059 ms, worst 2065 ms; 100 mounted rows on each. These are one remote Chrome session, not a device-specific performance claim. Performance acceptance failed; precise desktop Excel PDF comparison, real dual-axis visual comparison, mobile and cross-format fidelity, large virtualized freeze and edit/recalculation remain open. No source edit performed.


## Global design unification — 1.01 correction and 1.02
Implemented and locally validated 2026-12-26: 1.01 complete first-party CSS inventory (91 guarded files), redundant token ownership removed, and legacy test assertions updated to check equivalent canonical values. 1.02 Tailwind v4.1.18 build pipeline, generated theme bridge, named utilities and central stylesheet governance. 54 focused tests passed; full release and representative live desktop/mobile acceptance pending. No database changes. Existing vendor frames, inline legacy styling and native bundled UI remain separate migration work.

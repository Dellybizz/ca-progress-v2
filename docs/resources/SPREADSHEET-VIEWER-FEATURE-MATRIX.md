# Universal spreadsheet viewer — upstream decision and acceptance matrix

Scope: CA Progress read-only resource previews, not an office editor. Keep shared header, toolbar icons, fullscreen, theme, verified-byte access and owner download permission. No new file service, remote CDN calls, macro evaluation or concurrent grid engines.

## Upstream analysis

| Project | Strongest applicable capabilities | Integration decision |
|---|---|---|
| [SheetJS CE](https://git.sheetjs.com/sheetjs/sheetjs) (Apache-2.0) | Workbook data import, formats, values, cached formulas, merge and row/column metadata, raw OOXML files | Existing pinned parser retained; extend to verified CSV/ODS and use raw OOXML presentation metadata to complement the CE data model. Formula text never goes into the executable grid. |
| [Jspreadsheet CE](https://github.com/jspreadsheet/ce) (MIT) | Lightweight grid, native worksheets, selection, search/filter, styles, widths/heights, frozen columns | Existing pinned grid retained; use native style, row height, freezeColumns, onselection and search options. Search filters rows and is limited to unmerged worksheets because changing visible rows can damage ledger layouts. |
| [Univer](https://github.com/dream-num/univer) (Apache-2.0 OSS core) | Canvas rendering, formula engine, conditional formatting, find/replace, validation, filters | Candidate for a separate future renderer or independently packaged non-UI capability. Its OSS core is useful, but advanced import/export, charts/pivot features and collaboration can require Pro. Do not load another full grid merely to gain search. |
| [Luckysheet](https://github.com/dream-num/Luckysheet) (MIT) | Freeze panes, formatting, charts, conditional formatting | Archived and replaced by Univer. Do not add an unmaintained second renderer. Useful behavioral reference, no code imported. |
| [ONLYOFFICE DocumentServer](https://github.com/ONLYOFFICE/DocumentServer) (AGPL-3.0 community) | Wide office-format fidelity and full document-server editing | Separate service/deployment and license review needed; not a compatible browser helper. Do not introduce new external accounts or server infrastructure. |
| [Odoo o-spreadsheet](https://github.com/odoo/o-spreadsheet) (LGPL-3.0) | Standalone business spreadsheet, Excel import/export, charts and extensibility | Worth evaluating its importer and business features in isolation, but shipping a second Owl-based spreadsheet engine would conflict with the existing grid and add licensing distribution considerations. No code imported. |

References: [CE v5 documentation](https://bossanova.uk/jspreadsheet/docs), [CE styles](https://bossanova.uk/jspreadsheet/docs/style), [CE rows](https://bossanova.uk/jspreadsheet/docs/rows), [CE freeze columns](https://bossanova.uk/jspreadsheet/docs/freeze-columns), [CE search](https://bossanova.uk/jspreadsheet/docs/search), [SheetJS parsing options](https://docs.sheetjs.com/docs/api/parse-options/), [SheetJS cells](https://docs.sheetjs.com/docs/csf/cell/), [Univer open-source vs Pro](https://github.com/dream-num/univer), [Odoo license](https://github.com/odoo/o-spreadsheet/blob/20.0/LICENSE), [ONLYOFFICE packaging](https://github.com/ONLYOFFICE/document-server-package).

## Feature decisions

| Feature | Best compatible path | This revision |
|---|---|---|
| XLSX, multiple sheets, merges, scroll | SheetJS + native Jspreadsheet | Keep |
| CSV | SheetJS text import, canonical verified MIME, UTF-8 inspection, preserve raw tokens | Implemented; requires live upload check |
| ODS | SheetJS import, validated ZIP MIME/content, repeat budget | Implemented; basic values/geometry, not full styles; requires live upload check |
| XLS | SheetJS parses BIFF; CA Progress needs robust CFB stream/active-content inspection before admission | Deferred, not enabled by extension alone |
| Cell fill, font, text alignment, common borders/wrapping | SheetJS raw parts + Jspreadsheet native style options | XLSX safe allowlisted style mapping; no arbitrary CSS. Theme tint approximate, not all indexed colours or complex styles |
| Row height and frozen columns | Native Jspreadsheet options | Implemented; requires live verification |
| Frozen rows | Jspreadsheet CE doesn't document a native frozen-row API; Univer is stronger | Deferred, detected but not rendered; no fragile sticky CSS on virtualized grid |
| Formula inspection | SheetJS formula text + native selection event | Implemented; cached value remains in grid, formula rendered as literal text |
| Search | Jspreadsheet native row filtering | Enabled on nonmerged sheets only; no cross-sheet find navigation |
| Sorting/filtering | Native Jspreadsheet or Univer | Pending; reorder only an explicit transient view, preserve original ledger row order |
| Charts, pivots, images, conditional formatting | Odoo or Univer/ONLYOFFICE where appropriately licensed and compatible | Pending; no mixed renderers or commercial dependency introduced |
| Edit/recalculate, collaboration | Univer or Odoo/ONLYOFFICE full editor | Deliberately excluded from read-only resource viewer |
| Shared interface, permissions | Existing CA Progress viewer shell | Unchanged; formula/search controls are spreadsheet-specific |
| Performance | CE lazy loading + bounded SheetJS parser | Existing byte/row/column/cell/sheet limits retained; no benchmark claim |

Acceptance: run unit tests, build with pinned assets, then upload real XLSX, UTF-8 CSV and ODS fixtures, inspect workbook tabs, merged cells, styles, selected formula, search, frozen columns and owner controls; test compact/fullscreen and light/dark. Do not mark a feature as production-verified until tested in the browser with the deployed build.

## Follow-up: advanced read-only tools (2026-12-22)

This supersedes the earlier pending/deferred entries. Keep one CE grid and one SheetJS parser; independent CA Progress code implements compatible capabilities using documented workbook structures. No commercial modules, AGPL server code or second UI engine were added.

| Capability | Change and boundary |
|---|---|
| XLS | BIFF workbook envelope, FAT and mini-stream validation; reject encryption, macro sheets and active-content stream names. Standard LibreOffice-generated XLS passes inspection. |
| ODS | Permit bounded style-only trailing empty columns used by LibreOffice; reject large repeated populated cells and rows. Real LibreOffice ODS passes inspection. ODS detailed presentation is still limited. |
| Find | Workbook-wide search across visible cells and formula text, previous/next and sheet/cell navigation. |
| Sort/filter | Temporary numeric/text multi-filter and sort with retained header rows, source-address mapping, and reset; deliberately disabled for merged statements. No modification to stored bytes. |
| Freeze | Native frozen columns and bounded sticky frozen rows (up to 20 frozen rows, 24,000 cells); large sheets retain virtualization and report limits. |
| Conditional formatting | Original safe evaluator for literal cell comparisons, text, blanks, duplicates/unique, above/below average, top/bottom rank and color scales; no formula expressions, icon sets or data bars. |
| Objects | Cached XLSX chart previews, bounded embedded raster images and saved pivot range references in an object panel; not exact on-grid object placement, chart styling or pivot recalculation. |
| Summaries | Temporary single-column group/aggregate from source values using sum/count/average/min/max. Not a full pivot editor. |

Verification: 12 focused tests passed; real XLS and ODS inspection passed. Browser verification of the deployed build, cross-format rendering, shared controls, dark/mobile, and all route/ownership fixtures remain release acceptance requirements. No editing, formula recalculation, collaboration or licensed proprietary modules.

## Batch 3 — advanced presentation and temporary workbook analysis

Implemented within the existing pinned SheetJS / CE grid, not a new spreadsheet engine.

- Native read-only visibility for saved hidden rows/columns, outline group expansion/collapse, and bounded manual frozen pane controls. Large grid row virtualization remains preferred over frozen rows.
- Visible worksheet/defined name/cell range navigation, selected-cell comments and internal hyperlink navigation; external URLs are text only.
- Selection count/sum/average, two-dimensional temporary grouping (50 groups per axis), and retained cached values. No original workbook bytes are modified.
- Allowlisted conditional expressions over cached relative/absolute references, arithmetic, comparisons and a few boolean functions, bounded to 30,000 evaluations; data bars and common icon sets. Not a general formula engine, Excel icon artwork or exact formatting.
- OOXML one/two-cell drawing anchors use bounded EMU dimensions and native grid geometry. Visible supported chart/image overlays are mounted on demand; virtualized detached anchors and temporary sorts fall back to the object panel. Basic horizontal bars and explicit series colors supported; exact complex charts/stacking and full on-sheet fidelity remain pending.
- Print range preview with common basic cell styles, saved single-area name, orientation and owner-gated browser print/save PDF. Merged layout, drawings and pagination fidelity are not supported in this preview.
- Sandboxed worker attempts pinned SheetJS parsing with timeout/fallback; no persistent private-file cache. Lazy drawing rendering and native virtualization retained. Progressive workbook/sheet parsing, large-workbook benchmark and device-specific acceptance remain open.
- Shared viewer header, icons, zoom, single fullscreen, and loading shell retained. Owner-only print permission does not change download authorization or file storage.

Verification: 18 focused tests plus existing universal-viewer regression tests. Hosted workflow and authenticated interaction checks are separate. Original proprietary code not imported. No database migration.

Hosted release [51249475153](https://github.com/Dellybizz/ca-progress-v2/actions/runs/51249475153) succeeded, including smoke and live build verification. Authenticated XLSX fixture opened; range D2:D4 showed count 3, sum 2152, average 717.333, formula bar retained =B2*C2; freeze controls accepted one row/column; owner print preview showed A1:F5 with correct total; two-dimensional summary produced TRUE/FALSE/blank columns and expected quantities. Original revision remained unchanged. Other cross-format, complex drawings, conditional-format visuals, actual print export, large-workbook latency and mobile acceptance remain pending.

## Batch 4 — chart, drawing and print fidelity (2026-12-23)

- A bounded drawing-aware grid extends past the last populated cell to include saved anchors, reserving the existing 120,000-cell workbook budget for actual data first. Small drawing sheets retain native geometry; large data sheets retain lazy loading. Original-coordinate lookup no longer scans the full row order on unsorted sheets, and icon decoration skips sheets without icons.
- Original cached-data canvas renderer supports clustered/stacked/100%-stacked bars, line and filled area, pie/doughnut, scatter/bubble, radar and high-low-close/ OHLC stock. Safe local A1 source ranges provide values if chart caches are empty; no hidden-sheet, external-reference, or formula evaluation. Basic common-axis combination series, saved RGB series/point colors, title and legend; advanced chart styling, secondary axes and exact Excel layout remain approximate.
- Common saved drawing shapes (rectangle, rounded rectangle, ellipse, line, triangle, diamond), raster images and native chart anchors appear on the worksheet and in the object panel. Unsupported drawing types remain outside scope.
- Expanded cell presentation includes common indexed colors, gradient fills, simple pattern and diagonal-border approximations, gridline visibility and error-code fallback. No workbook CSS, scripts, external media or formulas executed.
- Owner-gated print projection preserves clipped merged cells, hidden dimensions, relative column widths, row heights, orientation, saved margins and conditional indicators; up to 500 rows, 60 columns and 12,000 cells. Embedded drawings, exact Excel pagination, repeat titles, and multi-area print remain open.
- No new dependencies, file-service changes, database migration, change to original workbook or edit/recalculation rights. Existing universal viewer controls retained.

Local verification: 58 focused viewer/ownership/chrome tests passed. Actual private regression XLSX was inspected locally using the OOXML adapter: all ten charts, two native shapes, one raster image, stock range-cache fallback and stacked domain verified. The private workbook is not committed; authenticated production visual and performance checks are separate gates. Full hosted CI and delivery are pending at this entry.

Batch 4 live-baseline navigation correction: authenticated Batch 3 native tab clicks changed the visible grid while the objects panel still used the previous sheet; navigation-panel buttons did not exhibit this issue. Observe the native selected header (bounded to its tab container), synchronize before opening tools, and update active sheet on cell selection. 59 local focused regressions pass. 

First Batch 4 production release [51260426736](https://github.com/Dellybizz/ca-progress-v2/actions/runs/51260426736) succeeded. Authenticated regression workbook verified: all ten chart previews, two shapes and raster image; charts appear at their saved on-sheet positions, and stock values recovered from source cells. Accounting print projection preserved merged cells (8-, 8-, 4-, and 4-column spans), 20 rows and ₹35,460.00 total. Search navigated to AI1500 and DF350, displaying both final markers. Source revision unchanged. Native tab correction follow-up [51261126082](https://github.com/Dellybizz/ca-progress-v2/actions/runs/51261126082) stopped before deployment because of a test-only unused parameter lint warning; corrected, 59 local regressions pass. Reduced zoom still leaves unused viewport space; exact print PDF pagination, mobile and device timing benchmarks remain open.

Final Batch 4 release [51262002490](https://github.com/Dellybizz/ca-progress-v2/actions/runs/51262002490) succeeded: hosted suite 1,805 passed, 0 failed, 2 skipped (1,807 total), Cloudflare build and production smoke passed. Authenticated direct native tab click Start here → Charts B, then opening the objects panel without selecting a cell, displayed the four expected scatter/bubble/radar/stock chart previews. Switching directly to Charts A with panel open displayed the six expected chart previews. Desktop acceptance for these tested cases passed; mobile, exact Excel print output, reduced zoom viewport sizing, secondary-axis chart fidelity and timing benchmarks remain open. No database changes.

## Batch 5 — interactive data presentation and zoom sizing (2026-12-23)

- Workbook surfaces use viewport-compensated CSS zoom and native scroll height; sticky row offsets use unscaled coordinates. The shared viewer zoom/fullscreen controls are unchanged. Desktop compact/fullscreen and mobile measurements remain release gates.
- Saved Excel tables expose name, source range, columns, filter presence and saved style in the objects panel with navigation back to the native grid. Common table styles receive a restrained CA Progress header/banding fallback where no explicit fill exists. This is not exact Excel table theme fidelity or a table editor; existing temporary sort/filter works at worksheet scope.
- Saved standard XLSX validation metadata (list, whole/decimal, date/time, text length, custom) is inspectable in the objects panel and by selected cell in navigation. Literal allowed lists, rule operands, prompts and error messages are plain text; formulas are never evaluated and inputs are not editable.
- Native blank sparkline destinations are reserved within existing cell budgets and render bounded cached line/column/win-loss graphics, using original numeric cells, including blank gaps and signed values. Visible local single-row/column ranges only, at most 200 points, 200 sparklines per sheet and 600 per workbook. External and hidden references rejected; no proprietary chart code. Selected sparkline source/values available in the navigation and objects panels. Advanced group scaling and exact markers are not reproduced.
- Table and sparkline extents reserve actual cell data first, no new dependency, no storage or DB change, no edit/recalculate permission. Exact print pagination, embedded print drawings, advanced chart axes, XLS/ODS fidelity and large-workbook benchmarks remain open.

Local verification: 62 targeted universal viewer/ownership/chrome tests pass. Real private regression XLSX OOXML inspection identified one table (RegressionTransactions A3:D9), three input rules (B13–B15), and three sparkline destinations E19:E21 including signed cached values. No workbook published or changed by this package. Hosted CI and production visual acceptance pending.

Production run 51270299782 succeeded. The authenticated live workbook correctly exposed the table and all three validation and sparkline metadata cards. Browser inspection found CE's native style parser truncates data URLs at a colon, so inline sparklines were blank; native grid max-width also used unscaled viewport units, leaving half of the viewport unused at 50% zoom. Follow-up bypasses the native style-string parser for generated raster data, directly setting the native cell background properties, and overrides the native max width. The tab strip is anchored at the bottom of the workbook for familiar spreadsheet navigation without altering the universal document shell. Local focused tests: 63 passed. Follow-up live acceptance pending.

## Commercial-viewer regression audit (2026-12-23)
Reference behavior: [Excel freeze panes](https://support.microsoft.com/en-us/excel/get-started/freeze-panes-to-lock-rows-and-columns), [Google Sheets row/column visibility and grouping](https://support.google.com/docs/answer/9060449), [Google Sheets print setup](https://support.google.com/docs/answer/7663148), [Excel for the web](https://support.microsoft.com/en-us/excel/basic-tasks-in-excel-for-the-web). Compare functional behavior without copying proprietary UI. Read-only CA Progress shell and source authorization remain the governing contract.

Authenticated desktop sweep of the existing regression XLSX on 51270299782: all 15 worksheets opened with expected first cell, including both virtualized large sheets. Accounting invoice total ₹35,460 and balance sheet controls ₹23,000 each matched. Cell fidelity: dates, duration, scientific/fraction, preserved leading zeroes, Boolean, Unicode, wrapping, hidden row/column and restored visibility; gradient/pattern/diagonal presentation inspected. Formula Lab cached results matched explicit expected column including three intentional errors; formula bar showed literal VLOOKUP. Conditional color scales, data bars, approximate icons, duplicate and expression styles displayed. Saved pivot totals matched 300/700/1,000. Classic and threaded comments displayed; two shapes and one raster appeared in object panel. Print portrait A1:F93 and landscape A1:N55 orientation/range checked separately. 1,500-row sheet filtered to ROW-1499 plus header then reset, sorted descending to ROW-1500 first and reset, and find navigated A1500. Fullscreen transition checked. These are sampled behavioral checks, not pixel-identical or device-specific acceptance. 

Fixes identified during audit: native table with unrelated merged title blocked all filtering; now isolated table bodies can be sorted/filtered while preserving surrounding rows and contiguous merges, refusing mixed data or any merge intersecting the table body. Print preview uses independent document-sized paper stage and accessible settings panel rather than narrow object inspector; actual page breaks still delegated to browser. Tool field labels are explicit. Source or ownership changes remount an isolated workbook session to prevent stale preview or owner state. Keep worksheet-scoped sort behavior for unmerged sheets. No original file or database change. Local 66 targeted regressions pass; hosted and interactive follow-up pending.

Follow-up production run 51272140071 succeeded. Authenticated verification: all three inline sparklines rendered from generated data images, with original destination cells blank underneath. Wide-sheet native content width at 50% = 1,279px of 1,280px physical frame and at 150% = 1,277px of 1,280px. Native tab markup has a wrapper `jtabs-headers-container`; target the wrapper, not the inner `jtabs-headers`, for bottom alignment. This selector correction is awaiting deployed confirmation.

Commercial regression found temporary cross-tab summation on the correct table worksheet also included unrelated headings, validation cells and sparkline source rows because the old summary used the entire worksheet. Corrected explicit original-coordinate source range, header row option, table body default (excluding saved totals), and default numeric value column; Count counts nonempty values as in conventional pivot summaries. Previous/next search now starts at the appropriate end and singular result count is corrected. 67 focused local tests pass; live summary verification pending.

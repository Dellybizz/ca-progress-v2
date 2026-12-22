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

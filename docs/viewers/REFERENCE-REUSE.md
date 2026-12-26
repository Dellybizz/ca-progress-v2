# Reference reuse retrospective

The audit covers every previously implemented package. Its findings are recorded per correction as source, regression, and production evidence becomes available.

| Surface | Reference and observed use | Status |
| --- | --- | --- |
| Universal Word | `yukiyokotani/office-open-xml-viewer` at `fe584d7afb46c5fb9cff4c824e78b7137515f85e`. The default workspace directly uses its `renderFile`, `DocxScrollViewer`, worker-backed progressive layout, and search API. | Embedded warm-up correction below. The separate legacy renderer and the requested ONLYOFFICE editing capabilities still require review. |
| Universal Photo | Viewer.js and PhotoSwipe were supplied. The release branch still imports `lib/resources/photo-geometry.ts` for its own fit, pan, zoom and rotation. The upstream engines have distinct gesture and gallery APIs. | Replacement pending. Evaluate upstream interaction parity before removing the current path, including authorized sources, compact dialogs, rotation, fit, keyboard controls, and thumbnail handoff. |
| Universal PDF | `@embedpdf/viewer` is pinned and self-hosted. | Source-level adapter, duplicated fallback, and feature parity audit pending. |
| Spreadsheet | SheetJS CE and Jspreadsheet CE are the existing parser and grid. The workbook feature matrix documents where native grid options are used. | Audit the custom workbook projection, find, chart and print paths against compatible upstream features, with read-only and formatting regressions covered. |
| Video | The decision log records direct reuse of the pinned Video.js preset and its controls, plus CA Progress session and access adapters. | Verify against the pinned upstream skin and player, including which mini-player and adaptive playback functions can be shared. |
| Notes and written Tests | Notes uses Tiptap. The examination player reuses its editor engine with a reduced exam schema. | Trace the editor, drawing and table references separately, including the requested Excalidraw and freehand resources. Preserve saved content and test isolation. |
| Other packages | Recover references from source pins, manifests, project decisions and package history. | Inventory and correction pending. |

## Word workspace correction

The pinned upstream `site/src/lib/try.ts` prewarms WASM parsers by opening sample files for several Office formats. CA Progress invoked that standalone behavior from the embedded Word route as well, including from hidden first-page preload frames. The embedded route now skips the sample warm-up and uses the same upstream `renderFile` for the authorized document. Standalone file-picker sessions retain upstream warm-up. No document parsing, rendering, authorization or cache contract changed.

On the existing production build, one authenticated My Files open of the compatibility DOCX recorded an authorized source after 1.505 s and formatted first content after 9.095 s, measured from viewer mount on 26 December 2026. This is a single pre-change sample. The corrected workspace's deployment and comparative benchmark are pending.

## Photo source review

Viewer.js `v1.11.7` implements inline mode and exposes native move, zoom, rotate and reset methods in `src/js/methods.js`. PhotoSwipe `v5.4.4` owns a slide data source, neighboring content lifecycle, and modal gallery gestures in `src/js/photoswipe.js` and `src/js/slide/slide.js`. Their movement and zoom capabilities overlap. A migration must choose one owner for those interactions and keep existing verified-file access during gallery navigation. Upstream reuse for this surface is still pending.

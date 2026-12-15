# Notes size benchmark

Open a note and choose **More → Notes benchmark**. The panel captures a baseline on opening and records the last 30 content changes while open, including while minimized. Reset baseline before an isolated test. Counts are UTF-8 bytes. Image references are counted in the document, and image binaries use separate storage. The latest save shows the direct JSON body or the mutation body before transport wrapping. The panel stores measurements in memory and adds no diagnostics to the save payload.

## Decisions and changes

- The rendered ink outline uses a small geometric tolerance. Stored pressure samples and the geometry used for erasing are preserved.
- Dense private Notes mutations reuse the bounded preview used by the save endpoint. The structured notebook remains in the existing save payload and storage flow.
- Register navigation ignores selection changes made by page ink and tracks the sheet selected for a drawing gesture.
- Database impact is limited to using the existing preview representation. No migration is required.

## Acceptance

The Notes suite covers structured and rendered ink, pressure, masks and multi-page documents. The benchmark regression compares the byte change from brush ink with a page break. A local Chromium run exercised typing, page breaks, drawing, erasing on page 3 and save-body byte measurement. A synthetic 1,000-sample stroke rendered as 325 bytes after the change, down from 4,664 bytes. The original 20-page notebook still needs its own follow-up production test.

## Lossless saves and recovery

Large private saves compress the existing JSON snapshot or delta when gzip reduces the body size. The benchmark reports the transmitted body bytes and the size before compression. Device draft checkpoints and new R2 chunks use the same lossless codec. Existing raw drafts and chunks can still be opened. Chunk hashes continue to verify the original UTF-8 bytes, and the save route bounds decoded requests before parsing.

The codec leaves every structured field intact, including layout, links, financial formats, ink pressure samples and eraser geometry. Images continue to reference separate original files. A normal edit never recompresses or reuploads an image file. No database migration is needed. Existing R2 objects remain immutable and can be reused.

## Dense handwriting continuity

The previous page handwriting payload limit could reject a drawing after an eraser gesture and prevent the editor from displaying the committed transaction. Handwriting now validates its serialized form before dispatch. Identical eraser capsules are stored once in dense drawings, and identical SVG masks share one definition. Existing drawings remain readable. The earlier editor cannot overwrite a note saved with the new handwriting format. The note keeps bounded document and drawing budgets.

When a save needs attention, the editor offers a JSON download of the current device draft including unsaved changes. The draft write queue coalesces pending checkpoints while preserving the newest snapshot.

## Fast gestures and smaller edits

Eraser samples are processed in display-frame batches and flushed on release. Hit testing and redraws reuse the original pressure geometry across mask changes. Live pen previews keep completed strokes on screen while updating the active stroke. Matching eraser cut lists share their exact coordinates and indexes. The save protocol can send only the changed blocks when separated edits leave intermediate pages, tables, links and image references intact. It keeps the original block-splice protocol for structural edits and preserves original image files.

## Long notebooks

The register keeps page positions for navigation and mounts decorations near the viewport. Page handwriting mounts near the viewport or when selected and releases its drawing controls offscreen. A pen gesture checks the geometry of nearby sheets. Changes to an existing page's ink preserve unaffected SVG stroke elements and skip register pagination and object placement when their inputs are unchanged. The document still uses the private notebook storage budget.

## Running performance report

The editor records from session start with the panel closed. Each edit has an index, document tree size, byte and ink deltas, and transaction duration. Gesture records include pointer samples, eraser candidates, preview frames, mask updates, SVG bytes generated, and release work. The timeline also records register layout, next-frame delay, browser long tasks where supported, and save timings and payload bytes. Counts cover the current tab session. The report includes the latest 2,000 events and the number of earlier events omitted.

Open **More → Notes benchmark** and choose **Download report** after reproducing a slowdown. The report excludes note content and stays on the device. Measuring generated HTML is an explicit action because rendering a second copy of the notebook during editing would affect the benchmark.

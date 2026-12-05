# Direct question submission v1

Send JSON to the existing staff academic pipeline as action `direct-question-upload`. Use the existing same-origin editor request header and `academic.edit` permission.

The action's `input` contains `schemaVersion: 1` and a `questions` array with one to twenty existing Question Bank draft payloads. Each entry requires a stable `id`, `expectedRevision` (zero for new entries), `title`, a published `taxonomyRevisionId`, `chapterId`, `format` and ordered `parts`. Optional `marksHalf` stores integer half-marks. Optional `academicLinks` points to topic and concept nodes that belong to the selected chapter. Parts use the existing bank content contract, including existing shared scenario revision pins and ordered MCQ options.

The entire batch is prepared before one database batch writes the drafts and per-revision audit rows. An identical replay returns the original revision pin. A changed payload targeting an existing revision fails. The endpoint returns pins for created revisions. Review, publication and separate answer attachment use existing editor actions.

Input errors return HTTP 422 with an `issues` array containing a machine-readable `code` and JSON Pointer `path`. Version 1 is independent of the PDF publication sidecar and rejects unsupported versions. Upload creates question drafts. Staff can verify a submitted source reference independently of any PDF upload.

Optional source metadata records the claimed original number, source type, attempt, series, page and original reference. The backend checks supplied attempt and document IDs against the question taxonomy. It stores this information with the revision audit row as submitted provenance. Submitted references remain unverified until an authorised reviewer verifies them.

Use `historicalOccurrences` to submit up to 50 references per question revision. Each reference supports its own question label, original page or page range, half-marks and submitted evidence. Staff with academic publication permission can submit an atomic batch using `direct-occurrences-verify`. Each review identifies the question ID and revision, the zero-based `historyIndex` (omit for the primary reference), reviewer evidence and a publication-rights reference. The verified occurrence enters the intelligence queries only once the pinned question revision is published.

## Structured presentation

The additions are compatible with schemaVersion 1. Existing string cells, plain paragraphs and legacy figure references remain readable. Staff draft review, Practice, Tests and solutions share the structured block renderer. Content is stored in existing versioned question-part, scenario, MCQ option and answer JSON columns. Resource files, OCR and PDF extraction have no role in this submission path.

- Use `text` for exact whitespace and line breaks. Use `runs` instead of `text` for inline styling, line breaks or formulas. A text run has `type: "text"` and optional `marks`. Other runs use `type: "break"` or `type: "math"` with `latex`.
- Use `layout` for block-level indentation, space before and after (pixels), and alignment. Headings can specify `level`, footnotes can specify a displayed `label`, and formula blocks can specify `display`.
- Use `table` or `accounting-statement` for tabular material. Cells can be legacy strings or objects with `text` or `runs`. Use `rowSpan` and `colSpan` to merge cells, `scope` for header cells, and `align`, `indent`, or `rule` for accounting presentation. Omit each covered cell from the row array. The resulting grid must be rectangular and must not overlap.
- For standalone figures embed a PNG, JPEG or WebP data URL in `src`, with pixel `width`, `height`, and meaningful `alt`. Supply an optional `caption`. Each encoded source is capped at 240,000 characters and still counts towards the existing request cap. Use figures for supplied diagrams and illustrations. Keep question text, tables and equations in their respective structured blocks. Legacy asset IDs without embedded bytes retain their alternative text.
- Keep part numbering, MCQ option order and internal choices in the existing `parts`, `options`, `parentKey` and `choiceGroup` fields. For choices, use a shared group identifier within the same parent.

Only the listed layout values, inline marks and raster MIME types are rendered. HTML and remote image URLs are not accepted as presentation inputs. The existing answer release rules continue to apply.

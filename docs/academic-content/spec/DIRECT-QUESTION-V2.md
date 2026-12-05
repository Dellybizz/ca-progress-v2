# Direct academic question JSON v2

Use the [v2 JSON Schema](./direct-question-v2.json) and the [Advanced Accounting example](./advanced-accounting-rich-question-v2.example.json). Upload the UTF-8 JSON file on the staff Question Uploads screen. Select Validate, inspect the preview, then register the draft. Registration requires academic edit access. Staff review and publication are subsequent actions.

The admin pipeline accepts `direct-question-validate` and `direct-question-upload` with the file as `input`. The request has a 700,000-byte limit including the action wrapper. Each request carries 1–20 questions. Validation errors return HTTP 422 with an `issues` array containing codes and JSON Pointer paths. Keep an ID stable across revisions and set `expectedRevision` to the latest revision, or zero for a new ID. An identical retry returns the same revision.

## Authoring

- Give each paragraph its own block. Use inline `runs` for emphasis, math and an explicit `break` inside a paragraph or cell. Preserve spacing inside a text run and use U+00A0 between currency symbols and figures where they must stay together. Literal tabs and line breaks in paragraph text and cell text are rejected.
- Use `table` or `accounting-statement` for every real table. For merged headers and balance-sheet sections, set `rowSpan` or `colSpan` on the leading cell and omit covered cells. All rows must resolve to one fully occupied rectangular grid. Use `scope` for headers, `align: "end"` for amounts, `indent` for accounting hierarchy and `rule: "single"` or `"double"` for totals. A blank cell is an empty string or an object with empty `text`. Keep each amount and sign together.
- Use `layout` for alignment, indentation in levels and before/after spacing in CSS pixels. Use a `formula` block for display math or a `math` run for inline KaTeX. Use the schema’s supported marks and layout ranges.
- Use `diagram` or `image` with an embedded PNG, JPEG or WebP data URL, integer pixel dimensions and meaningful alternative text. Include a caption when applicable. Each data URL is limited to 240,000 characters.
- Place question numbers in `label`. Use a descriptive `title` and keep printed number prefixes outside the prose. Put each subquestion in its own part. Declare parents before their children. An internal choice is a contiguous group of at least two siblings with the same `choiceGroup` and equal stated half-marks, counted once toward their parent. For example, a 4-mark part has `marksHalf: 8`.
- Keep solutions in the separate answer workflow. Include source provenance when available and keep unverified material in draft. For Questions 1–6 already published as flattened text, prepare revisions against the original source and route them through academic review.

V2 stores its version on the immutable question revision and preserves the typed block payload in the same bank columns used for Practice and Tests. Version 1 files and existing questions remain readable. This direct submission flow uses the Question Bank independently of Resources and PDF extraction.
